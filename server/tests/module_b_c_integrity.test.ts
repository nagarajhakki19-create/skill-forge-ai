import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-module-bc-integrity.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-module-bc-integrity.db');

describe('Module B & C — Backend Integrity API, Privacy & Admin Review', () => {
  const app = createApp();

  let adminToken = '';
  let sessionId = '';
  let assessmentId = '';
  let patternEventId = '';

  before(async () => {
    try {
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
    } catch {
      // Ignore Windows SQLite lock
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-module-bc-integrity.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    await prisma.user.create({
      data: {
        name: 'ModuleBC Admin',
        email: 'admin.modulebc@skillforge.edu',
        passwordHash: await hashPassword('AdminModBC#2026'),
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

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'admin.modulebc@skillforge.edu',
      password: 'AdminModBC#2026',
      portalRole: 'ADMIN',
    });
    assert.equal(loginRes.status, 200);
    adminToken = loginRes.body.token;
  });

  after(async () => {
    await disconnectDatabase(prisma);
    try {
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
    } catch {
      // Ignore Windows SQLite lock
    }
  });

  it('persists Module B & C integrity events with rate limiting, privacy filtering, and admin filtering', async () => {
    const startRes = await request(app)
      .post('/api/registration/sessions')
      .send({
        fullName: 'Linus Tester',
        email: 'linus.modulebc@skillforge.edu',
        password: 'StudentModBC#2026',
        college: 'MIT',
        department: 'Computer Science',
        academicYear: 'Year 3',
        knownSkills: ['Python'],
        learningGoals: [],
        questionCount: 5,
        termsAccepted: true,
      });
    assert.equal(startRes.status, 201);
    sessionId = startRes.body.session.id;
    assessmentId = startRes.body.assessments[0].id;

    const camRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/camera`)
      .send({ cameraStatus: 'GRANTED' });
    assert.equal(camRes.status, 200);

    // Record Module B events + verify unsafe/image/biometric keys are dropped
    const orientRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({
        eventType: 'HEAD_ORIENTATION_REMINDER',
        assessmentId,
        metadata: {
          headStatus: 'LOOKING_AWAY_LEFT',
          yawDeg: -22.5,
          pitchDeg: 3.1,
          rollDeg: 1.0,
          faceEmbedding: 'should-never-store',
          domain: 'data:image/png;base64,AAA',
        },
      });
    assert.equal(orientRes.status, 201);
    assert.equal(orientRes.body.event.severity, 'WARNING');
    assert.equal(orientRes.body.event.metadata.yawDeg, -22.5);
    assert.equal(orientRes.body.event.metadata.faceEmbedding, undefined);
    assert.equal(orientRes.body.event.metadata.domain, undefined);

    // Rapid duplicate is deduplicated by backend cooldown
    const orientDup = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({ eventType: 'HEAD_ORIENTATION_REMINDER', assessmentId });
    assert.equal(orientDup.status, 200);
    assert.equal(orientDup.body.deduplicated, true);

    const patternRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/events`)
      .send({
        eventType: 'HEAD_MOVEMENT_PATTERN',
        assessmentId,
        metadata: { headStatus: 'PATTERN_DETECTED', patternType: 'REPEATED_LEFT_RIGHT' },
      });
    assert.equal(patternRes.status, 201);
    assert.equal(patternRes.body.event.severity, 'REVIEW_REQUIRED');
    patternEventId = patternRes.body.event.id;

    const moduleBCEvents = [
      { eventType: 'FACE_DETECTION_UNAVAILABLE', expectedSeverity: 'INFO' },
      { eventType: 'ASSESSMENT_TAB_HIDDEN', expectedSeverity: 'WARNING' },
      { eventType: 'ASSESSMENT_TAB_VISIBLE', expectedSeverity: 'INFO' },
      { eventType: 'WINDOW_BLUR', expectedSeverity: 'WARNING' },
      { eventType: 'WINDOW_FOCUS', expectedSeverity: 'INFO' },
      { eventType: 'FULLSCREEN_ENTER', expectedSeverity: 'INFO' },
      { eventType: 'FULLSCREEN_EXIT', expectedSeverity: 'WARNING' },
    ];

    for (const item of moduleBCEvents) {
      const res = await request(app)
        .post(`/api/registration/sessions/${sessionId}/events`)
        .send({ eventType: item.eventType, assessmentId });
      assert.equal(res.status, 201, `${item.eventType} failed: ${res.status}`);
      assert.equal(res.body.event.severity, item.expectedSeverity);
    }

    // Admin summary exposes eventTypes for Module B & C filtering
    const sumRes = await request(app)
      .get('/api/admin/integrity/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(sumRes.status, 200);
    const row = sumRes.body.data.sessions.find(
      (s: { assessmentSessionId: string }) => s.assessmentSessionId === sessionId
    );
    assert.ok(row);
    assert.ok(row.eventTypes.includes('HEAD_MOVEMENT_PATTERN'));
    assert.ok(row.eventTypes.includes('ASSESSMENT_TAB_HIDDEN'));
    assert.ok(row.eventTypes.includes('FULLSCREEN_ENTER'));

    // Admin dismisses head movement pattern false positive
    const revRes = await request(app)
      .patch(`/api/admin/integrity/events/${patternEventId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reviewStatus: 'DISMISSED', reviewerNotes: 'Benign dual-monitor glance.' });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.body.data.event.reviewStatus, 'DISMISSED');

    // Auto-end session on tab switch locks session & blocks dashboard / account activation
    const firstQId = (
      await request(app).get(`/api/registration/sessions/${sessionId}`)
    ).body.assessments[0].questions[0].id as string;
    const autoEndRes = await request(app)
      .post(`/api/registration/sessions/${sessionId}/auto-end`)
      .send({
        reason: 'Switched to another browser tab during test.',
        answersByAssessmentId: {
          [assessmentId]: { [firstQId]: 0 },
        },
      });
    assert.equal(autoEndRes.status, 200);
    assert.equal(autoEndRes.body.autoEnded, true);
    assert.equal(autoEndRes.body.locked, true);
    assert.equal(autoEndRes.body.sessionStatus, 'TAB_VIOLATION_LOCKED');
    assert.equal(autoEndRes.body.assessments[0].status, 'SUBMITTED');

    // Completing registration & accessing dashboard MUST be blocked (403 Forbidden)
    const completeBlockedRes = await request(app).post(
      `/api/registration/sessions/${sessionId}/complete`
    );
    assert.equal(completeBlockedRes.status, 403);

    const dashBlockedRes = await request(app)
      .get('/api/student/dashboard-access')
      .set('x-registration-session-id', sessionId);
    assert.equal(dashBlockedRes.status, 403);
    assert.equal(dashBlockedRes.body.allowed, false);
    assert.equal(dashBlockedRes.body.locked, true);
  });
});
