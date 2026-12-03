import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const INITIAL_SKILLS = [
  { name: 'Python', category: 'AI & Data', description: 'General-purpose language for AI, scripting, and backend APIs' },
  { name: 'PyTorch', category: 'AI & Data', description: 'Deep learning framework for model training and inference' },
  { name: 'LLM Agents', category: 'AI & Data', description: 'Tool-using language model workflows and evaluation' },
  { name: 'SQL', category: 'AI & Data', description: 'Relational querying, schema design, and analytics' },
  { name: 'TypeScript', category: 'Web & Systems', description: 'Typed JavaScript for full-stack web applications' },
  { name: 'React', category: 'Frontend', description: 'Component-based UI architecture and state management' },
  { name: 'Tailwind CSS', category: 'Frontend', description: 'Utility-first styling and design token systems' },
  { name: 'Node.js', category: 'Backend', description: 'Event-driven JavaScript runtime for backend services' },
  { name: 'FastAPI', category: 'Backend', description: 'High-performance Python REST API framework' },
  { name: 'Rust', category: 'Web & Systems', description: 'Memory-safe systems and WebAssembly programming' },
  { name: 'Design Systems', category: 'Design', description: 'Reusable UI tokens, accessibility, and component libraries' },
  { name: 'Figma', category: 'Design', description: 'Collaborative interface design and prototyping' },
  { name: 'Product Strategy', category: 'Product', description: 'User discovery, prioritization, and roadmap execution' },
] as const;

export async function seedSkills(client: PrismaClient = prisma) {
  for (const skill of INITIAL_SKILLS) {
    await client.skill.upsert({
      where: { name: skill.name },
      update: { category: skill.category, description: skill.description },
      create: {
        name: skill.name,
        category: skill.category,
        description: skill.description,
      },
    });
  }
}

const isMain = process.argv[1]?.endsWith('seed.ts');
if (isMain) {
  seedSkills()
    .then(async () => {
      console.log(`Seeded ${INITIAL_SKILLS.length} canonical skills (no fake user accounts created).`);
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Skill seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
