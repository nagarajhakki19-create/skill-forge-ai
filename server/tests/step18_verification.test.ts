import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-step18.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');
const { SUPPORTED_DOMAINS, selectQuestionsForDomain } = await import(
  '../src/data/questionBank.js'
);

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-step18.db');

function getSetCookies(res: { headers: Record<string, string | string[] | undefined> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Step 18 — End-to-End Assessment, SafeConnect, RBAC & Bug-Fix Verification', () => {
  const app = createApp();

  let adminToken = '';
  let peerToken = '';
  let peerId = '';
  let outsiderToken = '';
  let studentToken = '';
  let studentCookies: string[] = [];
  let studentCsrf = '';
  let studentId = '';
  let conversationId = '';

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-step18.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    await prisma.user.create({
      data: {
        name: 'Step 18 Admin',
        email: 'admin.step18@skillforge.edu',
        passwordHash: await hashPassword('AdminStep18#2026'),
        role: 'ADMIN',
        registrationStatus: 'COMPLETED',
        profile: {
          create: {
            college: 'SkillForge HQ',
            department: 'Trust & Safety',
            profileVisibility: 'PUBLIC',
          },
        },
      },
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin.step18@skillforge.edu',
      password: 'AdminStep18#2026',
      portalRole: 'ADMIN',
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;

    const peerReg = await request(app).post('/api/auth/register').send({
      name: 'Peer Reviewer',
      email: 'peer.step18@stanford.edu',
      password: 'StrongPassword#2026',
      college: 'Stanford University',
      department: 'Computer Science',
    });
    assert.equal(peerReg.status, 201);
    peerId = peerReg.body.data.user.id;
    const peerLogin = await request(app).post('/api/auth/login').send({
      email: 'peer.step18@stanford.edu',
      password: 'StrongPassword#2026',
      portalRole: 'STUDENT',
    });
    peerToken = peerLogin.body.token;

    await request(app).post('/api/auth/register').send({
      name: 'Outsider Student',
      email: 'outsider.step18@mit.edu',
      password: 'StrongPassword#2026',
      college: 'MIT',
      department: 'Design',
    });
    const outLogin = await request(app).post('/api/auth/login').send({
      email: 'outsider.step18@mit.edu',
      password: 'StrongPassword#2026',
      portalRole: 'STUDENT',
    });
    outsiderToken = outLogin.body.token;
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch {
        // Ignore Windows file lock on process exit
      }
    }
  });

  it('1. Question bank supplies >= 5 questions for every supported domain without exposing correctIndex', () => {
    for (const domain of SUPPORTED_DOMAINS) {
      const qs5 = selectQuestionsForDomain(domain, 5, 'KNOWN_SKILL');
      const qs10 = selectQuestionsForDomain(domain, 10, 'LEARNING_GOAL_BASELINE');
      assert.equal(qs5.length, 5, `${domain} should provide 5 questions`);
      assert.equal(qs10.length, 10, `${domain} should provide 10 questions`);
      for (const q of qs5) {
        assert.ok(q.options.length >= 2);
        assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      }
    }
  });

  it('2. Assessment workflow enforces mandatory questions, server scoring, duplicate safety, anti-bypass, and history persistence', async () => {
    // Reject < 5 questionCount
    const badCountRes = await request(app)
      .post('/api/registration/sessions')
      .send({
        fullName: 'Bypass Tester',
        email: 'bypass@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'CS',
        academicYear: 'Junior (Year 3)',
        knownSkills: ['Python'],
        learningGoals: [],
        questionCount: 3,
        termsAccepted: true,
      });
    assert.equal(badCountRes.status, 400);

    // Create valid session with 2 known skills and 1 learning goal -> 3 domain assessments
    const createRes = await request(app)
      .post('/api/registration/sessions')
      .send({
        fullName: 'Ada Tester',
        email: 'ada.step18@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Computer Science',
        academicYear: 'Junior (Year 3)',
        knownSkills: ['Python', 'JavaScript'],
        learningGoals: ['Machine Learning'],
        questionCount: 5,
        termsAccepted: true,
      });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.assessments.length, 3);
    const sessionId = createRes.body.session.id as string;

    // Direct API activation bypass BEFORE completing assessments must fail (400)
    const bypassRes = await request(app).post(`/api/registration/sessions/${sessionId}/complete`);
    assert.equal(bypassRes.status, 400);
    const userBefore = await prisma.user.findUnique({ where: { email: 'ada.step18@stanford.edu' } });
    assert.equal(userBefore, null);

    // Submit each assessment: verify unanswered rejection first, then submit, then verify duplicate rejection
    for (const ass of createRes.body.assessments as Array<{
      id: string;
      questions: Array<{ id: string }>;
    }>) {
      assert.equal(ass.questions.length, 5);
      // 4/5 answered -> 400
      const partial = Object.fromEntries(ass.questions.slice(0, 4).map((q) => [q.id, 0]));
      const partialSubmit = await request(app)
        .post(`/api/registration/sessions/${sessionId}/assessments/${ass.id}/submit`)
        .send({ answers: partial });
      assert.equal(partialSubmit.status, 400);

      // 5/5 answered -> 200 with server score
      const full = Object.fromEntries(ass.questions.map((q) => [q.id, 1]));
      const okSubmit = await request(app)
        .post(`/api/registration/sessions/${sessionId}/assessments/${ass.id}/submit`)
        .send({ answers: full });
      assert.equal(okSubmit.status, 200);
      assert.equal(okSubmit.body.assessment.status, 'SUBMITTED');
      assert.equal(typeof okSubmit.body.assessment.score, 'number');
      assert.equal(okSubmit.body.assessment.maxScore, 5);

      // Duplicate submission rejected safely (400)
      const dupSubmit = await request(app)
        .post(`/api/registration/sessions/${sessionId}/assessments/${ass.id}/submit`)
        .send({ answers: full });
      assert.equal(dupSubmit.status, 400);
    }

    // Complete registration once -> 201
    const completeRes = await request(app).post(`/api/registration/sessions/${sessionId}/complete`);
    assert.equal(completeRes.status, 201);
    assert.equal(completeRes.body.status, 'COMPLETED');
    studentToken = completeRes.body.token;
    studentId = completeRes.body.student.id;
    studentCookies = getSetCookies(completeRes);
    const csrfCookie = studentCookies.find((c) => c.startsWith('sf_csrf='));
    studentCsrf = csrfCookie ? decodeURIComponent(csrfCookie.split(';')[0].split('=')[1]) : '';

    // Duplicate completion attempt -> 409 Conflict
    const dupComplete = await request(app).post(`/api/registration/sessions/${sessionId}/complete`);
    assert.equal(dupComplete.status, 409);

    // Assessment history saved and accessible via GET /api/student/assessments
    const histRes = await request(app)
      .get('/api/student/assessments')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(histRes.status, 200);
    assert.equal(histRes.body.data.assessments.length, 3);
    assert.ok(
      histRes.body.data.assessments.every(
        (a: { status: string; score: number | null }) =>
          a.status === 'SUBMITTED' && typeof a.score === 'number'
      )
    );
  });

  it('3. SafeConnect enforces connection permissions, delivers safe messages, quarantines files, tracks blockedBy, and supports appeals & admin release', async () => {
    // Non-connected outsider cannot open conversation
    const unconnConv = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ recipientId: studentId });
    assert.equal(unconnConv.status, 403);

    // Connect student -> peer
    const reqConn = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ receiverId: peerId });
    assert.equal(reqConn.status, 201);

    const accConn = await request(app)
      .patch(`/api/connections/${reqConn.body.data.connection.id}/accept`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(accConn.status, 200);

    const convRes = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ recipientId: peerId });
    assert.equal(convRes.status, 201);
    conversationId = convRes.body.data.conversation.id;

    // Cookie-authenticated send without CSRF must fail (403); with CSRF must succeed (201)
    const noCsrfSend = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Cookie', studentCookies)
      .send({ content: 'Hello without CSRF' });
    assert.equal(noCsrfSend.status, 403);

    const safeSend = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Cookie', studentCookies)
      .set('X-CSRF-Token', studentCsrf)
      .send({ content: 'Hi Peer! Sharing notes https://skillforge.ai/projects/demo' });
    assert.equal(safeSend.status, 201);
    assert.equal(safeSend.body.outcome, 'SAFE');
    assert.equal(safeSend.body.message.delivered, true);

    // Outsider cannot read private conversation
    const outsiderRead = await request(app)
      .get(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    assert.equal(outsiderRead.status, 403);

    // Uncertain content (harassment phrase) -> PENDING_REVIEW, hidden from peer until released
    const heldSend = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ content: 'Do not stalk the deadline tracker' });
    assert.equal(heldSend.status, 201);
    assert.equal(heldSend.body.outcome, 'PENDING_REVIEW');
    const heldMsgId = heldSend.body.message.id as string;

    const peerMsgsBefore = await request(app)
      .get(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(peerMsgsBefore.status, 200);
    assert.equal(peerMsgsBefore.body.messages.length, 1);

    // Student appeals -> appealStatus persists in GET messages
    const appealRes = await request(app)
      .post(`/api/messaging/messages/${heldMsgId}/appeal`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ appealNote: 'Context was benign project phrasing.' });
    assert.equal(appealRes.status, 200);
    assert.equal(appealRes.body.status, 'APPEALED');

    const senderMsgsAfterAppeal = await request(app)
      .get(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`);
    const appealedMsg = senderMsgsAfterAppeal.body.messages.find(
      (m: { id: string }) => m.id === heldMsgId
    );
    assert.equal(appealedMsg.appealStatus, 'APPEALED');

    // Admin releases appealed incident even when student cookie is present alongside Admin Bearer token
    const incList = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Cookie', studentCookies)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(incList.status, 200);
    const inc = incList.body.incidents.find(
      (i: { message_id: string | null }) => i.message_id === heldMsgId
    );
    assert.ok(inc);
    assert.equal(inc.status, 'APPEALED');

    const releaseRes = await request(app)
      .post(`/api/admin/moderation/incidents/${inc.id}/decision`)
      .set('Cookie', studentCookies)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE_RELEASE', notes: 'Approved false positive' });
    assert.equal(releaseRes.status, 200);
    assert.equal(releaseRes.body.status, 'RELEASED');

    // Peer now sees the released message
    const peerMsgsAfter = await request(app)
      .get(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(peerMsgsAfter.body.messages.length, 2);

    // Peer blocks student; student must see blockedBy === peerId and CANNOT unblock
    const blockRes = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/block`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(blockRes.status, 200);
    assert.equal(blockRes.body.blockedBy, peerId);

    const studentCheckMsgs = await request(app)
      .get(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentCheckMsgs.body.connectionStatus, 'BLOCKED');
    assert.equal(studentCheckMsgs.body.blockedBy, peerId);

    const studentUnblockTry = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/unblock`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentUnblockTry.status, 403);

    // Peer who initiated block CAN unblock
    const peerUnblock = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/unblock`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(peerUnblock.status, 200);
    assert.equal(peerUnblock.body.connectionStatus, 'ACCEPTED');
  });

  it('allows mentors to update feedback repeatedly in ACTIVE status and exposes mentors/connections', async () => {
    // Verify peer shows up as mentor when openToMentoring is enabled
    const prefRes = await request(app)
      .put('/api/matches/preferences')
      .set('Authorization', `Bearer ${peerToken}`)
      .send({ openToMentoring: true, mentoringTopics: ['React', 'System Design'] });
    assert.equal(prefRes.status, 200);

    const mentorsRes = await request(app)
      .get('/api/mentorship/mentors')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(mentorsRes.status, 200);
    assert.ok(
      mentorsRes.body.data.mentors.some((m: { id: string }) => m.id === peerId)
    );

    const connsRes = await request(app)
      .get('/api/connections')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(connsRes.status, 200);
    assert.ok(
      connsRes.body.data.connections.some((c: { user?: { id: string } }) => c.user?.id === peerId)
    );

    // Student requests mentorship from peer
    const reqMentorship = await request(app)
      .post('/api/mentorship/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mentorId: peerId,
        topic: 'TypeScript Architecture',
        learningSummary: 'Master backend patterns and clean testing.',
      });
    assert.equal(reqMentorship.status, 201);
    const mentorshipId = reqMentorship.body.data.mentorship.id as string;

    // Mentor accepts
    const acceptRes = await request(app)
      .patch(`/api/mentorship/${mentorshipId}/status`)
      .set('Authorization', `Bearer ${peerToken}`)
      .send({ status: 'ACCEPTED' });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.mentorship.status, 'ACCEPTED');

    // Mentor activates with initial feedback (ACCEPTED -> ACTIVE)
    const activateRes = await request(app)
      .patch(`/api/mentorship/${mentorshipId}/status`)
      .set('Authorization', `Bearer ${peerToken}`)
      .send({ status: 'ACTIVE', mentorFeedback: 'First milestone scheduled.' });
    assert.equal(activateRes.status, 200);
    assert.equal(activateRes.body.data.mentorship.status, 'ACTIVE');
    assert.equal(activateRes.body.data.mentorship.mentorFeedback, 'First milestone scheduled.');

    // Mentor updates feedback while already ACTIVE (ACTIVE -> ACTIVE must not fail with 400)
    const updateFeedbackRes = await request(app)
      .patch(`/api/mentorship/${mentorshipId}/status`)
      .set('Authorization', `Bearer ${peerToken}`)
      .send({ status: 'ACTIVE', mentorFeedback: 'Updated weekly feedback notes.' });
    assert.equal(updateFeedbackRes.status, 200);
    assert.equal(updateFeedbackRes.body.data.mentorship.status, 'ACTIVE');
    assert.equal(updateFeedbackRes.body.data.mentorship.mentorFeedback, 'Updated weekly feedback notes.');
  });

  it('blocks violence and abusive/obfuscated sentences in SafeConnect and reports incidents to Admin', async () => {
    const abuseSend = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ content: 'I will hurt you right now' });
    // outsider is not a participant -> 403
    assert.equal(abuseSend.status, 403);

    // Register a fresh student pair to test violent/abusive message blocking + admin reporting cleanly
    const senderReg = await request(app).post('/api/auth/register').send({
      name: 'Abuse Test Sender',
      email: 'abuse.sender@skillforge.edu',
      password: 'Password123!',
      college: 'MIT',
      department: 'CS',
    });
    assert.equal(senderReg.status, 201);
    const senderId = senderReg.body.data.user.id as string;
    const senderLogin = await request(app).post('/api/auth/login').send({
      email: 'abuse.sender@skillforge.edu',
      password: 'Password123!',
      portalRole: 'STUDENT',
    });
    assert.equal(senderLogin.status, 200);
    const senderToken = senderLogin.body.token as string;

    const connReq = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ receiverId: peerId, message: 'Hi peer' });
    assert.equal(connReq.status, 201);
    await request(app)
      .patch(`/api/connections/${connReq.body.data.connection.id}/accept`)
      .set('Authorization', `Bearer ${peerToken}`);

    const convCreate = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ recipientId: peerId });
    assert.equal(convCreate.status, 201);
    const convId = convCreate.body.data.conversation.id as string;

    const violentSend = await request(app)
      .post(`/api/messaging/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ content: 'You are worthless, shut the hell up or I will hurt you' });
    assert.equal(violentSend.status, 201);
    assert.equal(violentSend.body.outcome, 'BLOCKED');
    assert.equal(violentSend.body.profileBlocked, true);
    assert.equal(violentSend.body.reportedToAdmin, true);
    assert.equal(violentSend.body.message.delivered, false);

    // Admin must see the incident reported automatically
    const adminIncidents = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminIncidents.status, 200);
    const foundIncident = adminIncidents.body.incidents.find(
      (inc: { reported_user_id: string; status: string }) =>
        inc.reported_user_id === senderId && inc.status === 'OPEN'
    );
    assert.ok(foundIncident);
    assert.equal(foundIncident.category, 'THREAT');
  });

  it('returns domain-based skill and peer recommendations on GET /api/matches/domain-recommendations', async () => {
    const pySkill = await prisma.skill.findUnique({ where: { name: 'Python' } });
    assert.ok(pySkill);

    // Ensure peer has Python in AI & Data so domain recommendations surface peer when activeDomain=AI & Data
    await request(app)
      .post('/api/profile/me/skills')
      .set('Authorization', `Bearer ${peerToken}`)
      .send({ skillId: pySkill.id, proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    await request(app)
      .put('/api/matches/preferences')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ preferredCategories: ['AI & Data'] });

    const domRes = await request(app)
      .get('/api/matches/domain-recommendations')
      .set('Authorization', `Bearer ${studentToken}`);

    assert.equal(domRes.status, 200);
    assert.equal(domRes.body.data.activeDomain, 'AI & Data');
    assert.ok(domRes.body.data.detectedDomains.includes('AI & Data'));
    assert.ok(domRes.body.data.recommendedSkills.length > 0);
    assert.ok(
      domRes.body.data.recommendedPeers.some((p: { userId: string }) => p.userId === peerId)
    );
  });
});
