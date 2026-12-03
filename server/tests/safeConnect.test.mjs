import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../db.mjs';
import { createApp } from '../app.mjs';

function startTestServer() {
  const db = createDatabase(':memory:');
  const app = createApp(db);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        db,
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

async function req(baseUrl, path, options = {}, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

test('SafeConnect AI Integrated Messaging & Moderation Suite', async (t) => {
  const { db, server, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  const mayaLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'maya.lin@stanford.edu', password: 'SkillForge2026!' }),
  });
  const aaravLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'aarav.mehta@mit.edu', password: 'SkillForge2026!' }),
  });
  const strangerLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'jordan@external.edu', password: 'SkillForge2026!' }),
  });
  const adminLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@skillforge.ai', password: 'SkillForge2026!' }),
  });

  const mayaToken = mayaLogin.body.token;
  const aaravToken = aaravLogin.body.token;
  const strangerToken = strangerLogin.body.token;
  const adminToken = adminLogin.body.token;

  await t.test('1. Normal message delivery (SAFE) reaches recipient inbox', async () => {
    const send = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Let us pair on the React router PR at 4pm!' }),
      },
      mayaToken
    );
    assert.equal(send.status, 201);
    assert.equal(send.body.outcome, 'SAFE');
    assert.equal(send.body.message.delivered, true);

    const aaravInbox = await req(baseUrl, '/api/messaging/conversations/aarav/messages', {}, aaravToken);
    assert.equal(aaravInbox.status, 200);
    assert.ok(aaravInbox.body.messages.some((m) => m.id === send.body.message.id));
  });

  await t.test('2. Mild policy warning & harassment escalation (WARNING -> confirm, HARASSMENT -> PENDING_REVIEW)', async () => {
    const warn = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Please shut up about that topic.' }),
      },
      mayaToken
    );
    assert.equal(warn.status, 200);
    assert.equal(warn.body.outcome, 'WARNING');

    const held = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      {
        method: 'POST',
        body: JSON.stringify({ content: 'I will blackmail and stalk your profile.' }),
      },
      mayaToken
    );
    assert.equal(held.status, 201);
    assert.equal(held.body.outcome, 'PENDING_REVIEW');
    assert.equal(held.body.message.delivered, false);

    const aaravInbox = await req(baseUrl, '/api/messaging/conversations/aarav/messages', {}, aaravToken);
    assert.equal(aaravInbox.body.messages.some((m) => m.id === held.body.message.id), false);
  });

  await t.test('3. Suspicious & phishing URL blocking + appeal workflow', async () => {
    const phish = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Verify your login at http://login-verify-phish.example.com' }),
      },
      mayaToken
    );
    assert.equal(phish.status, 201);
    assert.equal(phish.body.outcome, 'BLOCKED');
    assert.equal(phish.body.message.linkScans[0].status, 'MALICIOUS');
    assert.equal(phish.body.message.delivered, false);

    const appeal = await req(
      baseUrl,
      `/api/messaging/messages/${phish.body.message.id}/appeal`,
      {
        method: 'POST',
        body: JSON.stringify({ appealNote: 'Context was misunderstood.' }),
      },
      mayaToken
    );
    assert.equal(appeal.status, 200);
    assert.equal(appeal.body.status, 'APPEAL_PENDING');
  });

  await t.test('4. Malicious file quarantine', async () => {
    const malware = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      {
        method: 'POST',
        body: JSON.stringify({
          content: 'Check this file',
          attachment: {
            name: 'notes.pdf.exe',
            mimeType: 'application/octet-stream',
            sizeBytes: 2048,
            sampleText: 'MZ...',
          },
        }),
      },
      mayaToken
    );
    assert.equal(malware.status, 201);
    assert.equal(malware.body.outcome, 'PENDING_REVIEW');
    assert.equal(malware.body.message.attachment.scanStatus, 'QUARANTINED');
    assert.equal(malware.body.message.delivered, false);
  });

  await t.test('5. Connection authorization & private thread protection', async () => {
    const readAttempt = await req(baseUrl, '/api/messaging/conversations/aarav/messages', {}, strangerToken);
    assert.equal(readAttempt.status, 403);

    const sendAttempt = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Unsolicited message' }),
      },
      strangerToken
    );
    assert.equal(sendAttempt.status, 403);
  });

  await t.test('6. Admin moderation permissions, audit logging, and release decision', async () => {
    const studentTry = await req(baseUrl, '/api/admin/moderation/incidents', {}, mayaToken);
    assert.equal(studentTry.status, 403);

    const adminInc = await req(baseUrl, '/api/admin/moderation/incidents', {}, adminToken);
    assert.equal(adminInc.status, 200);
    assert.ok(adminInc.body.incidents.length >= 2);

    const target = adminInc.body.incidents.find((i) => i.status === 'OPEN' && i.category === 'HARASSMENT');
    assert.ok(target);
    const decide = await req(
      baseUrl,
      `/api/admin/moderation/incidents/${target.id}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision: 'APPROVE_RELEASE', notes: 'False positive cleared' }),
      },
      adminToken
    );
    assert.equal(decide.status, 200);
    assert.equal(decide.body.status, 'APPROVED_RELEASED');

    const logs = await req(baseUrl, '/api/admin/moderation/audit-logs', {}, adminToken);
    assert.equal(logs.status, 200);
    assert.ok(logs.body.logs.some((l) => l.action === 'VIEW_INCIDENTS'));
    assert.ok(logs.body.logs.some((l) => l.action === 'APPROVE_RELEASE'));
  });

  await t.test('7. Message delivery race condition deduplication (clientNonce)', async () => {
    const nonce = 'race-nonce-001';
    const [r1, r2] = await Promise.all([
      req(
        baseUrl,
        '/api/messaging/conversations/priya/messages',
        { method: 'POST', body: JSON.stringify({ content: 'Concurrent check', clientNonce: nonce }) },
        mayaToken
      ),
      req(
        baseUrl,
        '/api/messaging/conversations/priya/messages',
        { method: 'POST', body: JSON.stringify({ content: 'Concurrent check', clientNonce: nonce }) },
        mayaToken
      ),
    ]);
    assert.equal(r1.body.message.id, r2.body.message.id);
  });

  await t.test('8. PII protection triggers WARNING before delivery', async () => {
    const piiWarn = await req(
      baseUrl,
      '/api/messaging/conversations/aarav/messages',
      { method: 'POST', body: JSON.stringify({ content: 'My SSN is 123-45-6789' }) },
      mayaToken
    );
    assert.equal(piiWarn.status, 200);
    assert.equal(piiWarn.body.outcome, 'WARNING');
  });

  await t.test('9. nagarajhakki0@gmail.com / 78654321 logs in as both Student and Admin & /api/auth/me validates session', async () => {
    const stuRes = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nagarajhakki0@gmail.com', password: '78654321', portalRole: 'STUDENT' }),
    });
    assert.equal(stuRes.status, 200);
    assert.equal(stuRes.body.student.role, 'STUDENT');
    assert.equal(stuRes.body.student.canAccessAdmin, true);

    const admRes = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nagarajhakki0@gmail.com', password: '78654321', portalRole: 'ADMIN' }),
    });
    assert.equal(admRes.status, 200);
    assert.equal(admRes.body.student.role, 'ADMIN');

    const meRes = await req(baseUrl, '/api/auth/me', {}, admRes.body.token);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.authenticated, true);
    assert.equal(meRes.body.user.canAccessAdmin, true);
  });

  await t.test('10. Violence or abusive words auto-block sender profile, report to admin, and block further access', async () => {
    const lucasLogin = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'lucas.weber@ethz.ch', password: 'SkillForge2026!' }),
    });
    const lucasToken = lucasLogin.body.token;

    const abuseRes = await req(
      baseUrl,
      '/api/messaging/conversations/lucas/messages',
      {
        method: 'POST',
        body: JSON.stringify({ content: 'You are an idiot, I will kill you!' }),
      },
      lucasToken
    );
    assert.equal(abuseRes.status, 201);
    assert.equal(abuseRes.body.outcome, 'BLOCKED');
    assert.equal(abuseRes.body.profileBlocked, true);
    assert.equal(abuseRes.body.reportedToAdmin, true);
    assert.equal(abuseRes.body.message.delivered, false);

    // Sender's profile is now BLOCKED -> cannot log in or pass /api/auth/me
    const blockedLogin = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'lucas.weber@ethz.ch', password: 'SkillForge2026!' }),
    });
    assert.equal(blockedLogin.status, 403);

    const blockedMe = await req(baseUrl, '/api/auth/me', {}, lucasToken);
    assert.equal(blockedMe.status, 401);

    // Verify incident was reported to admin with VIOLENCE_OR_ABUSE + AUTO_BLOCK_PROFILE audit log
    const adminInc = await req(baseUrl, '/api/admin/moderation/incidents', {}, adminToken);
    assert.ok(adminInc.body.incidents.some((i) => i.category === 'VIOLENCE_OR_ABUSE' && i.reported_user_id === 'stu-lucas'));

    const logs = await req(baseUrl, '/api/admin/moderation/audit-logs', {}, adminToken);
    assert.ok(logs.body.logs.some((l) => l.action === 'AUTO_BLOCK_PROFILE' && l.target_id === 'stu-lucas'));
  });
});
