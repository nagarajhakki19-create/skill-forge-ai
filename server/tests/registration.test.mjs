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

async function req(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

test('SkillForge AI Mandatory Assessment Registration Suite', async (t) => {
  const { db, server, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  await t.test('1. Multi-skill & learning goal generates separate assessments (5-question)', async () => {
    const res = await req(baseUrl, '/api/registration/sessions', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Maya Lin',
        email: 'maya.multi@stanford.edu',
        password: 'password123',
        college: 'Stanford University',
        department: 'Computer Science',
        academicYear: 'Junior (Year 3)',
        knownSkills: ['Python', 'React', 'Database Management'],
        learningGoals: ['Machine Learning'],
        questionCount: 5,
        termsAccepted: true,
      }),
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.session.status, 'ASSESSMENT_PENDING');
    // 3 known skills + 1 learning goal baseline = 4 assessments
    assert.equal(res.body.assessments.length, 4);
    for (const a of res.body.assessments) {
      assert.equal(a.questions.length, 5);
      // Ensure correctIndex is never leaked to client
      assert.equal('correctIndex' in a.questions[0], false);
    }
  });

  await t.test('2. Ten-question assessment generation & camera permission states', async () => {
    const create = await req(baseUrl, '/api/registration/sessions', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Aarav Sharma',
        email: 'aarav.10q@mit.edu',
        password: 'password123',
        college: 'MIT',
        department: 'EECS',
        academicYear: 'Senior (Year 4)',
        knownSkills: ['JavaScript'],
        learningGoals: [],
        questionCount: 10,
        termsAccepted: true,
      }),
    });

    assert.equal(create.status, 201);
    assert.equal(create.body.assessments.length, 1);
    assert.equal(create.body.assessments[0].questions.length, 10);

    const sid = create.body.session.id;
    const aid = create.body.assessments[0].id;

    // Cannot submit while cameraStatus is PENDING
    const fullAnswers = {};
    for (const q of create.body.assessments[0].questions) fullAnswers[q.id] = 0;

    const blockedCam = await req(baseUrl, `/api/registration/sessions/${sid}/assessments/${aid}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers: fullAnswers }),
    });
    assert.equal(blockedCam.status, 403);

    // Camera denied -> approved alternative works
    const camDenied = await req(baseUrl, `/api/registration/sessions/${sid}/camera`, {
      method: 'POST',
      body: JSON.stringify({ cameraStatus: 'DENIED_ALTERNATIVE' }),
    });
    assert.equal(camDenied.status, 200);
    assert.equal(camDenied.body.cameraStatus, 'DENIED_ALTERNATIVE');

    // Camera granted also works
    const camGranted = await req(baseUrl, `/api/registration/sessions/${sid}/camera`, {
      method: 'POST',
      body: JSON.stringify({ cameraStatus: 'GRANTED' }),
    });
    assert.equal(camGranted.status, 200);
    assert.equal(camGranted.body.cameraStatus, 'GRANTED');
  });

  await t.test('3. Attempting to skip, unanswered questions, refresh persistence, duplicate submit, and dashboard guard', async () => {
    const create = await req(baseUrl, '/api/registration/sessions', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Elena Rostova',
        email: 'elena@berkeley.edu',
        password: 'password123',
        college: 'UC Berkeley',
        department: 'Data Science',
        academicYear: 'Sophomore (Year 2)',
        knownSkills: ['Java'],
        learningGoals: ['UI/UX Design'],
        questionCount: 5,
        termsAccepted: true,
      }),
    });
    assert.equal(create.status, 201);
    const sid = create.body.session.id;
    const [a1, a2] = create.body.assessments;

    // Direct dashboard access before completion -> blocked (403 with redirectTo /register/assessment)
    const dashBefore = await req(baseUrl, '/api/student/dashboard-access', {
      headers: { 'x-registration-session-id': sid },
    });
    assert.equal(dashBefore.status, 403);
    assert.equal(dashBefore.body.allowed, false);
    assert.equal(dashBefore.body.redirectTo, '/register/assessment');

    // Unauthenticated dashboard access -> 401
    const dashAnon = await req(baseUrl, '/api/student/dashboard-access');
    assert.equal(dashAnon.status, 401);
    assert.equal(dashAnon.body.allowed, false);

    // Attempting to skip assessments -> 403, student NOT in students table
    const skipAttempt = await req(baseUrl, `/api/registration/sessions/${sid}/complete`, {
      method: 'POST',
    });
    assert.equal(skipAttempt.status, 403);
    const studentCount = db.prepare('SELECT COUNT(*) AS c FROM students WHERE email = ?').get('elena@berkeley.edu');
    assert.equal(studentCount.c, 0);

    // Grant camera
    await req(baseUrl, `/api/registration/sessions/${sid}/camera`, {
      method: 'POST',
      body: JSON.stringify({ cameraStatus: 'GRANTED' }),
    });

    // Save partial answers (simulate browser refresh mid-assessment)
    const partialAnswers = {
      [a1.questions[0].id]: 1,
      [a1.questions[1].id]: 0,
      [a1.questions[2].id]: 2,
      [a1.questions[3].id]: 2,
    };
    const prog = await req(baseUrl, `/api/registration/sessions/${sid}/assessments/${a1.id}/progress`, {
      method: 'PUT',
      body: JSON.stringify({ answers: partialAnswers }),
    });
    assert.equal(prog.status, 200);

    // Simulate browser refresh -> GET session restores IN_PROGRESS and saved answers
    const refreshed = await req(baseUrl, `/api/registration/sessions/${sid}`);
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.body.session.status, 'ASSESSMENT_IN_PROGRESS');
    assert.equal(Object.keys(refreshed.body.assessments[0].answers).length, 4);

    // Attempt to submit with 1 unanswered question -> 400
    const incompleteSubmit = await req(baseUrl, `/api/registration/sessions/${sid}/assessments/${a1.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers: partialAnswers }),
    });
    assert.equal(incompleteSubmit.status, 400);
    assert.deepEqual(incompleteSubmit.body.unansweredQuestionIds, [a1.questions[4].id]);

    // Answer all 5 questions in a1 & submit -> 200 with server-calculated score
    const fullA1 = { ...partialAnswers, [a1.questions[4].id]: 2 };
    const sub1 = await req(baseUrl, `/api/registration/sessions/${sid}/assessments/${a1.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers: fullA1 }),
    });
    assert.equal(sub1.status, 200);
    assert.equal(sub1.body.assessment.status, 'SUBMITTED');
    assert.equal(typeof sub1.body.assessment.score, 'number');
    assert.equal(sub1.body.sessionStatus, 'ASSESSMENT_IN_PROGRESS');

    // Duplicate submission of a1 -> 409
    const dupSub1 = await req(baseUrl, `/api/registration/sessions/${sid}/assessments/${a1.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers: fullA1 }),
    });
    assert.equal(dupSub1.status, 409);

    // Still cannot complete registration while a2 is PENDING -> 403
    const skipSecond = await req(baseUrl, `/api/registration/sessions/${sid}/complete`, {
      method: 'POST',
    });
    assert.equal(skipSecond.status, 403);

    // Answer all 5 questions in a2 & submit
    const fullA2 = {};
    for (const q of a2.questions) fullA2[q.id] = 0;
    const sub2 = await req(baseUrl, `/api/registration/sessions/${sid}/assessments/${a2.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers: fullA2 }),
    });
    assert.equal(sub2.status, 200);
    assert.equal(sub2.body.sessionStatus, 'ASSESSMENT_COMPLETED');

    // Complete registration -> 201 COMPLETED + auth token
    const complete = await req(baseUrl, `/api/registration/sessions/${sid}/complete`, {
      method: 'POST',
    });
    assert.equal(complete.status, 201);
    assert.equal(complete.body.status, 'COMPLETED');
    assert.ok(complete.body.token);

    // Duplicate completion -> 409
    const dupComplete = await req(baseUrl, `/api/registration/sessions/${sid}/complete`, {
      method: 'POST',
    });
    assert.equal(dupComplete.status, 409);

    // Dashboard access with Bearer token -> 200 allowed: true
    const dashAfter = await req(baseUrl, '/api/student/dashboard-access', {
      headers: { Authorization: `Bearer ${complete.body.token}` },
    });
    assert.equal(dashAfter.status, 200);
    assert.equal(dashAfter.body.allowed, true);
    assert.equal(dashAfter.body.student.email, 'elena@berkeley.edu');
    assert.equal(dashAfter.body.assessments.length, 2);

    // Login works for completed student
    const loginRes = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'elena@berkeley.edu', password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.token);
  });
});
