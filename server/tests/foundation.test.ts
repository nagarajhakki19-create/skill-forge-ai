import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Configure isolated test SQLite DB before importing app/prisma
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-foundation.db';

const { default: request } = await import('supertest');
const { seedSkills, INITIAL_SKILLS } = await import('../prisma/seed.js');
const { createApp } = await import('../src/app.js');
const {
  prisma,
  connectDatabase,
  checkDatabaseHealth,
  disconnectDatabase,
} = await import('../src/lib/prisma.js');

const testDbPath = path.resolve(process.cwd(), 'prisma', 'test-foundation.db');

describe('Step 10B — Database and Backend Foundation', () => {
  const app = createApp();

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    execSync('npx prisma db push --skip-generate', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: 'file:./test-foundation.db' },
      stdio: 'pipe',
    });
    await connectDatabase(prisma);
    await seedSkills(prisma);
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

  it('1. Backend starts and listens on an HTTP port cleanly', async () => {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address === 'object' && address.port > 0);
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  it('2. GET /api/health returns expected success JSON', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      success: true,
      message: 'SkillForge AI backend is running',
    });
  });

  it('3. Prisma connects to SQLite and checkDatabaseHealth returns true', async () => {
    const healthy = await checkDatabaseHealth(prisma);
    assert.equal(healthy, true);
  });

  it('4. Required tables User, Profile, Session, Skill, and UserSkill exist in SQLite with no fake student accounts', async () => {
    const tables = await prisma.$queryRaw<Array<{ name: string }>>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%';
    `;
    const tableNames = tables.map((t) => t.name).sort();
    for (const required of ['Profile', 'Session', 'Skill', 'User', 'UserSkill']) {
      assert.ok(tableNames.includes(required), `Missing table ${required}`);
    }

    const userCount = await prisma.user.count();
    assert.equal(userCount, 0);
  });

  it('5. GET /api/skills returns valid JSON and supports filtering', async () => {
    const res = await request(app).get('/api/skills');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.total, INITIAL_SKILLS.length);
    assert.ok(Array.isArray(res.body.data.skills));

    const filtered = await request(app).get('/api/skills?category=Design');
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.success, true);
    assert.ok(filtered.body.data.skills.length >= 2);
    for (const s of filtered.body.data.skills) {
      assert.equal(s.category, 'Design');
    }
  });

  it('6. GET /api/skills/categories returns distinct skill categories', async () => {
    const res = await request(app).get('/api/skills/categories');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.categories.length > 0);
    assert.ok(res.body.data.categories.some((c: { name: string }) => c.name === 'AI & Data'));
  });

  it('7. Zod request validation rejects unknown/invalid query parameters and 404 returns consistent JSON', async () => {
    const invalidRes = await request(app).get('/api/skills?unknownParam=bad');
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.success, false);
    assert.equal(invalidRes.body.error.code, 'VALIDATION_ERROR');

    const notFoundRes = await request(app).get('/api/does-not-exist');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.success, false);
    assert.equal(notFoundRes.body.error.code, 'NOT_FOUND');
  });

  it('8. Unique constraint prevents duplicate skills for the same user', async () => {
    const tempUser = await prisma.user.create({
      data: {
        name: 'Constraint Check',
        email: 'constraint-check@example.edu',
        passwordHash: 'hashed-placeholder-not-plaintext',
        role: 'STUDENT',
      },
    });
    const skill = await prisma.skill.findFirstOrThrow();
    await prisma.userSkill.create({
      data: {
        userId: tempUser.id,
        skillId: skill.id,
        proficiencyLevel: 'INTERMEDIATE',
        skillType: 'KNOWN',
      },
    });

    await assert.rejects(async () => {
      await prisma.userSkill.create({
        data: {
          userId: tempUser.id,
          skillId: skill.id,
          proficiencyLevel: 'ADVANCED',
          skillType: 'KNOWN',
        },
      });
    });

    await prisma.user.delete({ where: { id: tempUser.id } });
  });
});
