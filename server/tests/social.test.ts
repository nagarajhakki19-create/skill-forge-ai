import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Configure isolated test SQLite DB before importing app/prisma
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-social.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-social.db');

function getSetCookies(res: { headers: Record<string, string | string[] | undefined> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Step 14 — Skill Exchange, Connections, Mentorship & Safe Messaging', () => {
  const app = createApp();

  let aliceCookies: string[] = [];
  let aliceCsrf = '';
  let aliceId = '';

  let bobCookies: string[] = [];
  let bobCsrf = '';
  let bobId = '';

  let carolCookies: string[] = [];
  let carolCsrf = '';
  let carolId = '';

  let mentorCookies: string[] = [];
  let mentorCsrf = '';
  let mentorId = '';

  let skillIds: Record<string, string> = {};
  let conversationId = '';
  let mentorshipId = '';

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-social.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    const allSkills = await prisma.skill.findMany();
    skillIds = Object.fromEntries(allSkills.map((s) => [s.name, s.id]));

    // Register Alice (knows Python, wants React)
    const regAlice = await request(app).post('/api/auth/register').send({
      name: 'Alice Chen',
      email: 'alice.social@stanford.edu',
      password: 'StrongPassword#2026',
      college: 'Stanford University',
      department: 'Computer Science',
    });
    aliceCookies = getSetCookies(regAlice);
    aliceCsrf = regAlice.body.data.csrfToken;
    aliceId = regAlice.body.data.user.id;

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ skillId: skillIds['Python'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ skillId: skillIds['React'], proficiencyLevel: 'BEGINNER', skillType: 'LEARNING' });

    // Register Bob (knows React, wants Python -> reciprocal with Alice)
    const regBob = await request(app).post('/api/auth/register').send({
      name: 'Bob Patel',
      email: 'bob.social@stanford.edu',
      password: 'StrongPassword#2026',
      college: 'Stanford University',
      department: 'Software Engineering',
    });
    bobCookies = getSetCookies(regBob);
    bobCsrf = regBob.body.data.csrfToken;
    bobId = regBob.body.data.user.id;

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf)
      .send({ skillId: skillIds['React'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf)
      .send({ skillId: skillIds['Python'], proficiencyLevel: 'BEGINNER', skillType: 'LEARNING' });

    // Register Carol (outsider / third party)
    const regCarol = await request(app).post('/api/auth/register').send({
      name: 'Carol Diaz',
      email: 'carol.social@mit.edu',
      password: 'StrongPassword#2026',
      college: 'MIT',
      department: 'Data Science',
    });
    carolCookies = getSetCookies(regCarol);
    carolCsrf = regCarol.body.data.csrfToken;
    carolId = regCarol.body.data.user.id;

    // Register Mentor (explicitly openToMentoring = true)
    const regMentor = await request(app).post('/api/auth/register').send({
      name: 'Dr. Elena Rostova',
      email: 'elena.mentor@stanford.edu',
      password: 'StrongPassword#2026',
      college: 'Stanford University',
      department: 'AI Systems',
    });
    mentorCookies = getSetCookies(regMentor);
    mentorCsrf = regMentor.body.data.csrfToken;
    mentorId = regMentor.body.data.user.id;

    await request(app)
      .put('/api/profile/me')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({
        college: 'Stanford University',
        department: 'AI Systems',
        bio: 'Senior Systems Mentor',
      });

    await request(app)
      .put('/api/matches/preferences')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({
        openToMentoring: true,
        isDiscoverable: true,
        mentoringTopics: ['TypeScript Architecture'],
      });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({ skillId: skillIds['TypeScript'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  it('rejects unauthenticated requests across Step 14 endpoints with 401', async () => {
    const r1 = await request(app).get('/api/exchanges');
    const r2 = await request(app).get('/api/connections');
    const r3 = await request(app).get('/api/mentorship');
    const r4 = await request(app).get('/api/conversations');
    const r5 = await request(app).get('/api/users/me/blocks');
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r3.status, 401);
    assert.equal(r4.status, 401);
    assert.equal(r5.status, 401);
  });

  it('discovers reciprocal skill exchange opportunities and handles create, duplicate prevention, accept, cancel, decline', async () => {
    // Reciprocal discovery for Alice should include Bob
    const oppRes = await request(app)
      .get('/api/exchanges/opportunities')
      .set('Cookie', aliceCookies);
    assert.equal(oppRes.status, 200);
    assert.equal(oppRes.body.success, true);
    const reciprocalBob = oppRes.body.data.opportunities.find(
      (o: { userId: string; isReciprocal: boolean }) => o.userId === bobId && o.isReciprocal
    );
    assert.ok(reciprocalBob, 'Expected Bob to appear as a reciprocal skill exchange match');

    // Create exchange Alice -> Bob
    const createRes = await request(app)
      .post('/api/exchanges')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({
        recipientId: bobId,
        offeredSkillId: skillIds['Python'],
        requestedSkillId: skillIds['React'],
        sessionFormat: 'ONLINE',
        message: 'Let us swap Python for React!',
      });
    assert.equal(createRes.status, 201);
    const exchangeId = createRes.body.data.exchange.id;
    assert.equal(createRes.body.data.exchange.status, 'PENDING');
    assert.equal(createRes.body.data.exchange.offeredSkillId, skillIds['Python']);
    assert.equal(createRes.body.data.exchange.requestedSkillId, skillIds['React']);

    // Duplicate active request prevented
    const dupRes = await request(app)
      .post('/api/exchanges')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({
        recipientId: bobId,
        offeredSkillId: skillIds['Python'],
        requestedSkillId: skillIds['React'],
      });
    assert.equal(dupRes.status, 409);

    // Unauthorized user (Carol) cannot accept
    const unauthAccept = await request(app)
      .patch(`/api/exchanges/${exchangeId}/status`)
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf)
      .send({ status: 'ACCEPTED' });
    assert.equal(unauthAccept.status, 403);

    // Bob accepts, then Alice marks COMPLETED
    const acceptRes = await request(app)
      .patch(`/api/exchanges/${exchangeId}/status`)
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf)
      .send({ status: 'ACCEPTED' });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.exchange.status, 'ACCEPTED');

    const completeRes = await request(app)
      .patch(`/api/exchanges/${exchangeId}/status`)
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ status: 'COMPLETED' });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.data.exchange.status, 'COMPLETED');

    // Create another exchange to test CANCELLED & DECLINED
    const ex2 = await request(app)
      .post('/api/exchanges')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({
        recipientId: carolId,
        offeredSkillId: skillIds['Python'],
        requestedSkillId: skillIds['TypeScript'],
      });
    assert.equal(ex2.status, 201);
    const ex2Id = ex2.body.data.exchange.id;

    const cancelRes = await request(app)
      .patch(`/api/exchanges/${ex2Id}/status`)
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ status: 'CANCELLED' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.exchange.status, 'CANCELLED');

    const ex3 = await request(app)
      .post('/api/exchanges')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({
        recipientId: carolId,
        offeredSkillId: skillIds['Python'],
        requestedSkillId: skillIds['TypeScript'],
      });
    assert.equal(ex3.status, 201);
    const declineRes = await request(app)
      .patch(`/api/exchanges/${ex3.body.data.exchange.id}/status`)
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf)
      .send({ status: 'DECLINED' });
    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.body.data.exchange.status, 'DECLINED');
  });

  it('enforces messaging gating before connection acceptance and unlocks after acceptance', async () => {
    // Alice cannot start a conversation with Carol (no accepted connection/mentorship/exchange)
    const blockedConv = await request(app)
      .post('/api/conversations')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ recipientId: carolId });
    assert.equal(blockedConv.status, 403);

    // Self-connection rejected
    const selfConn = await request(app)
      .post('/api/connections/request')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ receiverId: aliceId });
    assert.equal(selfConn.status, 400);

    // Alice sends connection request to Carol
    const connReq = await request(app)
      .post('/api/connections/request')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ receiverId: carolId, message: 'Hi Carol, let us connect!' });
    assert.equal(connReq.status, 201);
    const connId = connReq.body.data.connection.id;

    // Duplicate connection request prevented
    const dupConn = await request(app)
      .post('/api/connections/request')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ receiverId: carolId });
    assert.equal(dupConn.status, 409);

    // Carol accepts connection
    const acceptConn = await request(app)
      .patch(`/api/connections/${connId}/accept`)
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf);
    assert.equal(acceptConn.status, 200);
    assert.equal(acceptConn.body.data.connection.status, 'ACCEPTED');

    // Now Alice can start conversation with Carol
    const convRes = await request(app)
      .post('/api/conversations')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ recipientId: carolId });
    assert.equal(convRes.status, 201);
    conversationId = convRes.body.data.conversation.id;
    assert.ok(conversationId);

    // Bob (non-participant) cannot read or send messages in Alice-Carol conversation
    const bobRead = await request(app)
      .get(`/api/conversations/${conversationId}/messages`)
      .set('Cookie', bobCookies);
    assert.equal(bobRead.status, 403);

    const bobSend = await request(app)
      .post(`/api/conversations/${conversationId}/messages`)
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf)
      .send({ body: 'Snooping' });
    assert.equal(bobSend.status, 403);

    // Test connection cancel and remove
    const bobToCarol = await request(app)
      .post('/api/connections/request')
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf)
      .send({ receiverId: carolId });
    assert.equal(bobToCarol.status, 201);
    const b2cId = bobToCarol.body.data.connection.id;

    const cancelConn = await request(app)
      .delete(`/api/connections/${b2cId}`)
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf);
    assert.equal(cancelConn.status, 200);

    // Decline test
    const bobToCarol2 = await request(app)
      .post('/api/connections/request')
      .set('Cookie', bobCookies)
      .set('X-CSRF-Token', bobCsrf)
      .send({ receiverId: carolId });
    assert.equal(bobToCarol2.status, 201);

    const declineConn = await request(app)
      .patch(`/api/connections/${bobToCarol2.body.data.connection.id}/decline`)
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf);
    assert.equal(declineConn.status, 200);
    assert.equal(declineConn.body.data.connection.status, 'DECLINED');
  });

  it('neutralizes XSS payloads in messages and persists messages across app instances', async () => {
    const xssPayload = 'Hello <script>alert("xss")</script> world';
    const sendRes = await request(app)
      .post(`/api/conversations/${conversationId}/messages`)
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ body: xssPayload });
    assert.equal(sendRes.status, 201);
    const savedBody = sendRes.body.data.message.body;
    assert.ok(!savedBody.includes('<script>'), 'Expected raw <script> tag to be escaped');
    assert.ok(savedBody.includes('&lt;script&gt;'), 'Expected angle brackets to be escaped');

    // Fresh app instance reads persisted messages
    const freshApp = createApp();
    const readRes = await request(freshApp)
      .get(`/api/conversations/${conversationId}/messages`)
      .set('Cookie', carolCookies);
    assert.equal(readRes.status, 200);
    assert.equal(readRes.body.data.messages.length, 1);
    assert.equal(readRes.body.data.messages[0].body, savedBody);
  });

  it('enforces mentor opt-in, mentorship lifecycle, and mentorship goals persistence', async () => {
    // Requesting mentorship from Carol (openToMentoring = false) should fail
    const nonMentorReq = await request(app)
      .post('/api/mentorship/requests')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({
        mentorId: carolId,
        topic: 'Systems',
        learningSummary: 'Want to learn distributed systems',
      });
    assert.equal(nonMentorReq.status, 400);

    // Mentor directory lists Elena
    const mentorsRes = await request(app)
      .get('/api/mentorship/mentors')
      .set('Cookie', aliceCookies);
    assert.equal(mentorsRes.status, 200);
    assert.ok(
      mentorsRes.body.data.mentors.some((m: { id: string }) => m.id === mentorId),
      'Expected opted-in mentor in directory'
    );

    // Alice requests mentorship from Dr. Elena
    const reqRes = await request(app)
      .post('/api/mentorship/requests')
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({
        mentorId,
        topic: 'TypeScript Architecture',
        learningSummary: 'Looking to master strict TS patterns for backend services.',
        preferredMethod: 'ONLINE_CALL',
        initialGoalTitle: 'Build typed API layer',
      });
    assert.equal(reqRes.status, 201);
    mentorshipId = reqRes.body.data.mentorship.id;
    assert.equal(reqRes.body.data.mentorship.status, 'PENDING');
    assert.equal(reqRes.body.data.mentorship.goals.length, 1);

    // Mentor accepts
    const acceptRes = await request(app)
      .patch(`/api/mentorship/${mentorshipId}/status`)
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({ status: 'ACCEPTED', mentorFeedback: 'Happy to help!' });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.mentorship.status, 'ACCEPTED');

    // Add a second goal and complete it
    const addGoalRes = await request(app)
      .post(`/api/mentorship/${mentorshipId}/goals`)
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ title: 'Add Zod validation schemas', description: 'Validate all endpoints' });
    assert.equal(addGoalRes.status, 201);
    const goalId = addGoalRes.body.data.goal.id;

    const patchGoalRes = await request(app)
      .patch(`/api/mentorship/${mentorshipId}/goals/${goalId}`)
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ status: 'COMPLETED', progressNote: 'Done!' });
    assert.equal(patchGoalRes.status, 200);
    assert.equal(patchGoalRes.body.data.goal.status, 'COMPLETED');

    // Complete mentorship
    const completeRes = await request(app)
      .patch(`/api/mentorship/${mentorshipId}/status`)
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({ status: 'COMPLETED' });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.data.mentorship.status, 'COMPLETED');
  });

  it('prevents blocked users from messaging and stores safety reports', async () => {
    // Carol reports Alice's message
    const reportRes = await request(app)
      .post('/api/reports')
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf)
      .send({
        reportedUserId: aliceId,
        conversationId,
        reason: 'Spam or test report',
        details: 'Automated safety report test',
      });
    assert.equal(reportRes.status, 201);
    assert.equal(reportRes.body.data.report.status, 'OPEN');

    const myReportsRes = await request(app)
      .get('/api/reports/me')
      .set('Cookie', carolCookies);
    assert.equal(myReportsRes.status, 200);
    assert.equal(myReportsRes.body.data.reports.length, 1);

    // Carol blocks Alice
    const blockRes = await request(app)
      .post(`/api/users/${aliceId}/block`)
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf)
      .send({ reason: 'Do not wish to communicate' });
    assert.equal(blockRes.status, 201);

    // Alice can no longer send messages in the conversation with Carol
    const blockedSend = await request(app)
      .post(`/api/conversations/${conversationId}/messages`)
      .set('Cookie', aliceCookies)
      .set('X-CSRF-Token', aliceCsrf)
      .send({ body: 'Are you still there?' });
    assert.equal(blockedSend.status, 403);

    // Verify Carol's block list
    const blocksList = await request(app)
      .get('/api/users/me/blocks')
      .set('Cookie', carolCookies);
    assert.equal(blocksList.status, 200);
    assert.equal(blocksList.body.data.blocks.length, 1);

    // Unblock Alice
    const unblockRes = await request(app)
      .delete(`/api/users/${aliceId}/block`)
      .set('Cookie', carolCookies)
      .set('X-CSRF-Token', carolCsrf);
    assert.equal(unblockRes.status, 200);
  });
});
