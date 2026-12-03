import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Configure isolated test SQLite DB before importing app/prisma
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-profile.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');
const { hashPassword } = await import('../src/lib/security.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-profile.db');

function getSetCookies(res: { headers: Record<string, string | string[] | undefined> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Step 12 — Student Profiles and Skill Management', () => {
  const app = createApp();

  let studentACookies: string[] = [];
  let studentACsrf = '';
  let studentAId = '';

  let studentBCookies: string[] = [];
  let studentBCsrf = '';
  let studentBId = '';

  let adminCookies: string[] = [];
  let adminCsrf = '';

  let sampleSkillId = '';
  let secondSkillId = '';
  let addedUserSkillId = '';
  let addedGoalId = '';
  let addedProjectId = '';
  let addedAchievementId = '';

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-profile.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    const skills = await prisma.skill.findMany({ take: 2, orderBy: { name: 'asc' } });
    sampleSkillId = skills[0].id;
    secondSkillId = skills[1].id;

    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin-step12@stanford.edu',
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

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'admin-step12@stanford.edu',
        password: 'AdminPass#2026',
        portal: 'admin',
      });
    adminCookies = getSetCookies(adminLogin);
    adminCsrf = adminLogin.body.data.csrfToken;

    const regB = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Aarav Mehta',
        email: 'aarav.mehta@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Product Design',
      });
    studentBCookies = getSetCookies(regB);
    studentBCsrf = regB.body.data.csrfToken;
    studentBId = regB.body.data.user.id;
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch {
        // Ignore Windows handle lock on exit
      }
    }
  });

  it('1. Registers Student A with a profile and retrieves GET /api/profile/me', async () => {
    const regA = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Maya Lin',
        email: 'maya.step12@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Computer Science',
      });
    assert.equal(regA.status, 201);
    studentACookies = getSetCookies(regA);
    studentACsrf = regA.body.data.csrfToken;
    studentAId = regA.body.data.user.id;

    const meRes = await request(app).get('/api/profile/me').set('Cookie', studentACookies);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.id, studentAId);
    assert.equal(meRes.body.data.profile.college, 'Stanford University');
    assert.equal(meRes.body.data.profile.profileVisibility, 'PUBLIC');
  });

  it('2. Updates student profile via PUT /api/profile/me', async () => {
    const res = await request(app)
      .put('/api/profile/me')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        name: 'Maya Lin',
        college: 'Stanford University',
        department: 'AI & Systems',
        bio: 'Building collaborative campus AI tools.',
        interests: ['AI Systems', 'Design Engineering'],
        profileVisibility: 'PUBLIC',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.profile.department, 'AI & Systems');
    assert.equal(res.body.data.profile.bio, 'Building collaborative campus AI tools.');
    assert.deepEqual(res.body.data.profile.interests, ['AI Systems', 'Design Engineering']);
  });

  it('3. Adds a known skill and prevents duplicate assignments', async () => {
    const addRes = await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        skillId: sampleSkillId,
        proficiencyLevel: 'INTERMEDIATE',
        skillType: 'KNOWN',
      });

    assert.equal(addRes.status, 201);
    assert.equal(addRes.body.data.skill.proficiencyLevel, 'INTERMEDIATE');
    assert.equal(addRes.body.data.skill.skillType, 'KNOWN');
    addedUserSkillId = addRes.body.data.skill.id;

    const dupRes = await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        skillId: sampleSkillId,
        proficiencyLevel: 'ADVANCED',
        skillType: 'KNOWN',
      });
    assert.equal(dupRes.status, 409);
  });

  it('4. Adds, lists, and deletes a learning goal', async () => {
    const addGoal = await request(app)
      .post('/api/profile/me/learning-goals')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        skillId: secondSkillId,
        targetLevel: 'ADVANCED',
        description: 'Build production UI kit by spring.',
      });

    assert.equal(addGoal.status, 201);
    assert.equal(addGoal.body.data.learningGoal.targetLevel, 'ADVANCED');
    addedGoalId = addGoal.body.data.learningGoal.id;

    const listGoals = await request(app)
      .get('/api/profile/me/learning-goals')
      .set('Cookie', studentACookies);
    assert.equal(listGoals.status, 200);
    assert.equal(listGoals.body.data.learningGoals.length, 1);

    const delGoal = await request(app)
      .delete(`/api/profile/me/learning-goals/${addedGoalId}`)
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf);
    assert.equal(delGoal.status, 200);
  });

  it('5. Changes skill proficiency level via PATCH /api/profile/me/skills/:id', async () => {
    const patchRes = await request(app)
      .patch(`/api/profile/me/skills/${addedUserSkillId}`)
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({ proficiencyLevel: 'ADVANCED' });

    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.skill.proficiencyLevel, 'ADVANCED');
  });

  it('6. Creates, validates URLs, edits, and retrieves portfolio projects', async () => {
    const badUrlRes = await request(app)
      .post('/api/profile/me/projects')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        title: 'Invalid URL Project',
        description: 'Testing URL protocol enforcement.',
        technologies: ['TypeScript'],
        projectUrl: 'javascript:alert(1)',
      });
    assert.equal(badUrlRes.status, 400);

    const createRes = await request(app)
      .post('/api/profile/me/projects')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        title: 'CampusGrid Telemetry',
        description: 'Real-time campus shuttle ETA predictor.',
        technologies: ['React', 'TypeScript', 'SQLite'],
        projectUrl: 'https://campusgrid.example.edu',
        repositoryUrl: 'https://github.com/maya/campusgrid',
      });
    assert.equal(createRes.status, 201);
    addedProjectId = createRes.body.data.project.id;

    const updateRes = await request(app)
      .put(`/api/profile/me/projects/${addedProjectId}`)
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({ title: 'CampusGrid Telemetry v2' });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.project.title, 'CampusGrid Telemetry v2');
  });

  it('7. Creates and edits an achievement without auto-labeling certificates INSTITUTION_VERIFIED', async () => {
    const createAch = await request(app)
      .post('/api/profile/me/achievements')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        title: 'AWS Cloud Practitioner Certificate',
        description: 'Uploaded certificate link for cloud fundamentals.',
        achievementType: 'CERTIFICATION',
        evidenceUrl: 'https://credentials.example.com/aws-123',
      });

    assert.equal(createAch.status, 201);
    assert.equal(createAch.body.data.achievement.verificationStatus, 'SELF_REPORTED');
    assert.notEqual(createAch.body.data.achievement.verificationStatus, 'INSTITUTION_VERIFIED');
    addedAchievementId = createAch.body.data.achievement.id;

    const updateAch = await request(app)
      .put(`/api/profile/me/achievements/${addedAchievementId}`)
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({ title: 'AWS Certified Cloud Practitioner' });
    assert.equal(updateAch.status, 200);
    assert.equal(updateAch.body.data.achievement.verificationStatus, 'SELF_REPORTED');
  });

  it('8. Removes a skill from student profile', async () => {
    const delRes = await request(app)
      .delete(`/api/profile/me/skills/${addedUserSkillId}`)
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf);
    assert.equal(delRes.status, 200);

    const listRes = await request(app)
      .get('/api/profile/me/skills')
      .set('Cookie', studentACookies);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.skills.length, 0);
  });

  it('9. Blocks Student B from editing Student A profile, project, or achievement (403 FORBIDDEN)', async () => {
    const editProfileRes = await request(app)
      .put(`/api/users/${studentAId}/profile`)
      .set('Cookie', studentBCookies)
      .set('X-CSRF-Token', studentBCsrf)
      .send({
        college: 'Hacked University',
        department: 'Hacked Dept',
      });
    assert.equal(editProfileRes.status, 403);

    const editProjectRes = await request(app)
      .put(`/api/profile/me/projects/${addedProjectId}`)
      .set('Cookie', studentBCookies)
      .set('X-CSRF-Token', studentBCsrf)
      .send({ title: 'Hijacked Project' });
    assert.equal(editProjectRes.status, 403);

    const deleteAchRes = await request(app)
      .delete(`/api/profile/me/achievements/${addedAchievementId}`)
      .set('Cookie', studentBCookies)
      .set('X-CSRF-Token', studentBCsrf);
    assert.equal(deleteAchRes.status, 403);
  });

  it('10. Respects PUBLIC and PRIVATE profile visibility and never exposes private account data', async () => {
    // Public profile is viewable by Student B without exposing email
    const publicView = await request(app)
      .get(`/api/users/${studentAId}/profile`)
      .set('Cookie', studentBCookies);
    assert.equal(publicView.status, 200);
    assert.equal(publicView.body.data.user.name, 'Maya Lin');
    assert.equal(publicView.body.data.user.email, undefined);
    assert.equal(publicView.body.data.user.passwordHash, undefined);

    // Student A switches profile visibility to PRIVATE
    const setPrivate = await request(app)
      .put('/api/profile/me')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({
        college: 'Stanford University',
        department: 'AI & Systems',
        profileVisibility: 'PRIVATE',
      });
    assert.equal(setPrivate.status, 200);

    // Student B and anonymous viewers are blocked (403)
    const blockedStudentView = await request(app)
      .get(`/api/users/${studentAId}/profile`)
      .set('Cookie', studentBCookies);
    assert.equal(blockedStudentView.status, 403);

    const blockedAnonView = await request(app).get(`/api/users/${studentAId}/profile`);
    assert.equal(blockedAnonView.status, 403);

    // Owner and Admin can still view
    const ownerView = await request(app)
      .get(`/api/users/${studentAId}/profile`)
      .set('Cookie', studentACookies);
    assert.equal(ownerView.status, 200);

    const adminView = await request(app)
      .get(`/api/users/${studentAId}/profile`)
      .set('Cookie', adminCookies);
    assert.equal(adminView.status, 200);
    assert.ok(studentBId);
  });

  it('11. Only authorized admins can create global skill catalogue entries', async () => {
    const studentAttempt = await request(app)
      .post('/api/skills')
      .set('Cookie', studentACookies)
      .set('X-CSRF-Token', studentACsrf)
      .send({ name: 'GraphQL', category: 'Backend' });
    assert.equal(studentAttempt.status, 403);

    const adminCreate = await request(app)
      .post('/api/skills')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'GraphQL',
        category: 'Backend',
        description: 'Typed API query language',
      });
    assert.equal(adminCreate.status, 201);
    assert.equal(adminCreate.body.data.skill.name, 'GraphQL');
  });
});
