import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Configure isolated test SQLite DB before importing app/prisma
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-matches.db';

const { default: request } = await import('supertest');
const { seedSkills } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase, prisma } = await import('../src/lib/prisma.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-matches.db');

function getSetCookies(res: { headers: Record<string, string | string[] | undefined> }): string[] {
  const raw = res.headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

describe('Step 13 — AI-Assisted Skill Matching', () => {
  const app = createApp();

  let mayaCookies: string[] = [];
  let mayaCsrf = '';
  let mayaId = '';

  let aaravCookies: string[] = [];
  let aaravCsrf = '';
  let aaravId = '';

  let mentorId = '';
  let mentorCookies: string[] = [];
  let mentorCsrf = '';

  let collabId = '';
  let unrelatedId = '';
  let privateId = '';
  let emptyCookies: string[] = [];

  let skillIds: Record<string, string> = {};

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-matches.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);

    const allSkills = await prisma.skill.findMany();
    skillIds = Object.fromEntries(allSkills.map((s) => [s.name, s.id]));

    // Student A: Maya (knows Python, TypeScript; wants React, Design Systems; has Frontend/AI project)
    const regMaya = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Maya Lin',
        email: 'maya.match@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Computer Science',
        interests: ['AI UX', 'Design Systems'],
      });
    mayaCookies = getSetCookies(regMaya);
    mayaCsrf = regMaya.body.data.csrfToken;
    mayaId = regMaya.body.data.user.id;

    await request(app)
      .put('/api/profile/me')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({
        college: 'Stanford University',
        department: 'Computer Science',
        interests: ['AI UX', 'Design Systems'],
      });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({ skillId: skillIds['Python'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({ skillId: skillIds['React'], proficiencyLevel: 'BEGINNER', skillType: 'LEARNING' });

    await request(app)
      .post('/api/profile/me/learning-goals')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({
        skillId: skillIds['Design Systems'],
        targetLevel: 'ADVANCED',
        description: 'Learn component architecture',
      });

    await request(app)
      .post('/api/profile/me/projects')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({
        title: 'CampusGrid UI',
        description: 'Needs FastAPI and React engineering support.',
        technologies: ['React', 'FastAPI'],
      });

    // Student B: Aarav (knows React, Design Systems; wants Python -> Reciprocal with Maya!)
    const regAarav = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Aarav Mehta',
        email: 'aarav.match@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Product Design',
      });
    aaravCookies = getSetCookies(regAarav);
    aaravCsrf = regAarav.body.data.csrfToken;
    aaravId = regAarav.body.data.user.id;

    await request(app)
      .put('/api/profile/me')
      .set('Cookie', aaravCookies)
      .set('X-CSRF-Token', aaravCsrf)
      .send({
        college: 'Stanford University',
        department: 'Product Design',
        interests: ['Design Systems', 'Civic Tech'],
      });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', aaravCookies)
      .set('X-CSRF-Token', aaravCsrf)
      .send({ skillId: skillIds['React'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', aaravCookies)
      .set('X-CSRF-Token', aaravCsrf)
      .send({
        skillId: skillIds['Design Systems'],
        proficiencyLevel: 'ADVANCED',
        skillType: 'KNOWN',
      });

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', aaravCookies)
      .set('X-CSRF-Token', aaravCsrf)
      .send({ skillId: skillIds['Python'], proficiencyLevel: 'BEGINNER', skillType: 'LEARNING' });

    // Student C: Mentor Elena (openToMentoring, knows Design Systems + PyTorch)
    const regMentor = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Elena Mentor',
        email: 'elena.mentor@mit.edu',
        password: 'StrongPassword#2026',
        college: 'MIT',
        department: 'HCI & AI',
      });
    mentorCookies = getSetCookies(regMentor);
    mentorCsrf = regMentor.body.data.csrfToken;
    mentorId = regMentor.body.data.user.id;

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({
        skillId: skillIds['Design Systems'],
        proficiencyLevel: 'ADVANCED',
        skillType: 'KNOWN',
      });

    await request(app)
      .put('/api/matches/preferences')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({
        openToMentoring: true,
        mentoringTopics: ['Design Systems', 'AI UX'],
      });

    // Student D: Collaborator Marcus (knows FastAPI, aligns with Maya's CampusGrid UI project tech)
    const regCollab = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Marcus Backend',
        email: 'marcus.collab@berkeley.edu',
        password: 'StrongPassword#2026',
        college: 'UC Berkeley',
        department: 'Data Science',
      });
    const collabCookies = getSetCookies(regCollab);
    const collabCsrf = regCollab.body.data.csrfToken;
    collabId = regCollab.body.data.user.id;

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', collabCookies)
      .set('X-CSRF-Token', collabCsrf)
      .send({ skillId: skillIds['FastAPI'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    // Student E: Unrelated student (only knows Python like Maya, zero learning/goal/interest/project overlap)
    const regUnrelated = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Unrelated SameSkill',
        email: 'unrelated@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Mechanical Eng',
      });
    const unrelCookies = getSetCookies(regUnrelated);
    const unrelCsrf = regUnrelated.body.data.csrfToken;
    unrelatedId = regUnrelated.body.data.user.id;

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', unrelCookies)
      .set('X-CSRF-Token', unrelCsrf)
      .send({ skillId: skillIds['Python'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    // Student F: Private profile student (knows React, but profileVisibility = PRIVATE)
    const regPrivate = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Private Student',
        email: 'private@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'CS',
      });
    const privCookies = getSetCookies(regPrivate);
    const privCsrf = regPrivate.body.data.csrfToken;
    privateId = regPrivate.body.data.user.id;

    await request(app)
      .post('/api/profile/me/skills')
      .set('Cookie', privCookies)
      .set('X-CSRF-Token', privCsrf)
      .send({ skillId: skillIds['React'], proficiencyLevel: 'ADVANCED', skillType: 'KNOWN' });

    await request(app)
      .put('/api/profile/me')
      .set('Cookie', privCookies)
      .set('X-CSRF-Token', privCsrf)
      .send({
        college: 'Stanford University',
        department: 'CS',
        profileVisibility: 'PRIVATE',
      });

    // Student G: Empty profile student
    const regEmpty = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Empty Profile',
        email: 'empty@stanford.edu',
        password: 'StrongPassword#2026',
        college: 'Stanford University',
        department: 'Undeclared',
      });
    emptyCookies = getSetCookies(regEmpty);
  });

  after(async () => {
    await disconnectDatabase(prisma);
    if (fs.existsSync(testDbPath)) {
      try {
        fs.unlinkSync(testDbPath);
      } catch {
        // Ignore Windows handle lock
      }
    }
  });

  it('1–3. Identifies teach-me, i-can-teach, and reciprocal skill exchanges with explanations', async () => {
    const mayaSkillsRes = await request(app)
      .get('/api/matches/skills')
      .set('Cookie', mayaCookies);

    assert.equal(mayaSkillsRes.status, 200);
    const aaravForMaya = mayaSkillsRes.body.data.matches.find(
      (m: { userId: string }) => m.userId === aaravId
    );
    assert.ok(aaravForMaya, 'Aarav should match Maya');
    assert.ok(aaravForMaya.canTeachMe.includes('React'));
    assert.ok(aaravForMaya.canTeachMe.includes('Design Systems'));
    assert.ok(aaravForMaya.iCanTeach.includes('Python'));
    assert.equal(aaravForMaya.isReciprocal, true);
    assert.ok(aaravForMaya.categories.includes('SKILL_EXCHANGE'));
    assert.ok(aaravForMaya.score > 50 && aaravForMaya.score <= 100);
    assert.ok(aaravForMaya.explanations.some((e: string) => e.includes('React')));

    // Reverse check from Aarav's perspective (Student B wants Python Student A can teach)
    const aaravSkillsRes = await request(app)
      .get('/api/matches/skills')
      .set('Cookie', aaravCookies);
    assert.equal(aaravSkillsRes.status, 200);
    const mayaForAarav = aaravSkillsRes.body.data.matches.find(
      (m: { userId: string }) => m.userId === mayaId
    );
    assert.ok(mayaForAarav);
    assert.ok(mayaForAarav.canTeachMe.includes('Python'));
    assert.equal(mayaForAarav.isReciprocal, true);
  });

  it('4. Complementary project skills produce relevant recommendations', async () => {
    const projRes = await request(app)
      .get('/api/matches/projects')
      .set('Cookie', mayaCookies);

    assert.equal(projRes.status, 200);
    const marcus = projRes.body.data.matches.find((m: { userId: string }) => m.userId === collabId);
    assert.ok(marcus, 'Marcus with FastAPI should match Maya project tech stack');
    assert.ok(marcus.complementarySkills.includes('FastAPI'));
  });

  it('5. Mentor recommendations use actual expertise and openToMentoring flag', async () => {
    const mentorRes = await request(app)
      .get('/api/matches/mentors')
      .set('Cookie', mayaCookies);

    assert.equal(mentorRes.status, 200);
    const elena = mentorRes.body.data.matches.find((m: { userId: string }) => m.userId === mentorId);
    assert.ok(elena, 'Mentor Elena should appear in mentor matches');
    assert.equal(elena.openToMentoring, true);
    assert.ok(elena.categories.includes('MENTOR'));
    // Aarav did not opt into mentoring so he should not appear in /api/matches/mentors
    const aaravInMentors = mentorRes.body.data.matches.find(
      (m: { userId: string }) => m.userId === aaravId
    );
    assert.equal(aaravInMentors, undefined);
  });

  it('6. Unrelated skills do not produce misleading scores', async () => {
    const detail = await request(app)
      .get(`/api/matches/${unrelatedId}`)
      .set('Cookie', mayaCookies);

    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.match.score, 0);
    assert.equal(detail.body.data.match.canTeachMe.length, 0);
    assert.equal(detail.body.data.match.iCanTeach.length, 0);

    const listRes = await request(app).get('/api/matches').set('Cookie', mayaCookies);
    const foundInList = listRes.body.data.matches.find(
      (m: { userId: string }) => m.userId === unrelatedId
    );
    assert.equal(foundInList, undefined);
  });

  it('7. Users are never recommended to themselves', async () => {
    const listRes = await request(app).get('/api/matches').set('Cookie', mayaCookies);
    assert.equal(
      listRes.body.data.matches.find((m: { userId: string }) => m.userId === mayaId),
      undefined
    );

    const selfDetail = await request(app).get(`/api/matches/${mayaId}`).set('Cookie', mayaCookies);
    assert.equal(selfDetail.status, 403);
  });

  it('8–9. Blocked, undiscoverable, and PRIVATE profile users are excluded and privacy respected', async () => {
    // Private profile is excluded from list and blocked on detail
    const listRes = await request(app).get('/api/matches').set('Cookie', mayaCookies);
    assert.equal(
      listRes.body.data.matches.find((m: { userId: string }) => m.userId === privateId),
      undefined
    );
    const privDetail = await request(app)
      .get(`/api/matches/${privateId}`)
      .set('Cookie', mayaCookies);
    assert.equal(privDetail.status, 403);

    // Never expose email in match results
    for (const m of listRes.body.data.matches) {
      assert.equal(m.email, undefined);
      assert.equal(m.passwordHash, undefined);
    }

    // Undiscoverable preference excludes mentor Elena
    await request(app)
      .put('/api/matches/preferences')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({ isDiscoverable: false });

    const afterUndisc = await request(app).get('/api/matches').set('Cookie', mayaCookies);
    assert.equal(
      afterUndisc.body.data.matches.find((m: { userId: string }) => m.userId === mentorId),
      undefined
    );

    // Restore discoverability for Elena, then test BLOCKED exclusion
    await request(app)
      .put('/api/matches/preferences')
      .set('Cookie', mentorCookies)
      .set('X-CSRF-Token', mentorCsrf)
      .send({ isDiscoverable: true });

    await request(app)
      .post('/api/matches/interactions')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({ targetUserId: collabId, status: 'BLOCKED', matchCategory: 'PROJECT_COLLABORATION' });

    const afterBlock = await request(app).get('/api/matches').set('Cookie', mayaCookies);
    assert.equal(
      afterBlock.body.data.matches.find((m: { userId: string }) => m.userId === collabId),
      undefined
    );
  });

  it('10. Preferences persist after refresh', async () => {
    const saveRes = await request(app)
      .put('/api/matches/preferences')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({
        preferredCategories: ['AI & Data', 'Design'],
        minMatchScore: 20,
        openToMentoring: true,
        mentoringTopics: ['Python'],
      });
    assert.equal(saveRes.status, 200);

    const getRes = await request(app)
      .get('/api/matches/preferences')
      .set('Cookie', mayaCookies);
    assert.equal(getRes.status, 200);
    assert.deepEqual(getRes.body.data.preferences.preferredCategories, ['AI & Data', 'Design']);
    assert.equal(getRes.body.data.preferences.minMatchScore, 20);
    assert.equal(getRes.body.data.preferences.openToMentoring, true);
  });

  it('11. Feedback persists with server-computed score and rejects client score tampering', async () => {
    const badAttempt = await request(app)
      .post('/api/matches/feedback')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({
        targetUserId: aaravId,
        matchCategory: 'SKILL_EXCHANGE',
        helpful: true,
        rating: 5,
        computedScore: 999,
      });
    assert.equal(badAttempt.status, 400);

    const fbRes = await request(app)
      .post('/api/matches/feedback')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({
        targetUserId: aaravId,
        matchCategory: 'SKILL_EXCHANGE',
        helpful: true,
        rating: 5,
        reason: 'Great reciprocal skill fit',
      });
    assert.equal(fbRes.status, 201);
    assert.equal(fbRes.body.data.feedback.helpful, true);
    assert.ok(fbRes.body.data.feedback.computedScore > 0);
    assert.ok(fbRes.body.data.feedback.computedScore <= 100);
  });

  it('12. Matches update dynamically after profile changes', async () => {
    // Initially Unrelated SameSkill had score 0 against Maya
    const beforeChange = await request(app)
      .get(`/api/matches/${unrelatedId}`)
      .set('Cookie', mayaCookies);
    assert.equal(beforeChange.body.data.match.score, 0);

    // Maya adds Rust as a learning goal, and Unrelated student adds Rust? Wait: test from Maya adding Python? No, Maya already knows Python.
    // Let's have Maya add a learning goal for Rust and add Rust to Unrelated via DB or API — let's use Prisma for Unrelated or register? Better: Unrelated already knows Python, so if Aarav didn't know Rust, let's test Maya updating her profile interest to 'Mechanical' or adding a skill Unrelated has?
    // Even cleaner: Maya removes minMatchScore filter and adds 'Rust' to Unrelated + Maya adds LearningGoal 'Rust' via API -> score jumps from 0!
    await prisma.userSkill.create({
      data: {
        userId: unrelatedId,
        skillId: skillIds['Rust'],
        proficiencyLevel: 'ADVANCED',
        skillType: 'KNOWN',
      },
    });
    await request(app)
      .post('/api/profile/me/learning-goals')
      .set('Cookie', mayaCookies)
      .set('X-CSRF-Token', mayaCsrf)
      .send({ skillId: skillIds['Rust'], targetLevel: 'INTERMEDIATE' });

    const afterChange = await request(app)
      .get(`/api/matches/${unrelatedId}`)
      .set('Cookie', mayaCookies);
    assert.equal(afterChange.status, 200);
    assert.ok(afterChange.body.data.match.score > 0);
    assert.ok(afterChange.body.data.match.canTeachMe.includes('Rust'));
  });

  it('13. Unauthorized requests are rejected with 401', async () => {
    const res1 = await request(app).get('/api/matches');
    assert.equal(res1.status, 401);

    const res2 = await request(app).get('/api/matches/skills');
    assert.equal(res2.status, 401);

    const res3 = await request(app).put('/api/matches/preferences').send({ minMatchScore: 10 });
    assert.equal(res3.status, 401);
  });

  it('14. Empty profiles return clean empty state metadata without errors', async () => {
    const emptyRes = await request(app).get('/api/matches').set('Cookie', emptyCookies);
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.body.data.matches.length, 0);
    assert.equal(emptyRes.body.data.meta.profileHasSignals, false);
  });
});
