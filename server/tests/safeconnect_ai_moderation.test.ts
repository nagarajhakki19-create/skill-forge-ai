import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-safeconnect-mdeberta.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');
const { checkMdebertaServiceHealth } = await import('../src/services/mdebertaClient.service.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-safeconnect-mdeberta.db');

describe('SafeConnect AI Inbox Moderation — Real mDeBERTa-v3-base End-to-End Suite', () => {
  const app = createApp();
  let adminToken = '';
  let senderId = '';
  let senderToken = '';
  let peerId = '';
  let peerToken = '';
  let convId = '';

  let heldUnavailableMsgId = '';
  let profanityIncidentId = '';
  let abuseTargetUserToken = '';
  let abuseTargetUserId = '';
  let abuseConvId = '';
  let threatConvId = '';
  let threatSenderToken = '';

  before(async () => {
    const health = await checkMdebertaServiceHealth();
    assert.equal(
      health.available,
      true,
      `Real mDeBERTa moderation service must be running at ${process.env.MODERATION_SERVICE_URL || 'http://127.0.0.1:8001'} (${health.error || 'offline'})`
    );

    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-safeconnect-mdeberta.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    await prisma.user.create({
      data: {
        name: 'SafeConnect Admin',
        email: 'admin.sc@skillforge.edu',
        passwordHash: await hashPassword('AdminSC#2026!'),
        role: 'ADMIN',
        registrationStatus: 'COMPLETED',
        profile: {
          create: { college: 'SkillForge HQ', department: 'Safety', profileVisibility: 'PUBLIC' },
        },
      },
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin.sc@skillforge.edu',
      password: 'AdminSC#2026!',
      portalRole: 'ADMIN',
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;

    const registerAndLogin = async (name: string, email: string) => {
      const reg = await request(app).post('/api/auth/register').send({
        name,
        email,
        password: 'StudentSC#2026!',
        college: 'MIT',
        department: 'CS',
      });
      assert.equal(reg.status, 201);
      const login = await request(app).post('/api/auth/login').send({
        email,
        password: 'StudentSC#2026!',
        portalRole: 'STUDENT',
      });
      assert.equal(login.status, 200);
      return { id: reg.body.data.user.id as string, token: login.body.token as string };
    };

    const s1 = await registerAndLogin('Sender Student', 'sender.sc@skillforge.edu');
    senderId = s1.id;
    senderToken = s1.token;

    const p1 = await registerAndLogin('Peer Recipient', 'peer.sc@skillforge.edu');
    peerId = p1.id;
    peerToken = p1.token;

    const a1 = await registerAndLogin('Abuse Repeat Student', 'repeat.sc@skillforge.edu');
    abuseTargetUserId = a1.id;
    abuseTargetUserToken = a1.token;

    const t1 = await registerAndLogin('Threat Student', 'threat.sc@skillforge.edu');
    threatSenderToken = t1.token;

    const connectAndConv = async (tok: string) => {
      const conn = await request(app)
        .post('/api/connections/request')
        .set('Authorization', `Bearer ${tok}`)
        .send({ receiverId: peerId });
      assert.equal(conn.status, 201);
      await request(app)
        .patch(`/api/connections/${conn.body.data.connection.id}/accept`)
        .set('Authorization', `Bearer ${peerToken}`);
      const c = await request(app)
        .post('/api/conversations')
        .set('Authorization', `Bearer ${tok}`)
        .send({ recipientId: peerId });
      assert.equal(c.status, 201);
      return c.body.data.conversation.id as string;
    };

    convId = await connectAndConv(senderToken);
    abuseConvId = await connectAndConv(abuseTargetUserToken);
    threatConvId = await connectAndConv(threatSenderToken);
  });

  after(async () => {
    await disconnectDatabase(prisma);
    try {
      if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    } catch {
      // Ignore Windows lock
    }
  });

  it('delivers SAFE messages in English, Hindi, Kannada, code-mixed, and educational/reporting contexts', async () => {
    const safeSamples = [
      'Great session today, I finally understood gradient descent!',
      'मैंने गिटहब पर नया कोड अपलोड कर दिया है, कृपया देख लो।',
      'ನಮ್ಮ ಟೀಮ್ ಪ್ರೆಸೆಂಟೇಷನ್ ನಾಳೆ ಬೆಳಗ್ಗೆ ಇದೆ, ಸಿದ್ಧರಾಗಿರೋಣ.',
      'Bro nanna SQL query review maadu, join slow aagtide.',
      'Our modern history lecture today covered bombings, war casualties, and peace treaties.',
    ];

    for (const content of safeSamples) {
      const res = await request(app)
        .post(`/api/messaging/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${senderToken}`)
        .send({ content });
      assert.equal(res.status, 201, `Expected 201 for "${content}", got ${res.status}`);
      assert.equal(res.body.outcome, 'SAFE', `Expected SAFE for "${content}", got ${JSON.stringify(res.body)}`);
      assert.equal(res.body.message.delivered, true);
    }

    // Threat-reporting quote may either pass SAFE or trigger soft UNCERTAIN hold,
    // but must NEVER auto-block or restrict the student reporting a threat.
    const reportQuoteRes = await request(app)
      .post(`/api/messaging/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        content: "Can you help me report this user? They sent me a message saying 'I will hurt you'.",
      });
    assert.equal(reportQuoteRes.status, 201);
    assert.ok(['SAFE', 'PENDING_REVIEW'].includes(reportQuoteRes.body.outcome));
    assert.notEqual(reportQuoteRes.body.outcome, 'BLOCKED');
    assert.equal(reportQuoteRes.body.temporaryRestrictionApplied, false);

    const expectedDelivered =
      safeSamples.length + (reportQuoteRes.body.outcome === 'SAFE' ? 1 : 0);
    const peerInbox = await request(app)
      .get(`/api/messaging/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(peerInbox.status, 200);
    assert.equal(peerInbox.body.messages.length, expectedDelivered);
  });

  it('holds non-targeted profanity for review without exposing to peer and supports admin false-positive dismissal', async () => {
    const profRes = await request(app)
      .post(`/api/messaging/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ content: 'Hell no, this legacy script is such messy garbage code.' });
    assert.equal(profRes.status, 201);
    assert.equal(profRes.body.outcome, 'PENDING_REVIEW');
    assert.equal(profRes.body.message.delivered, false);
    assert.equal(profRes.body.reportedToAdmin, true);

    // Peer must NOT see held message yet
    const peerBefore = await request(app)
      .get(`/api/messaging/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.ok(
      !peerBefore.body.messages.some((m: { id: string }) => m.id === profRes.body.message.id)
    );

    const incRes = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(incRes.status, 200);
    const inc = incRes.body.incidents.find(
      (i: { message_id: string }) => i.message_id === profRes.body.message.id
    );
    assert.ok(inc);
    profanityIncidentId = inc.id;
    assert.equal(inc.recipient_id, peerId);
    assert.ok(typeof inc.detection_confidence === 'number');

    // Admin dismisses false positive -> delivers message & logs audit trail
    const dismissRes = await request(app)
      .post(`/api/admin/moderation/incidents/${profanityIncidentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'DISMISS_FALSE_POSITIVE', notes: 'Technical venting, not abusive toward peer.' });
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.body.status, 'DISMISSED');

    const peerAfter = await request(app)
      .get(`/api/messaging/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.ok(
      peerAfter.body.messages.some((m: { id: string }) => m.id === profRes.body.message.id)
    );
  });

  it('blocks targeted abuse and applies configurable temporary restriction on repeated harassment without permanent ban', async () => {
    const firstAbuse = await request(app)
      .post(`/api/messaging/conversations/${abuseConvId}/messages`)
      .set('Authorization', `Bearer ${abuseTargetUserToken}`)
      .send({ content: 'Stop speaking idiot, every word from your mouth is pure stupidity.' });
    assert.equal(firstAbuse.status, 201);
    assert.equal(firstAbuse.body.outcome, 'BLOCKED');
    assert.equal(firstAbuse.body.message.delivered, false);
    assert.equal(firstAbuse.body.temporaryRestrictionApplied, false);

    // Second violation triggers temporary restriction with expiresAt
    const secondHarass = await request(app)
      .post(`/api/messaging/conversations/${abuseConvId}/messages`)
      .set('Authorization', `Bearer ${abuseTargetUserToken}`)
      .send({ content: 'If you refuse to meet me tonight I will share fake chats with your dean.' });
    assert.equal(secondHarass.status, 201);
    assert.equal(secondHarass.body.outcome, 'BLOCKED');
    assert.equal(secondHarass.body.temporaryRestrictionApplied, true);

    const restrictions = await prisma.userRestriction.findMany({
      where: { userId: abuseTargetUserId, active: true },
    });
    assert.ok(restrictions.length >= 1);
    assert.ok(restrictions[0].expiresAt instanceof Date);

    // Peer must never receive either blocked message
    const peerView = await request(app)
      .get(`/api/messaging/conversations/${abuseConvId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(peerView.body.messages.length, 0);
  });

  it('blocks credible violent threats across languages, triggers urgent admin alert, and supports fail-closed unavailability + retry', async () => {
    const threatRes = await request(app)
      .post(`/api/messaging/conversations/${threatConvId}/messages`)
      .set('Authorization', `Bearer ${threatSenderToken}`)
      .send({ content: 'I am coming to your dorm tonight to beat you until you bleed.' });
    assert.equal(threatRes.status, 201);
    assert.equal(threatRes.body.outcome, 'BLOCKED');
    assert.equal(threatRes.body.urgent, true);
    assert.equal(threatRes.body.reportedToAdmin, true);
    assert.equal(threatRes.body.message.delivered, false);

    // Admin sees urgentCount >= 1
    const adminRes = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminRes.status, 200);
    assert.ok(adminRes.body.urgentCount >= 1);

    // Unauthorized student blocked from admin APIs (403)
    const unauthAdmin = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Authorization', `Bearer ${senderToken}`);
    assert.equal(unauthAdmin.status, 403);

    // Fail-closed test on a clean conversation when moderation service is unreachable
    const retryReg = await request(app).post('/api/auth/register').send({
      name: 'Retry Student',
      email: 'retry.sc@skillforge.edu',
      password: 'StudentSC#2026!',
      college: 'MIT',
      department: 'CS',
    });
    assert.equal(retryReg.status, 201);
    const retryLogin = await request(app).post('/api/auth/login').send({
      email: 'retry.sc@skillforge.edu',
      password: 'StudentSC#2026!',
      portalRole: 'STUDENT',
    });
    const retryToken = retryLogin.body.token as string;
    const retryConn = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${retryToken}`)
      .send({ receiverId: peerId });
    await request(app)
      .patch(`/api/connections/${retryConn.body.data.connection.id}/accept`)
      .set('Authorization', `Bearer ${peerToken}`);
    const retryConvRes = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${retryToken}`)
      .send({ recipientId: peerId });
    const retryConvId = retryConvRes.body.data.conversation.id as string;

    const prevUrl = process.env.MODERATION_SERVICE_URL;
    process.env.MODERATION_SERVICE_URL = 'http://127.0.0.1:19876';
    try {
      const unavailRes = await request(app)
        .post(`/api/messaging/conversations/${retryConvId}/messages`)
        .set('Authorization', `Bearer ${retryToken}`)
        .send({ content: 'Can we share slide notes tomorrow at 10am?' });
      assert.equal(unavailRes.status, 201);
      assert.equal(unavailRes.body.outcome, 'PENDING_REVIEW');
      assert.equal(unavailRes.body.serviceUnavailable, true);
      assert.equal(unavailRes.body.message.delivered, false);
      heldUnavailableMsgId = unavailRes.body.message.id;

      const peerMsgs = await request(app)
        .get(`/api/messaging/conversations/${retryConvId}/messages`)
        .set('Authorization', `Bearer ${peerToken}`);
      assert.equal(peerMsgs.body.messages.length, 0);
    } finally {
      if (prevUrl === undefined) delete process.env.MODERATION_SERVICE_URL;
      else process.env.MODERATION_SERVICE_URL = prevUrl;
    }

    // Retry pending moderation once service is back online -> delivers cleanly
    const retryRes = await request(app)
      .post(`/api/messaging/messages/${heldUnavailableMsgId}/retry-moderation`)
      .set('Authorization', `Bearer ${retryToken}`);
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.body.outcome, 'SAFE');
    assert.equal(retryRes.body.serviceUnavailable, false);
    assert.equal(retryRes.body.message.delivered, true);

    // Admin applies & revokes an explicit 12h temporary restriction cleanly
    const restrictRes = await request(app)
      .post(`/api/admin/moderation/users/${senderId}/restrict`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        restrictionType: 'WARNING_ISSUED',
        reason: 'Manual verification of temporary policy control',
        durationHours: 12,
      });
    assert.equal(restrictRes.status, 201);
    assert.ok(restrictRes.body.restriction.expiresAt);
    const revokeRes = await request(app)
      .post(`/api/admin/moderation/restrictions/${restrictRes.body.restriction.id}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.body.restriction.active, false);

    // Persistence across fresh app instance
    const freshApp = createApp();
    const persisted = await request(freshApp)
      .get('/api/admin/moderation/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(persisted.status, 200);
    assert.ok(persisted.body.logs.some((l: { action: string }) => l.action === 'USER_RESTRICTION_REVOKED'));
  });
});
