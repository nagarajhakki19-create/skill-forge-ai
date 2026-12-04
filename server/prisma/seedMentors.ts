import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/security.js';
import { seedSkills } from './seed.js';

const prisma = new PrismaClient();

interface MentorSeedSpec {
  name: string;
  email: string;
  college: string;
  department: string;
  academicYear: string;
  bio: string;
  interests: string[];
  mentoringTopics: string[];
  preferredCategories: string[];
  skills: Array<{ name: string; proficiencyLevel: 'INTERMEDIATE' | 'ADVANCED' }>;
  learningGoals: string[];
  projects: Array<{
    title: string;
    description: string;
    technologies: string[];
    repositoryUrl: string;
  }>;
}

const DEMO_MENTORS: MentorSeedSpec[] = [
  {
    name: 'Ananya Sharma',
    email: 'ananya.sharma.mentor@skillforge.edu',
    college: 'IIIT Bangalore',
    department: 'Computer Science & AI',
    academicYear: 'Final Year',
    bio: 'Applied ML researcher mentoring students on PyTorch training pipelines, RAG evaluation, and end-to-end LLM agent architectures.',
    interests: ['LLM Agents', 'PyTorch', 'Model Evaluation'],
    mentoringTopics: ['LLM Agents', 'PyTorch', 'Applied ML Research'],
    preferredCategories: ['AI & Data', 'Backend'],
    skills: [
      { name: 'Python', proficiencyLevel: 'ADVANCED' },
      { name: 'PyTorch', proficiencyLevel: 'ADVANCED' },
      { name: 'LLM Agents', proficiencyLevel: 'ADVANCED' },
      { name: 'FastAPI', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['Rust', 'Design Systems'],
    projects: [
      {
        title: 'Multi-Agent Code Reviewer',
        description: 'Automated PR review pipeline using structured tool calling and retrieval benchmarks.',
        technologies: ['Python', 'PyTorch', 'FastAPI'],
        repositoryUrl: 'https://github.com/skillforge-mentors/multi-agent-reviewer',
      },
      {
        title: 'Campus Study Copilot',
        description: 'Course-indexed semantic search assistant with citation verification.',
        technologies: ['Python', 'LLM Agents', 'SQL'],
        repositoryUrl: 'https://github.com/skillforge-mentors/study-copilot',
      },
    ],
  },
  {
    name: 'Rohan Kulkarni',
    email: 'rohan.kulkarni.mentor@skillforge.edu',
    college: 'RV College of Engineering',
    department: 'Information Science',
    academicYear: 'Senior (4th Year)',
    bio: 'Full-stack TypeScript & React engineer helping peers architect accessible component libraries, clean state management, and production APIs.',
    interests: ['React Architecture', 'Design Systems', 'Full-Stack Web'],
    mentoringTopics: ['React Architecture', 'TypeScript Patterns', 'Frontend Performance'],
    preferredCategories: ['Frontend', 'Web & Systems'],
    skills: [
      { name: 'TypeScript', proficiencyLevel: 'ADVANCED' },
      { name: 'React', proficiencyLevel: 'ADVANCED' },
      { name: 'Tailwind CSS', proficiencyLevel: 'ADVANCED' },
      { name: 'Node.js', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['LLM Agents', 'FastAPI'],
    projects: [
      {
        title: 'Accessible UI Token Kit',
        description: 'WCAG-compliant React component primitives with strict TypeScript contracts.',
        technologies: ['TypeScript', 'React', 'Tailwind CSS'],
        repositoryUrl: 'https://github.com/skillforge-mentors/ui-token-kit',
      },
      {
        title: 'Real-Time Team Retrospective Board',
        description: 'Low-latency collaborative workspace with optimistic updates and offline sync.',
        technologies: ['React', 'Node.js', 'TypeScript'],
        repositoryUrl: 'https://github.com/skillforge-mentors/retro-board',
      },
    ],
  },
  {
    name: 'Meera Nair',
    email: 'meera.nair.mentor@skillforge.edu',
    college: 'NIT Surathkal',
    department: 'Computer Engineering',
    academicYear: 'M.Tech Year 2',
    bio: 'Backend and distributed systems mentor focused on Node.js services, relational database indexing, API security, and Rust tooling.',
    interests: ['Distributed Systems', 'Database Optimization', 'Rust'],
    mentoringTopics: ['Backend APIs', 'SQL Schema Design', 'Systems Programming'],
    preferredCategories: ['Backend', 'Web & Systems'],
    skills: [
      { name: 'Node.js', proficiencyLevel: 'ADVANCED' },
      { name: 'SQL', proficiencyLevel: 'ADVANCED' },
      { name: 'TypeScript', proficiencyLevel: 'ADVANCED' },
      { name: 'Rust', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['PyTorch', 'Product Strategy'],
    projects: [
      {
        title: 'High-Throughput Rate Limiter',
        description: 'Sliding-window API gateway middleware with structured audit telemetry.',
        technologies: ['Node.js', 'TypeScript', 'SQL'],
        repositoryUrl: 'https://github.com/skillforge-mentors/rate-limiter',
      },
    ],
  },
  {
    name: 'Vikram Deshmukh',
    email: 'vikram.deshmukh.mentor@skillforge.edu',
    college: 'BMS College of Engineering',
    department: 'Human-Centered Design & CS',
    academicYear: 'Final Year',
    bio: 'Product designer and design-engineer guiding teams through Figma prototyping, reusable design systems, and user-validated product roadmaps.',
    interests: ['Design Systems', 'Product Discovery', 'Prototyping'],
    mentoringTopics: ['Figma Prototyping', 'Design Systems', 'Product Strategy'],
    preferredCategories: ['Design', 'Product'],
    skills: [
      { name: 'Figma', proficiencyLevel: 'ADVANCED' },
      { name: 'Design Systems', proficiencyLevel: 'ADVANCED' },
      { name: 'Product Strategy', proficiencyLevel: 'ADVANCED' },
      { name: 'Tailwind CSS', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['React', 'TypeScript'],
    projects: [
      {
        title: 'Campus Accessibility Design Kit',
        description: 'Multi-brand Figma token pipeline synced directly to Tailwind utilities.',
        technologies: ['Figma', 'Design Systems', 'Tailwind CSS'],
        repositoryUrl: 'https://github.com/skillforge-mentors/campus-design-kit',
      },
      {
        title: 'Student Venture Pitch Playbook',
        description: 'Structured product discovery templates and validation scorecards for hackathons.',
        technologies: ['Product Strategy', 'Figma'],
        repositoryUrl: 'https://github.com/skillforge-mentors/pitch-playbook',
      },
    ],
  },
  {
    name: 'Kavya Iyer',
    email: 'kavya.iyer.mentor@skillforge.edu',
    college: 'PES University',
    department: 'Data Science & Engineering',
    academicYear: '4th Year',
    bio: 'Data engineering mentor coaching students on clean FastAPI microservices, SQL analytics pipelines, and portfolio project storytelling.',
    interests: ['Data Pipelines', 'FastAPI', 'SQL Analytics'],
    mentoringTopics: ['FastAPI Microservices', 'SQL Analytics', 'Portfolio Reviews'],
    preferredCategories: ['AI & Data', 'Backend'],
    skills: [
      { name: 'FastAPI', proficiencyLevel: 'ADVANCED' },
      { name: 'SQL', proficiencyLevel: 'ADVANCED' },
      { name: 'Python', proficiencyLevel: 'ADVANCED' },
      { name: 'Product Strategy', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['LLM Agents', 'Design Systems'],
    projects: [
      {
        title: 'Placement Readiness Telemetry',
        description: 'FastAPI and SQL analytics dashboard tracking skill milestones across cohorts.',
        technologies: ['FastAPI', 'Python', 'SQL'],
        repositoryUrl: 'https://github.com/skillforge-mentors/readiness-telemetry',
      },
    ],
  },
];

export async function seedMentors(client: PrismaClient = prisma) {
  await seedSkills(client);

  const skillRows = await client.skill.findMany({ select: { id: true, name: true } });
  const skillIdByName = new Map(skillRows.map((s) => [s.name, s.id]));
  const defaultPasswordHash = await hashPassword('MentorForge#2026');

  let createdCount = 0;

  for (const spec of DEMO_MENTORS) {
    const existing = await client.user.findUnique({
      where: { email: spec.email },
      select: { id: true },
    });

    if (existing) {
      await client.matchPreference.upsert({
        where: { userId: existing.id },
        update: {
          openToMentoring: true,
          isDiscoverable: true,
          mentoringTopics: JSON.stringify(spec.mentoringTopics),
          preferredCategories: JSON.stringify(spec.preferredCategories),
        },
        create: {
          userId: existing.id,
          openToMentoring: true,
          isDiscoverable: true,
          mentoringTopics: JSON.stringify(spec.mentoringTopics),
          preferredCategories: JSON.stringify(spec.preferredCategories),
        },
      });
      for (const goalName of spec.learningGoals) {
        const skillId = skillIdByName.get(goalName);
        if (!skillId) continue;
        await client.learningGoal.upsert({
          where: { userId_skillId: { userId: existing.id, skillId } },
          update: {},
          create: { userId: existing.id, skillId, targetLevel: 'INTERMEDIATE' },
        });
      }
      continue;
    }

    const goalCreates = spec.learningGoals
      .map((goalName) => {
        const skillId = skillIdByName.get(goalName);
        if (!skillId) return null;
        return { skillId, targetLevel: 'INTERMEDIATE' };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const skillCreates = spec.skills
      .map((s) => {
        const skillId = skillIdByName.get(s.name);
        if (!skillId) return null;
        return {
          skillId,
          proficiencyLevel: s.proficiencyLevel,
          skillType: 'KNOWN',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    await client.user.create({
      data: {
        name: spec.name,
        email: spec.email,
        passwordHash: defaultPasswordHash,
        role: 'STUDENT',
        registrationStatus: 'COMPLETED',
        academicYear: spec.academicYear,
        profile: {
          create: {
            college: spec.college,
            department: spec.department,
            bio: spec.bio,
            interests: JSON.stringify(spec.interests),
            profileVisibility: 'PUBLIC',
          },
        },
        matchPreference: {
          create: {
            isDiscoverable: true,
            openToMentoring: true,
            mentoringTopics: JSON.stringify(spec.mentoringTopics),
            preferredCategories: JSON.stringify(spec.preferredCategories),
          },
        },
        userSkills: {
          create: skillCreates,
        },
        learningGoals: {
          create: goalCreates,
        },
        portfolioProjects: {
          create: spec.projects.map((proj) => ({
            title: proj.title,
            description: proj.description,
            technologies: JSON.stringify(proj.technologies),
            repositoryUrl: proj.repositoryUrl,
          })),
        },
      },
    });
    createdCount += 1;
  }

  return { totalSpecs: DEMO_MENTORS.length, createdCount };
}

async function ensureAcceptedConnection(
  client: PrismaClient,
  userA: string,
  userB: string
): Promise<string> {
  const existing = await client.connection.findFirst({
    where: {
      OR: [
        { requesterId: userA, receiverId: userB },
        { requesterId: userB, receiverId: userA },
      ],
    },
    select: { id: true, status: true },
  });

  if (existing) {
    if (existing.status !== 'ACCEPTED') {
      await client.connection.update({
        where: { id: existing.id },
        data: { status: 'ACCEPTED', respondedAt: new Date() },
      });
    }
    return existing.id;
  }

  const created = await client.connection.create({
    data: {
      requesterId: userA,
      receiverId: userB,
      status: 'ACCEPTED',
      message: 'Connected on SkillForge AI',
      respondedAt: new Date(),
    },
    select: { id: true },
  });
  return created.id;
}

async function ensureConversationWithWelcome(
  client: PrismaClient,
  senderId: string,
  recipientId: string,
  connectionId: string,
  welcomeText: string
): Promise<boolean> {
  const existing = await client.conversation.findFirst({
    where: {
      AND: [
        { participants: { some: { userId: senderId } } },
        { participants: { some: { userId: recipientId } } },
      ],
    },
    select: { id: true },
  });

  if (existing) return false;

  const now = new Date();
  await client.conversation.create({
    data: {
      relationshipType: 'CONNECTION',
      connectionId,
      lastMessageAt: now,
      participants: {
        create: [{ userId: senderId }, { userId: recipientId }],
      },
      messages: {
        create: {
          senderId,
          body: welcomeText,
          moderationStatus: 'SAFE',
          delivered: true,
        },
      },
    },
  });
  return true;
}

export async function seedMessagingPeers(client: PrismaClient = prisma) {
  const mentorEmails = new Set(DEMO_MENTORS.map((m) => m.email));
  const allStudents = await client.user.findMany({
    where: { role: 'STUDENT', registrationStatus: 'COMPLETED' },
    select: { id: true, name: true, email: true },
  });

  const mentors = allStudents.filter((u) => mentorEmails.has(u.email));
  const peers = allStudents.filter((u) => !mentorEmails.has(u.email));

  let connectionsEnsured = 0;
  let conversationsCreated = 0;

  // Connect existing student accounts with each other + open a conversation
  for (let i = 0; i < peers.length; i += 1) {
    for (let j = i + 1; j < peers.length; j += 1) {
      const connId = await ensureAcceptedConnection(client, peers[i].id, peers[j].id);
      connectionsEnsured += 1;
      const created = await ensureConversationWithWelcome(
        client,
        peers[j].id,
        peers[i].id,
        connId,
        `Hi ${peers[i].name}! Excited to collaborate and exchange skills on SkillForge AI.`
      );
      if (created) conversationsCreated += 1;
    }

    // Connect each student with all 5 seeded mentors; start threads with the first 2 so the rest appear under Start New Chat
    for (let mIdx = 0; mIdx < mentors.length; mIdx += 1) {
      const mentor = mentors[mIdx];
      const connId = await ensureAcceptedConnection(client, peers[i].id, mentor.id);
      connectionsEnsured += 1;
      if (mIdx < 2) {
        const created = await ensureConversationWithWelcome(
          client,
          mentor.id,
          peers[i].id,
          connId,
          `Hello ${peers[i].name}! Feel free to message me here if you want guidance or project feedback.`
        );
        if (created) conversationsCreated += 1;
      }
    }
  }

  return { connectionsEnsured, conversationsCreated };
}

const isMain = process.argv[1]?.endsWith('seedMentors.ts');
if (isMain) {
  seedMentors()
    .then(async (summary) => {
      const msgSummary = await seedMessagingPeers();
      console.log(
        `Seeded ${summary.createdCount} new mentors (${summary.totalSpecs} mentor profiles ensured), ${msgSummary.connectionsEnsured} connections, ${msgSummary.conversationsCreated} new conversations.`
      );
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Mentor seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
