import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Configure isolated test SQLite DB before importing app/prisma
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-auth.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-auth.db');

function getSetCookies(res: { headers: Record<string, string | string[] | undefined> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Step 11 — Complete Authentication System', () => {
  const app = createApp();
  let seededAdminId = '';
  let registeredStudentId = '';

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-auth.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    // Create a single test administrator directly in DB for RBAC tests
    const admin = await prisma.user.create({
      data: {
        name: 'Campus Admin',
        email: 'admin@stanford.edu',
        passwordHash: await hashPassword('AdminPass#2026'),
        role: 'ADMIN',
        profile: {
          create: {
            college: 'Stanford University',
            department: 'Administration',
          },
        },
      },
    });
    seededAdminId = admin.id;
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch {
        // Ignore Windows handle lock during process exit
      }
    }
  });

  it('1. Valid student registration hashes password, assigns STUDENT role, normalizes email, and sets HttpOnly session cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Maya Lin',
        email: '  MAYA.LIN@Stanford.edu  ',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Computer Science',
        knownSkills: ['Python', 'TypeScript'],
        learningGoals: ['Design Systems'],
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, 'maya.lin@stanford.edu');
    assert.equal(res.body.data.user.role, 'STUDENT');
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.equal(res.body.data.user.profile.college, 'Stanford University');
    assert.equal(typeof res.body.data.csrfToken, 'string');
    registeredStudentId = res.body.data.user.id;

    const cookies = getSetCookies(res);
    const sessionCookie = cookies.find((c) => c.startsWith('sf_session='));
    assert.ok(sessionCookie);
    assert.ok(sessionCookie.includes('HttpOnly'));
    assert.ok(sessionCookie.includes('SameSite=Lax'));

    const dbUser = await prisma.user.findUnique({ where: { id: registeredStudentId } });
    assert.ok(dbUser);
    assert.notEqual(dbUser.passwordHash, 'StrongPassword#2026');
    assert.ok(dbUser.passwordHash.startsWith('$2'));
  });

  it('2. Duplicate email registration returns 409 CONFLICT (case-insensitive)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Duplicate Maya',
        email: 'maya.lin@stanford.edu',
        password: 'AnotherPassword#2026',
        college: 'Stanford University',
        department: 'Computer Science',
      });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'CONFLICT');
  });

  it('3. Invalid registration data and client-supplied role=ADMIN are rejected with 400', async () => {
    const badRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'A',
        email: 'not-an-email',
        password: '123',
        college: '',
        department: '',
      });

    assert.equal(badRes.status, 400);
    assert.equal(badRes.body.success, false);
    assert.equal(badRes.body.error.code, 'VALIDATION_ERROR');

    const escalationRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Role Escalation Attempt',
        email: 'hacker@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'CS',
        role: 'ADMIN',
      });

    assert.equal(escalationRes.status, 400);
    assert.equal(escalationRes.body.error.code, 'VALIDATION_ERROR');

    const hacker = await prisma.user.findUnique({ where: { email: 'hacker@stanford.edu' } });
    assert.equal(hacker, null);
  });

  it('4. Successful login creates DB-backed session, sets HttpOnly cookie, and emits rate limit headers', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'StrongPassword#2026',
        portal: 'student',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, 'STUDENT');
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.ok(res.headers['ratelimit-limit']);

    const cookies = getSetCookies(res);
    assert.ok(cookies.some((c) => c.startsWith('sf_session=') && c.includes('HttpOnly')));
  });

  it('5. Incorrect password returns generic 401 UNAUTHORIZED without leaking account existence', async () => {
    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'WrongPassword#999',
      });

    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.body.success, false);
    assert.equal(wrongPass.body.error.message, 'Invalid email or password');

    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'nobody@stanford.edu',
        password: 'WrongPassword#999',
      });

    assert.equal(unknownEmail.status, 401);
    assert.equal(unknownEmail.body.error.message, 'Invalid email or password');
  });

  it('6. GET /api/auth/me returns user id, name, email, role, profile, and skills without passwordHash', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'StrongPassword#2026',
      });

    const cookies = loginRes.headers['set-cookie'];
    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookies);

    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.success, true);
    assert.equal(meRes.body.data.user.id, registeredStudentId);
    assert.equal(meRes.body.data.user.name, 'Maya Lin');
    assert.equal(meRes.body.data.user.email, 'maya.lin@stanford.edu');
    assert.equal(meRes.body.data.user.role, 'STUDENT');
    assert.equal(meRes.body.data.user.passwordHash, undefined);
    assert.equal(meRes.body.data.user.profile.college, 'Stanford University');
    assert.ok(Array.isArray(meRes.body.data.user.skills));
    assert.ok(meRes.body.data.user.skills.length >= 2);
  });

  it('7. Logout enforces CSRF, invalidates server-side session in SQLite, and clears cookie', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'StrongPassword#2026',
      });

    const cookies = loginRes.headers['set-cookie'];
    const csrfToken = loginRes.body.data.csrfToken as string;

    // Missing CSRF token should be rejected
    const missingCsrfRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookies);
    assert.equal(missingCsrfRes.status, 403);

    // Valid CSRF token logs out and revokes DB session
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.success, true);
    assert.ok(getSetCookies(logoutRes).some((c) => c.startsWith('sf_session=;')));

    // Old session cookie can no longer access /api/auth/me
    const afterLogoutMe = await request(app).get('/api/auth/me').set('Cookie', cookies);
    assert.equal(afterLogoutMe.status, 401);
  });

  it('8. Authenticated student can access protected student endpoints', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'StrongPassword#2026',
      });

    const studentRes = await request(app)
      .get('/api/student/overview')
      .set('Cookie', loginRes.headers['set-cookie']);

    assert.equal(studentRes.status, 200);
    assert.equal(studentRes.body.success, true);
    assert.equal(studentRes.body.data.userId, registeredStudentId);
    assert.equal(studentRes.body.data.role, 'STUDENT');
  });

  it('9. Student is blocked from admin endpoints and admin portal login (403 FORBIDDEN)', async () => {
    const portalAttempt = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'StrongPassword#2026',
        portal: 'admin',
      });
    assert.equal(portalAttempt.status, 403);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'maya.lin@stanford.edu',
        password: 'StrongPassword#2026',
      });

    const cookies = loginRes.headers['set-cookie'];
    const csrfToken = loginRes.body.data.csrfToken as string;

    const adminOverviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Cookie', cookies);
    assert.equal(adminOverviewRes.status, 403);

    const promoteSelfRes = await request(app)
      .patch(`/api/admin/users/${registeredStudentId}/role`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ role: 'ADMIN' });
    assert.equal(promoteSelfRes.status, 403);
  });

  it('10. Unauthenticated access to protected routes returns 401 UNAUTHORIZED', async () => {
    const meRes = await request(app).get('/api/auth/me');
    assert.equal(meRes.status, 401);

    const studentRes = await request(app).get('/api/student/overview');
    assert.equal(studentRes.status, 401);

    const adminRes = await request(app).get('/api/admin/overview');
    assert.equal(adminRes.status, 401);
  });

  it('11. Authorized admin can access admin overview and update user roles', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'admin@stanford.edu',
        password: 'AdminPass#2026',
        portal: 'admin',
      });

    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.data.user.role, 'ADMIN');

    const cookies = adminLogin.headers['set-cookie'];
    const csrfToken = adminLogin.body.data.csrfToken as string;

    const overviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Cookie', cookies);
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.body.data.totalAdmins, 1);
    assert.equal(overviewRes.body.data.totalStudents, 1);

    // Admin promotes student, then restores back to STUDENT
    const promoteRes = await request(app)
      .patch(`/api/admin/users/${registeredStudentId}/role`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ role: 'ADMIN' });
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.data.user.role, 'ADMIN');

    const demoteRes = await request(app)
      .patch(`/api/admin/users/${registeredStudentId}/role`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ role: 'STUDENT' });
    assert.equal(demoteRes.status, 200);
    assert.equal(demoteRes.body.data.user.role, 'STUDENT');

    // Admin cannot accidentally demote themselves
    const selfDemote = await request(app)
      .patch(`/api/admin/users/${seededAdminId}/role`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ role: 'STUDENT' });
    assert.equal(selfDemote.status, 403);
  });
});
