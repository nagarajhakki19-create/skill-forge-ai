import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  getQuestionByIdForDomain,
  sanitizeQuestionsForClient,
  selectQuestionsForDomain,
} from './questionBank.mjs';
import { registerSafeConnectRoutes } from './safeConnectRoutes.mjs';

function parseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function hydrateAssessment(row) {
  const metaList = parseJson(row.question_ids, []);
  const answers = parseJson(row.answers, {});
  const rawQuestions = metaList.map((m) =>
    getQuestionByIdForDomain(m.sourceDomain, row.assessment_type, m.indexInPool)
  ).filter(Boolean);

  return {
    id: row.id,
    sessionId: row.session_id,
    domain: row.domain,
    assessmentType: row.assessment_type,
    questionCount: row.question_count,
    status: row.status,
    score: row.score,
    maxScore: row.max_score,
    percentage: row.percentage,
    submittedAt: row.submitted_at,
    answers,
    questions: sanitizeQuestionsForClient(rawQuestions),
  };
}

export function createApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  registerSafeConnectRoutes(app, db);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'skillforge-backend' });
  });

  // 1. Start temporary registration session & generate mandatory assessments
  app.post('/api/registration/sessions', (req, res) => {
    const {
      fullName,
      email,
      password,
      college,
      department,
      academicYear,
      knownSkills = [],
      learningGoals = [],
      questionCount = 5,
      termsAccepted,
      cameraRequired = true,
    } = req.body || {};

    if (!fullName || !email || !password || !college || !department || !academicYear) {
      return res.status(400).json({ error: 'All student profile fields are required.' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (!termsAccepted) {
      return res.status(400).json({ error: 'You must accept the Terms of Service and Privacy Policy.' });
    }

    const cleanKnown = Array.isArray(knownSkills) ? [...new Set(knownSkills.map(String).filter(Boolean))] : [];
    const cleanGoals = Array.isArray(learningGoals) ? [...new Set(learningGoals.map(String).filter(Boolean))] : [];

    if (cleanKnown.length === 0 && cleanGoals.length === 0) {
      return res.status(400).json({
        error: 'Select at least one existing skill or learning goal to generate your mandatory assessments.',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingStudent = db.prepare('SELECT id FROM students WHERE email = ?').get(normalizedEmail);
    if (existingStudent) {
      return res.status(409).json({ error: 'An account with this email is already registered.' });
    }

    const safeCount = Math.max(5, Math.min(10, Number(questionCount) || 5));
    const sessionId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = bcrypt.hashSync(String(password), 10);

    // Create session in DRAFT then transition to ASSESSMENT_PENDING once assessments are generated
    db.prepare(`
      INSERT INTO registration_sessions (
        id, full_name, email, password_hash, college, department, academic_year,
        known_skills, learning_goals, question_count, status, camera_required, camera_status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, 'PENDING', ?, ?)
    `).run(
      sessionId,
      String(fullName).trim(),
      normalizedEmail,
      passwordHash,
      String(college).trim(),
      String(department).trim(),
      String(academicYear).trim(),
      JSON.stringify(cleanKnown),
      JSON.stringify(cleanGoals),
      safeCount,
      cameraRequired ? 1 : 0,
      now,
      now
    );

    const insertAssessment = db.prepare(`
      INSERT INTO assessments (
        id, session_id, domain, assessment_type, question_count, question_ids,
        answers, status, max_score, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, '{}', 'PENDING', ?, ?)
    `);

    // Separate assessment for each selected known skill
    for (const skill of cleanKnown) {
      const questions = selectQuestionsForDomain(skill, safeCount, 'KNOWN_SKILL');
      const meta = questions.map((_, idx) => ({ sourceDomain: skill, indexInPool: idx }));
      insertAssessment.run(
        crypto.randomUUID(),
        sessionId,
        skill,
        'KNOWN_SKILL',
        questions.length,
        JSON.stringify(meta),
        questions.length,
        now
      );
    }

    // Baseline assessment for learning goals
    if (cleanGoals.length > 0) {
      const primaryGoal = cleanGoals[0];
      const questions = selectQuestionsForDomain(primaryGoal, safeCount, 'LEARNING_GOAL_BASELINE');
      const meta = questions.map((_, idx) => ({ sourceDomain: primaryGoal, indexInPool: idx }));
      insertAssessment.run(
        crypto.randomUUID(),
        sessionId,
        `Baseline: ${cleanGoals.join(', ')}`,
        'LEARNING_GOAL_BASELINE',
        questions.length,
        JSON.stringify(meta),
        questions.length,
        now
      );
    }

    db.prepare(`UPDATE registration_sessions SET status = 'ASSESSMENT_PENDING', updated_at = ? WHERE id = ?`).run(
      now,
      sessionId
    );

    const sessionRow = db.prepare('SELECT * FROM registration_sessions WHERE id = ?').get(sessionId);
    const assessmentRows = db.prepare('SELECT * FROM assessments WHERE session_id = ? ORDER BY created_at, id').all(sessionId);

    return res.status(201).json({
      session: {
        id: sessionRow.id,
        fullName: sessionRow.full_name,
        email: sessionRow.email,
        college: sessionRow.college,
        department: sessionRow.department,
        academicYear: sessionRow.academic_year,
        knownSkills: parseJson(sessionRow.known_skills, []),
        learningGoals: parseJson(sessionRow.learning_goals, []),
        questionCount: sessionRow.question_count,
        status: sessionRow.status,
        cameraRequired: Boolean(sessionRow.camera_required),
        cameraStatus: sessionRow.camera_status,
      },
      assessments: assessmentRows.map(hydrateAssessment),
    });
  });

  // 2. Get temporary registration session & assessments (supports browser refresh)
  app.get('/api/registration/sessions/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    const sessionRow = db.prepare('SELECT * FROM registration_sessions WHERE id = ?').get(sessionId);
    if (!sessionRow) {
      return res.status(404).json({ error: 'Registration session not found.' });
    }
    const assessmentRows = db.prepare('SELECT * FROM assessments WHERE session_id = ? ORDER BY created_at, id').all(sessionId);

    return res.json({
      session: {
        id: sessionRow.id,
        fullName: sessionRow.full_name,
        email: sessionRow.email,
        college: sessionRow.college,
        department: sessionRow.department,
        academicYear: sessionRow.academic_year,
        knownSkills: parseJson(sessionRow.known_skills, []),
        learningGoals: parseJson(sessionRow.learning_goals, []),
        questionCount: sessionRow.question_count,
        status: sessionRow.status,
        cameraRequired: Boolean(sessionRow.camera_required),
        cameraStatus: sessionRow.camera_status,
      },
      assessments: assessmentRows.map(hydrateAssessment),
    });
  });

  // 3. Record camera permission status (no footage recorded/uploaded/stored)
  app.post('/api/registration/sessions/:sessionId/camera', (req, res) => {
    const { sessionId } = req.params;
    const { cameraStatus } = req.body || {};
    const allowed = ['GRANTED', 'DENIED_ALTERNATIVE', 'UNAVAILABLE_ALTERNATIVE'];
    if (!allowed.includes(cameraStatus)) {
      return res.status(400).json({ error: 'Invalid camera status.' });
    }
    const sessionRow = db.prepare('SELECT * FROM registration_sessions WHERE id = ?').get(sessionId);
    if (!sessionRow) {
      return res.status(404).json({ error: 'Registration session not found.' });
    }
    if (sessionRow.status === 'COMPLETED') {
      return res.status(409).json({ error: 'Registration is already completed.' });
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE registration_sessions SET camera_status = ?, updated_at = ? WHERE id = ?').run(
      cameraStatus,
      now,
      sessionId
    );

    return res.json({ ok: true, cameraStatus });
  });

  // 4. Save partial answers during assessment (preserves state across browser refresh)
  app.put('/api/registration/sessions/:sessionId/assessments/:assessmentId/progress', (req, res) => {
    const { sessionId, assessmentId } = req.params;
    const { answers } = req.body || {};

    const sessionRow = db.prepare('SELECT * FROM registration_sessions WHERE id = ?').get(sessionId);
    if (!sessionRow) return res.status(404).json({ error: 'Registration session not found.' });
    if (sessionRow.status === 'COMPLETED') {
      return res.status(409).json({ error: 'Registration already finalized.' });
    }

    const assessmentRow = db
      .prepare('SELECT * FROM assessments WHERE id = ? AND session_id = ?')
      .get(assessmentId, sessionId);
    if (!assessmentRow) return res.status(404).json({ error: 'Assessment not found for this session.' });
    if (assessmentRow.status === 'SUBMITTED') {
      return res.status(409).json({ error: 'Assessment has already been submitted.' });
    }

    const cleanAnswers = answers && typeof answers === 'object' ? answers : {};
    const now = new Date().toISOString();

    db.prepare(`UPDATE assessments SET answers = ?, status = 'IN_PROGRESS' WHERE id = ?`).run(
      JSON.stringify(cleanAnswers),
      assessmentId
    );
    if (sessionRow.status === 'ASSESSMENT_PENDING') {
      db.prepare(`UPDATE registration_sessions SET status = 'ASSESSMENT_IN_PROGRESS', updated_at = ? WHERE id = ?`).run(
        now,
        sessionId
      );
    }

    return res.json({ ok: true, status: 'IN_PROGRESS', answers: cleanAnswers });
  });

  // 5. Submit an assessment with strict server-side validation and scoring
  app.post('/api/registration/sessions/:sessionId/assessments/:assessmentId/submit', (req, res) => {
    const { sessionId, assessmentId } = req.params;
    const { answers } = req.body || {};

    const sessionRow = db.prepare('SELECT * FROM registration_sessions WHERE id = ?').get(sessionId);
    if (!sessionRow) return res.status(404).json({ error: 'Registration session not found.' });
    if (sessionRow.status === 'COMPLETED') {
      return res.status(409).json({ error: 'Registration has already been completed.' });
    }

    const assessmentRow = db
      .prepare('SELECT * FROM assessments WHERE id = ? AND session_id = ?')
      .get(assessmentId, sessionId);
    if (!assessmentRow) {
      return res.status(404).json({ error: 'Assessment does not belong to this registration session.' });
    }
    if (assessmentRow.status === 'SUBMITTED') {
      return res.status(409).json({ error: 'Duplicate submission rejected: assessment already submitted.' });
    }

    if (sessionRow.camera_required === 1 && sessionRow.camera_status === 'PENDING') {
      return res.status(403).json({
        error: 'Camera verification or approved alternative confirmation is required before submitting.',
      });
    }

    const submittedAnswers = answers && typeof answers === 'object' ? answers : parseJson(assessmentRow.answers, {});
    const metaList = parseJson(assessmentRow.question_ids, []);
    const questions = metaList.map((m) =>
      getQuestionByIdForDomain(m.sourceDomain, assessmentRow.assessment_type, m.indexInPool)
    );

    const unansweredIds = [];
    let score = 0;

    for (const q of questions) {
      if (!q) continue;
      const ans = submittedAnswers[q.id];
      const isValidOption = Number.isInteger(ans) && ans >= 0 && ans < q.options.length;
      if (!isValidOption) {
        unansweredIds.push(q.id);
      } else if (ans === q.correctIndex) {
        score += 1;
      }
    }

    if (unansweredIds.length > 0) {
      return res.status(400).json({
        error: `All questions must be answered before submission. ${unansweredIds.length} question(s) remain unanswered.`,
        unansweredQuestionIds: unansweredIds,
      });
    }

    const maxScore = questions.length;
    const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE assessments
      SET answers = ?, status = 'SUBMITTED', score = ?, max_score = ?, percentage = ?, submitted_at = ?
      WHERE id = ?
    `).run(JSON.stringify(submittedAnswers), score, maxScore, percentage, now, assessmentId);

    const remaining = db
      .prepare(`SELECT COUNT(*) AS cnt FROM assessments WHERE session_id = ? AND status != 'SUBMITTED'`)
      .get(sessionId);

    const nextSessionStatus = remaining.cnt === 0 ? 'ASSESSMENT_COMPLETED' : 'ASSESSMENT_IN_PROGRESS';
    db.prepare('UPDATE registration_sessions SET status = ?, updated_at = ? WHERE id = ?').run(
      nextSessionStatus,
      now,
      sessionId
    );

    return res.json({
      ok: true,
      assessment: {
        id: assessmentId,
        domain: assessmentRow.domain,
        status: 'SUBMITTED',
        score,
        maxScore,
        percentage,
        submittedAt: now,
      },
      sessionStatus: nextSessionStatus,
    });
  });

  // 6. Finalize registration ONLY after all mandatory assessments are SUBMITTED
  app.post('/api/registration/sessions/:sessionId/complete', (req, res) => {
    const { sessionId } = req.params;
    const sessionRow = db.prepare('SELECT * FROM registration_sessions WHERE id = ?').get(sessionId);
    if (!sessionRow) {
      return res.status(404).json({ error: 'Registration session not found.' });
    }
    if (sessionRow.status === 'COMPLETED') {
      return res.status(409).json({ error: 'Registration has already been finalized.' });
    }

    const assessmentRows = db.prepare('SELECT * FROM assessments WHERE session_id = ?').all(sessionId);
    if (assessmentRows.length === 0) {
      return res.status(403).json({ error: 'No assessments found for this registration session.' });
    }

    const incomplete = assessmentRows.filter((a) => a.status !== 'SUBMITTED' || a.score === null);
    if (incomplete.length > 0) {
      return res.status(403).json({
        error: 'Cannot complete registration: all mandatory assessments must be submitted first.',
        remainingAssessments: incomplete.map((a) => ({ id: a.id, domain: a.domain, status: a.status })),
      });
    }

    const existingStudent = db.prepare('SELECT id FROM students WHERE email = ?').get(sessionRow.email);
    if (existingStudent) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const studentId = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO students (
          id, full_name, email, password_hash, college, department, academic_year,
          known_skills, learning_goals, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
      `).run(
        studentId,
        sessionRow.full_name,
        sessionRow.email,
        sessionRow.password_hash,
        sessionRow.college,
        sessionRow.department,
        sessionRow.academic_year,
        sessionRow.known_skills,
        sessionRow.learning_goals,
        now
      );

      db.prepare('UPDATE assessments SET student_id = ? WHERE session_id = ?').run(studentId, sessionId);
      db.prepare(`
        UPDATE registration_sessions
        SET status = 'COMPLETED', student_id = ?, updated_at = ?
        WHERE id = ?
      `).run(studentId, now, sessionId);

      db.prepare('INSERT INTO auth_sessions (token, student_id, created_at) VALUES (?, ?, ?)').run(
        token,
        studentId,
        now
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return res.status(201).json({
      status: 'COMPLETED',
      token,
      student: {
        id: studentId,
        fullName: sessionRow.full_name,
        email: sessionRow.email,
        college: sessionRow.college,
        department: sessionRow.department,
        academicYear: sessionRow.academic_year,
        knownSkills: parseJson(sessionRow.known_skills, []),
        learningGoals: parseJson(sessionRow.learning_goals, []),
        status: 'ACTIVE',
      },
    });
  });

  // 7. Student & Admin Login
  app.post('/api/auth/login', (req, res) => {
    const { email, password, portalRole } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const student = db.prepare('SELECT * FROM students WHERE email = ?').get(normalizedEmail);
    if (!student || !bcrypt.compareSync(String(password), student.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password, or registration not completed yet.' });
    }
    if (student.status === 'BLOCKED') {
      return res.status(403).json({
        error: 'Your profile has been blocked due to a SafeConnect violence/abuse violation and reported to administrators.',
      });
    }

    const dbRole = student.role || 'STUDENT';
    if (portalRole === 'ADMIN' && dbRole !== 'ADMIN' && dbRole !== 'BOTH') {
      return res.status(403).json({ error: 'This account does not have administrator access.' });
    }

    const effectiveRole =
      dbRole === 'BOTH' ? (portalRole === 'ADMIN' ? 'ADMIN' : 'STUDENT') : dbRole;

    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date().toISOString();
    db.prepare('INSERT INTO auth_sessions (token, student_id, created_at) VALUES (?, ?, ?)').run(
      token,
      student.id,
      now
    );

    return res.json({
      token,
      student: {
        id: student.id,
        fullName: student.full_name,
        email: student.email,
        college: student.college,
        department: student.department,
        academicYear: student.academic_year,
        knownSkills: parseJson(student.known_skills, []),
        learningGoals: parseJson(student.learning_goals, []),
        status: student.status,
        role: effectiveRole,
        canAccessAdmin: dbRole === 'ADMIN' || dbRole === 'BOTH',
      },
    });
  });

  // 7b. Verify active auth session
  app.get('/api/auth/me', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ authenticated: false, error: 'Authentication required.' });
    }
    const row = db
      .prepare(`
        SELECT s.* FROM auth_sessions a
        JOIN students s ON s.id = a.student_id
        WHERE a.token = ? AND s.status = 'ACTIVE'
      `)
      .get(token);

    if (!row) {
      return res.status(401).json({ authenticated: false, error: 'Invalid or expired session.' });
    }

    const dbRole = row.role || 'STUDENT';
    return res.json({
      authenticated: true,
      user: {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        role: dbRole,
        canAccessAdmin: dbRole === 'ADMIN' || dbRole === 'BOTH',
      },
    });
  });

  // 8. Server-side Student Dashboard guard
  app.get('/api/student/dashboard-access', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (token) {
      const authRow = db
        .prepare(`
          SELECT s.* FROM auth_sessions a
          JOIN students s ON s.id = a.student_id
          WHERE a.token = ? AND s.status = 'ACTIVE'
        `)
        .get(token);

      if (authRow) {
        const assessments = db
          .prepare('SELECT id, domain, assessment_type, score, max_score, percentage, submitted_at FROM assessments WHERE student_id = ?')
          .all(authRow.id);

        return res.json({
          allowed: true,
          student: {
            id: authRow.id,
            fullName: authRow.full_name,
            email: authRow.email,
            college: authRow.college,
            department: authRow.department,
            academicYear: authRow.academic_year,
            knownSkills: parseJson(authRow.known_skills, []),
            learningGoals: parseJson(authRow.learning_goals, []),
          },
          assessments,
        });
      }
    }

    const regSessionId = req.headers['x-registration-session-id'];
    if (typeof regSessionId === 'string' && regSessionId) {
      const regSession = db.prepare('SELECT id, status FROM registration_sessions WHERE id = ?').get(regSessionId);
      if (regSession && regSession.status !== 'COMPLETED') {
        return res.status(403).json({
          allowed: false,
          status: regSession.status,
          redirectTo: '/register/assessment',
          error: 'Mandatory skill assessments must be completed before accessing the Student Dashboard.',
        });
      }
    }

    return res.status(401).json({
      allowed: false,
      redirectTo: '/login',
      error: 'Please sign in or complete registration with mandatory skill assessments.',
    });
  });

  return app;
}
