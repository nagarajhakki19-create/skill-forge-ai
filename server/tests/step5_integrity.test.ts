import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-step5-integrity.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-step5-integrity.db');

function getSetCookies(res: { headers: Record<string, string | string[] | undefined> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Step 5 — Assessment Integrity Event Logging, Fair Review & Persistence', () => {
  const app = createApp();

  let adminToken = '';
  let adminCookies: string[] = [];
  let adminCsrf = '';
  let otherStudentToken = '';
  let sessionId = '';
  let pythonAssessmentId = '';
  let studentToken = '';
  let multiPersonEventId = '';
  let visibilityEventId = '';

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-step5-integrity.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    await prisma.user.create({
      data: {
        name: 'Integrity Admin',
        email: 'admin.step5@skillforge.edu',
        passwordHash: await hashPassword('AdminStep5#2026'),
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
      email: 'admin.step5@skillforge.edu',
      password: 'AdminStep5#2026',
      portalRole: 'ADMIN',
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;
    adminCookies = getSetCookies(adminLogin);
    const csrfRow = adminCookies.find((c) => c.startsWith('sf_csrf='));
    adminCsrf = csrfRow ? decodeURIComponent(csrfRow.split(';')[0].split('=')[1]) : '';

    await request(app).post('/api/auth/register').send({
      name: 'Other Student',
      email: 'other.step5@mit.edu',
      password: 'StrongPassword#2026',
      college: 'MIT',
      department: 'CS',
    });
    const otherLogin = await request(app).post('/api/auth/login').send({
      email: 'other.step5@mit.edu',
      password: 'StrongPassword#2026',
      portalRole: 'STUDENT',
    });
    otherStudentToken = otherLogin.body.token;
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch {
        // Ignore Windows file lock
      }
    }
  });

  it('logs assessment lifecycle & live detection events with deduplication and zero image storage', async () => {
    const createRes = await request(app).post('/api/registration/sessions').send({
      fullName: 'Ada Integrity',
      email: 'ada.step5@stanford.edu',
      password: 'StrongPassword#2026',
      college: 'Stanford University',
      department: 'Computer Science',
      academicYear: 'Year 3',
      knownSkills: ['Python'],
      learningGoals: [],
      questionCount: 5,
      termsAccepted: true,
    });
    assert.equal(createRes.status, 201);
    sessionId = createRes.body.session.id;
    pythonAssessmentId = createRes.body.assessments[0].id;
    const questions = createRes.body.assessments[0].questions as Array<{ id: string }>;

    // 1. Camera permission granted -> server automatically logs CAMERA_PERMISSION
    const camRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/camera`)
      .send({ cameraStatus: 'GRANTED' });
    assert.equal(camRes.status, 200);

    // 2. Client logs ASSESSMENT_STARTED
    const startRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({
        eventType: 'ASSESSMENT_STARTED',
        metadata: { cameraStatus: 'GRANTED' },
      });
    assert.equal(startRes.status, 201);
    assert.equal(startRes.body.event.severity, 'INFO');

    // Duplicate ASSESSMENT_STARTED inside cooldown is deduplicated safely
    const startDup = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({ eventType: 'ASSESSMENT_STARTED' });
    assert.equal(startDup.status, 200);
    assert.equal(startDup.body.deduplicated, true);

    // Reject client attempts to forge reviewStatus / severity or spoof ASSESSMENT_SUBMITTED via /events
    const forgedPayload = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({
        eventType: 'VISIBILITY_HIDDEN',
        reviewStatus: 'DISMISSED',
      });
    assert.equal(forgedPayload.status, 400);

    const spoofSubmitted = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({
        eventType: 'ASSESSMENT_SUBMITTED',
      });
    assert.equal(spoofSubmitted.status, 400);

    // 3. Camera disconnected event
    const discRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({ eventType: 'CAMERA_DISCONNECTED', metadata: { cameraStatus: 'DISCONNECTED' } });
    assert.equal(discRes.status, 201);
    assert.equal(discRes.body.event.severity, 'WARNING');
    assert.equal(discRes.body.event.reviewStatus, 'PENDING');

    // 4. Multiple-person warning (strips disallowed binary/data URI fields if ever sent)
    const multiRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({
        eventType: 'MULTIPLE_PEOPLE_WARNING',
        metadata: {
          detectionStatus: 'MULTIPLE_PEOPLE',
          personCount: 2,
          domain: 'data:image/png;base64,iVBORw0KGgo=',
        },
      });
    assert.equal(multiRes.status, 201);
    assert.equal(multiRes.body.event.severity, 'REVIEW_REQUIRED');
    assert.equal(multiRes.body.event.reviewStatus, 'PENDING');
    assert.equal(multiRes.body.event.metadata.domain, undefined);
    multiPersonEventId = multiRes.body.event.id;

    // 5. Detection unavailable
    const unavailRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({ eventType: 'DETECTION_UNAVAILABLE' });
    assert.equal(unavailRes.status, 201);
    assert.equal(unavailRes.body.event.severity, 'INFO');

    // 6. Browser visibility hidden
    const visRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({ eventType: 'VISIBILITY_HIDDEN', metadata: { visibilityState: 'hidden' } });
    assert.equal(visRes.status, 201);
    assert.equal(visRes.body.event.severity, 'WARNING');
    visibilityEventId = visRes.body.event.id;

    // Student adds explanation/appeal note (fair review)
    const expRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events/${multiPersonEventId}/explanation`)
      .send({ explanation: 'Roommate walked behind my desk while taking the Python check.' });
    assert.equal(expRes.status, 200);
    assert.equal(
      expRes.body.event.studentExplanation,
      'Roommate walked behind my desk while taking the Python check.'
    );

    // 7. Submit assessment (even with multiple-person warning, student must NOT be auto-failed)
    const answers = Object.fromEntries(questions.map((q) => [q.id, 0]));
    const subRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/assessments/${pythonAssessmentId}/submit`)
      .send({ answers });
    assert.equal(subRes.status, 200);
    assert.equal(subRes.body.assessment.status, 'SUBMITTED');

    // Complete registration cleanly
    const compRes = await request(app).post(`/api/registration/sessions/${sessionId}/complete`);
    assert.equal(compRes.status, 201);
    studentToken = compRes.body.token;
  });

  it('enforces role & ownership authorization on student and admin integrity endpoints', async () => {
    // 8. Unauthenticated student event endpoint blocked (401)
    const unauthStu = await request(app).get(`/api/student/assessments/${sessionId}/events`);
    assert.equal(unauthStu.status, 401);

    // Other student cannot read Ada's completed assessment events (403)
    const otherRead = await request(app)
      .get(`/api/student/assessments/${sessionId}/events`)
      .set('Authorization', `Bearer ${otherStudentToken}`);
    assert.equal(otherRead.status, 403);

    const otherRegRead = await request(app)
      .get(`/api/registration/sessions/${sessionId}/events`)
      .set('Authorization', `Bearer ${otherStudentToken}`);
    assert.equal(otherRegRead.status, 403);

    // Owning student CAN read their own assessment events
    const ownRead = await request(app)
      .get(`/api/student/assessments/${sessionId}/events`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(ownRead.status, 200);
    assert.ok(ownRead.body.data.events.some((e: { eventType: string }) => e.eventType === 'ASSESSMENT_SUBMITTED'));

    // Student cannot call admin integrity summary or review events (403)
    const stuAdminSum = await request(app)
      .get('/api/admin/integrity/summary')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(stuAdminSum.status, 403);

    const stuAdminRev = await request(app)
      .patch(`/api/admin/integrity/events/${multiPersonEventId}/review`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ reviewStatus: 'DISMISSED' });
    assert.equal(stuAdminRev.status, 403);

    // 9. Unauthenticated request to admin integrity returns 401
    const unauthAdmin = await request(app).get('/api/admin/integrity/summary');
    assert.equal(unauthAdmin.status, 401);
  });

  it('supports authorized admin review decisions, audit trail, and persistence across app restart', async () => {
    // 10. Admin loads summary & session detail
    const sumRes = await request(app)
      .get('/api/admin/integrity/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(sumRes.status, 200);
    const sessRow = sumRes.body.data.sessions.find(
      (s: { assessmentSessionId: string }) => s.assessmentSessionId === sessionId
    );
    assert.ok(sessRow);
    assert.ok(sessRow.infoCount >= 4); // CAMERA_PERMISSION, ASSESSMENT_STARTED, DETECTION_UNAVAILABLE, ASSESSMENT_SUBMITTED
    assert.ok(sessRow.warningCount >= 2); // CAMERA_DISCONNECTED, VISIBILITY_HIDDEN
    assert.equal(sessRow.reviewRequiredCount, 1);

    // Admin dismisses multiple-person false positive and marks visibility event NEEDS_FOLLOW_UP
    const dismissRes = await request(app)
      .patch(`/api/admin/integrity/events/${multiPersonEventId}/review`)
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        reviewStatus: 'DISMISSED',
        reviewerNotes: 'Verified benign background passerby from student note.',
      });
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.body.data.event.reviewStatus, 'DISMISSED');

    const followUpRes = await request(app)
      .patch(`/api/admin/integrity/events/${visibilityEventId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        reviewStatus: 'NEEDS_FOLLOW_UP',
        reviewerNotes: 'Confirm whether tab switch was unintentional.',
      });
    assert.equal(followUpRes.status, 200);
    assert.equal(followUpRes.body.data.event.reviewStatus, 'NEEDS_FOLLOW_UP');

    // 12. Simulate application restart via fresh createApp() instance querying persisted SQLite state
    const restartedApp = createApp();
    const detailAfterRestart = await request(restartedApp)
      .get(`/api/admin/integrity/sessions/${sessionId}/events`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(detailAfterRestart.status, 200);

    const persistedDismissed = detailAfterRestart.body.data.events.find(
      (e: { id: string }) => e.id === multiPersonEventId
    );
    assert.equal(persistedDismissed.reviewStatus, 'DISMISSED');
    assert.equal(
      persistedDismissed.reviewerNotes,
      'Verified benign background passerby from student note.'
    );
    assert.ok(persistedDismissed.reviewedAt);

    const auditAfterRestart = await request(restartedApp)
      .get('/api/admin/integrity/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(auditAfterRestart.status, 200);
    assert.ok(
      auditAfterRestart.body.data.logs.some(
        (l: { action: string; targetId: string }) =>
          l.action === 'INTEGRITY_EVENT_DISMISSED' && l.targetId === multiPersonEventId
      )
    );
  });
});
