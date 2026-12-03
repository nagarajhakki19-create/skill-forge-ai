import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-phase345.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-phase345.db');

describe('Phases 3, 4 & 5 — Mandatory Domain Assessment, SafeConnect Moderation & Admin Safety', () => {
  const app = createApp();

  let regSessionId = '';
  let knownAssessmentId = '';
  let goalAssessmentId = '';
  let knownQuestions: Array<{ id: string }> = [];
  let goalQuestions: Array<{ id: string }> = [];

  let studentToken = '';
  let studentId = '';
  let peerToken = '';
  let peerId = '';
  let adminToken = '';
  let conversationId = '';
  let quarantinedMsgId = '';
  let quarantinedIncidentId = '';

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-phase345.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    // Create Admin user
    const adminHash = await hashPassword('AdminStrong#2026');
    await prisma.user.create({
      data: {
        name: 'Safety Admin',
        email: 'admin.safety@skillforge.edu',
        passwordHash: adminHash,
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
      email: 'admin.safety@skillforge.edu',
      password: 'AdminStrong#2026',
      portalRole: 'ADMIN',
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;
    assert.ok(adminToken);

    // Register Peer student via standard /api/auth/register
    const peerReg = await request(app).post('/api/auth/register').send({
      name: 'Peer Student',
      email: 'peer.safeconnect@stanford.edu',
      password: 'StrongPassword#2026',
      college: 'Stanford University',
      department: 'Computer Science',
    });
    assert.equal(peerReg.status, 201);
    peerId = peerReg.body.data.user.id;

    const peerLogin = await request(app).post('/api/auth/login').send({
      email: 'peer.safeconnect@stanford.edu',
      password: 'StrongPassword#2026',
      portalRole: 'STUDENT',
    });
    peerToken = peerLogin.body.token;
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  it('creates a staged registration session with separate known skills & learning goals and blocks incomplete dashboard access', async () => {
    const createRes = await request(app)
      .post('/api/registration/sessions')
      .send({
        fullName: 'Nagaraj Test',
        email: 'nagaraj.assess@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'AI & Data',
        academicYear: '3rd Year',
        knownSkills: ['Python'],
        learningGoals: ['React'],
        questionCount: 5,
        termsAccepted: true,
      });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.session.status, 'ASSESSMENT_PENDING');
    assert.equal(createRes.body.assessments.length, 2);

    regSessionId = createRes.body.session.id;
    const knownAss = createRes.body.assessments.find(
      (a: { assessmentType: string }) => a.assessmentType === 'KNOWN_SKILL'
    );
    const goalAss = createRes.body.assessments.find(
      (a: { assessmentType: string }) => a.assessmentType === 'LEARNING_GOAL_BASELINE'
    );
    assert.ok(knownAss && goalAss);
    assert.equal(knownAss.questions.length, 5);
    assert.equal(goalAss.questions.length, 5);
    // Ensure correctIndex is stripped from client response
    assert.equal((knownAss.questions[0] as { correctIndex?: number }).correctIndex, undefined);

    knownAssessmentId = knownAss.id;
    goalAssessmentId = goalAss.id;
    knownQuestions = knownAss.questions;
    goalQuestions = goalAss.questions;

    // Dashboard access must be blocked while registration is incomplete
    const accessRes = await request(app)
      .get('/api/student/dashboard-access')
      .set('x-registration-session-id', regSessionId);
    assert.equal(accessRes.status, 403);
    assert.equal(accessRes.body.allowed, false);
    assert.equal(accessRes.body.redirectTo, '/register/assessment');
  });

  it('handles safe camera fallback, rejects unanswered questions, allows low scores, and activates account only after all assessments complete', async () => {
    // Camera denied alternative
    const camRes = await request(app)
      .post(`/api/registration/sessions/${regSessionId}/camera`)
      .send({ cameraStatus: 'DENIED_ALTERNATIVE' });
    assert.equal(camRes.status, 200);
    assert.equal(camRes.body.cameraStatus, 'DENIED_ALTERNATIVE');

    // Save partial progress -> ASSESSMENT_IN_PROGRESS
    const partialAnswers: Record<string, number> = { [knownQuestions[0].id]: 0 };
    const progRes = await request(app)
      .put(`/api/registration/sessions/${regSessionId}/assessments/${knownAssessmentId}/progress`)
      .send({ answers: partialAnswers });
    assert.equal(progRes.status, 200);

    // Reject unanswered required questions on submit
    const incompleteSubmit = await request(app)
      .post(`/api/registration/sessions/${regSessionId}/assessments/${knownAssessmentId}/submit`)
      .send({ answers: partialAnswers });
    assert.equal(incompleteSubmit.status, 400);

    // Cannot complete registration before all assessments are submitted
    const prematureComplete = await request(app)
      .post(`/api/registration/sessions/${regSessionId}/complete`);
    assert.equal(prematureComplete.status, 400);

    // Submit known skill assessment with all 5 answered
    const allKnownAnswers = Object.fromEntries(knownQuestions.map((q) => [q.id, 1]));
    const submitKnown = await request(app)
      .post(`/api/registration/sessions/${regSessionId}/assessments/${knownAssessmentId}/submit`)
      .send({ answers: allKnownAnswers });
    assert.equal(submitKnown.status, 200);
    assert.equal(submitKnown.body.assessment.status, 'SUBMITTED');
    assert.equal(submitKnown.body.sessionStatus, 'ASSESSMENT_IN_PROGRESS');

    // Submit learning goal baseline with intentionally low score (option 3) -> still succeeds
    const allGoalAnswers = Object.fromEntries(goalQuestions.map((q) => [q.id, 3]));
    const submitGoal = await request(app)
      .post(`/api/registration/sessions/${regSessionId}/assessments/${goalAssessmentId}/submit`)
      .send({ answers: allGoalAnswers });
    assert.equal(submitGoal.status, 200);
    assert.equal(submitGoal.body.assessment.status, 'SUBMITTED');
    assert.equal(submitGoal.body.sessionStatus, 'ASSESSMENT_COMPLETED');

    // Now complete registration
    const completeRes = await request(app)
      .post(`/api/registration/sessions/${regSessionId}/complete`);
    assert.equal(completeRes.status, 201);
    assert.equal(completeRes.body.status, 'COMPLETED');
    assert.ok(completeRes.body.token);
    studentToken = completeRes.body.token;
    studentId = completeRes.body.student.id;

    // Dashboard access is now allowed
    const dashRes = await request(app)
      .get('/api/student/dashboard-access')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.allowed, true);
    assert.deepEqual(dashRes.body.student.knownSkills, ['Python']);
    assert.deepEqual(dashRes.body.student.learningGoals, ['React']);
  });

  it('enforces accepted connections for SafeConnect messaging, moderates URLs/files/threats, supports appeals & admin decisions', async () => {
    // Establish accepted connection between student and peer
    const connReq = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ receiverId: peerId });
    assert.equal(connReq.status, 201);

    const connAccept = await request(app)
      .patch(`/api/connections/${connReq.body.data.connection.id}/accept`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(connAccept.status, 200);

    const convRes = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ recipientId: peerId });
    assert.equal(convRes.status, 201);
    conversationId = convRes.body.data.conversation.id;

    // 1. Suspicious link -> WARNING until confirmWarning: true
    const warnRes = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ content: 'Check https://bit.ly/skillforge-notes' });
    assert.equal(warnRes.status, 200);
    assert.equal(warnRes.body.outcome, 'WARNING');
    assert.equal(warnRes.body.linkScans[0].status, 'SUSPICIOUS');

    // 2. Malicious phishing link -> BLOCKED & not delivered to peer
    const malRes = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ content: 'Reset here https://login-verify.example.com/phish' });
    assert.equal(malRes.status, 201);
    assert.equal(malRes.body.outcome, 'BLOCKED');
    assert.equal(malRes.body.reportedToAdmin, true);

    // 3. Dangerous .exe attachment -> PENDING_REVIEW (QUARANTINED), hidden from peer
    const fileRes = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        content: 'Study installer attached',
        attachment: {
          name: 'notes-installer.exe',
          mimeType: 'application/octet-stream',
          sizeBytes: 1024,
        },
      });
    assert.equal(fileRes.status, 201);
    assert.equal(fileRes.body.outcome, 'PENDING_REVIEW');
    assert.equal(fileRes.body.attachment.scanStatus, 'QUARANTINED');
    quarantinedMsgId = fileRes.body.message.id;

    // Peer must NOT see blocked or quarantined messages
    const peerMsgs = await request(app)
      .get(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${peerToken}`);
    assert.equal(peerMsgs.status, 200);
    assert.equal(peerMsgs.body.messages.length, 0);

    // Sender appeals the quarantined message
    const appealRes = await request(app)
      .post(`/api/messaging/messages/${quarantinedMsgId}/appeal`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ appealNote: 'False positive, please review.' });
    assert.equal(appealRes.status, 200);
    assert.equal(appealRes.body.status, 'APPEALED');

    // Student cannot access admin moderation endpoints
    const studentAdminTry = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentAdminTry.status, 403);

    // Admin views incidents, links, files, appeals, audit logs, and approves release
    const incRes = await request(app)
      .get('/api/admin/moderation/incidents')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(incRes.status, 200);
    const qInc = incRes.body.incidents.find(
      (i: { message_id: string | null }) => i.message_id === quarantinedMsgId
    );
    assert.ok(qInc);
    quarantinedIncidentId = qInc.id;

    const linksRes = await request(app)
      .get('/api/admin/moderation/links')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(linksRes.status, 200);
    assert.ok(linksRes.body.links.length >= 1);

    const filesRes = await request(app)
      .get('/api/admin/moderation/files')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(filesRes.status, 200);
    assert.ok(filesRes.body.files.length >= 1);

    const ctxRes = await request(app)
      .get(`/api/admin/moderation/incidents/${quarantinedIncidentId}/context`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(ctxRes.status, 200);
    assert.equal(ctxRes.body.flaggedMessage.id, quarantinedMsgId);

    const decRes = await request(app)
      .post(`/api/admin/moderation/incidents/${quarantinedIncidentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE_RELEASE', notes: 'Verified safe for test' });
    assert.equal(decRes.status, 200);
    assert.equal(decRes.body.status, 'RELEASED');

    // 4. Violent threat auto-blocks profile & escalates to admin
    const threatRes = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ content: 'I will hurt you right now' });
    assert.equal(threatRes.status, 201);
    assert.equal(threatRes.body.outcome, 'BLOCKED');
    assert.equal(threatRes.body.profileBlocked, true);
    assert.equal(threatRes.body.reportedToAdmin, true);

    // Subsequent message from blocked user is rejected (403)
    const afterBlockSend = await request(app)
      .post(`/api/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ content: 'Hello again' });
    assert.equal(afterBlockSend.status, 403);

    // Admin audit logs and restrictions recorded
    const auditRes = await request(app)
      .get('/api/admin/moderation/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.body.logs.length >= 3);

    const restRes = await request(app)
      .get('/api/admin/moderation/restrictions')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(restRes.status, 200);
    assert.ok(
      restRes.body.restrictions.some((r: { userId: string }) => r.userId === studentId)
    );
  });
});
