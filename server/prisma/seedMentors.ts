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
  {
    name: 'Arjun Nair',
    email: 'arjun.nair.mentor@skillforge.edu',
    college: 'IIIT Bangalore',
    department: 'Artificial Intelligence',
    academicYear: 'Graduate Mentor',
    bio: 'NLP & safety researcher mentoring students on multilingual Transformers, mDeBERTa evaluation, and reproducible ML pipelines.',
    interests: ['Multilingual NLP', 'Safety Classifiers', 'PyTorch'],
    mentoringTopics: ['mDeBERTa Fine-Tuning', 'Dataset Curation', 'ML Evaluation'],
    preferredCategories: ['AI & Data', 'Backend'],
    skills: [
      { name: 'Python', proficiencyLevel: 'ADVANCED' },
      { name: 'PyTorch', proficiencyLevel: 'ADVANCED' },
      { name: 'LLM Agents', proficiencyLevel: 'ADVANCED' },
      { name: 'FastAPI', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['Rust', 'TypeScript'],
    projects: [
      {
        title: 'IndicGuard Moderation Eval',
        description: 'Benchmark suite for multilingual English, Hindi, and Kannada student safety models.',
        technologies: ['Python', 'PyTorch', 'FastAPI'],
        repositoryUrl: 'https://github.com/skillforge-mentors/indicguard-eval',
      },
    ],
  },
  {
    name: 'Priya Menon',
    email: 'priya.menon.mentor@skillforge.edu',
    college: 'BMS College of Engineering',
    department: 'Information Science',
    academicYear: 'Alumni Mentor',
    bio: 'Frontend platform engineer helping students master accessible React state machines, Tailwind design tokens, and testing discipline.',
    interests: ['Frontend Architecture', 'Accessibility', 'TypeScript'],
    mentoringTopics: ['React Performance', 'Tailwind CSS', 'Component Testing'],
    preferredCategories: ['Frontend', 'Design'],
    skills: [
      { name: 'React', proficiencyLevel: 'ADVANCED' },
      { name: 'TypeScript', proficiencyLevel: 'ADVANCED' },
      { name: 'Tailwind CSS', proficiencyLevel: 'ADVANCED' },
      { name: 'Design Systems', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['Node.js', 'Product Strategy'],
    projects: [
      {
        title: 'A11yKit Component Sandbox',
        description: 'WCAG-verified interactive form and dashboard kit built with React and TypeScript.',
        technologies: ['React', 'TypeScript', 'Tailwind CSS'],
        repositoryUrl: 'https://github.com/skillforge-mentors/a11ykit-sandbox',
      },
    ],
  },
  {
    name: 'Siddharth Rao',
    email: 'siddharth.rao.mentor@skillforge.edu',
    college: 'MS Ramaiah Institute of Technology',
    department: 'Computer Science',
    academicYear: 'Senior Mentor',
    bio: 'Backend & security engineer mentoring teams on Node.js APIs, schema modeling, rate limiting, and audit-safe persistence.',
    interests: ['API Security', 'Node.js', 'SQL Optimization'],
    mentoringTopics: ['Express & Prisma', 'RBAC & Audit Logs', 'System Reliability'],
    preferredCategories: ['Backend', 'Web & Systems'],
    skills: [
      { name: 'Node.js', proficiencyLevel: 'ADVANCED' },
      { name: 'TypeScript', proficiencyLevel: 'ADVANCED' },
      { name: 'SQL', proficiencyLevel: 'ADVANCED' },
      { name: 'Rust', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['PyTorch', 'LLM Agents'],
    projects: [
      {
        title: 'GuardRail Express Starter',
        description: 'Production-ready Express and Prisma template with Zod validation and audit logging.',
        technologies: ['Node.js', 'TypeScript', 'SQL'],
        repositoryUrl: 'https://github.com/skillforge-mentors/guardrail-starter',
      },
    ],
  },
];

const DEMO_PEER_MEMBERS: MentorSeedSpec[] = [
  {
    name: 'Neha Kulkarni',
    email: 'neha.kulkarni.peer@skillforge.edu',
    college: 'GM Institute of Technology',
    department: 'Computer Science',
    academicYear: '3rd Year',
    bio: 'Building full-stack React & Node.js campus apps and looking for teammates for smart-education hackathons.',
    interests: ['Hackathons', 'React', 'UI Engineering'],
    mentoringTopics: [],
    preferredCategories: ['Frontend', 'Backend'],
    skills: [
      { name: 'React', proficiencyLevel: 'INTERMEDIATE' },
      { name: 'TypeScript', proficiencyLevel: 'INTERMEDIATE' },
      { name: 'Tailwind CSS', proficiencyLevel: 'ADVANCED' },
    ],
    learningGoals: ['Node.js', 'SQL'],
    projects: [
      {
        title: 'Campus Event Radar',
        description: 'Responsive campus workshop discovery feed with bookmarking and calendar export.',
        technologies: ['React', 'Tailwind CSS', 'TypeScript'],
        repositoryUrl: 'https://github.com/skillforge-peers/campus-radar',
      },
    ],
  },
  {
    name: 'Aditya Joshi',
    email: 'aditya.joshi.peer@skillforge.edu',
    college: 'KLE Technological University',
    department: 'Electronics & Communication',
    academicYear: '3rd Year',
    bio: 'Exploring Python automation, FastAPI microservices, and embedded telemetry dashboards.',
    interests: ['Python', 'FastAPI', 'Telemetry'],
    mentoringTopics: [],
    preferredCategories: ['AI & Data', 'Backend'],
    skills: [
      { name: 'Python', proficiencyLevel: 'ADVANCED' },
      { name: 'FastAPI', proficiencyLevel: 'INTERMEDIATE' },
      { name: 'SQL', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['PyTorch', 'React'],
    projects: [
      {
        title: 'Lab Sensor Streamer',
        description: 'FastAPI endpoint collector logging real-time lab bench voltage readings.',
        technologies: ['Python', 'FastAPI', 'SQL'],
        repositoryUrl: 'https://github.com/skillforge-peers/lab-sensor-streamer',
      },
    ],
  },
  {
    name: 'Tanvi Hegde',
    email: 'tanvi.hegde.peer@skillforge.edu',
    college: 'RV College of Engineering',
    department: 'Information Science',
    academicYear: '2nd Year',
    bio: 'Product design & Figma enthusiast collaborating with backend engineers to ship student productivity tools.',
    interests: ['Figma', 'Design Systems', 'Product Discovery'],
    mentoringTopics: [],
    preferredCategories: ['Design', 'Product'],
    skills: [
      { name: 'Figma', proficiencyLevel: 'ADVANCED' },
      { name: 'Design Systems', proficiencyLevel: 'INTERMEDIATE' },
      { name: 'Product Strategy', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['React', 'Tailwind CSS'],
    projects: [
      {
        title: 'StudySprint UI Kit',
        description: 'Accessible Pomodoro and study-group mobile wireframes built in Figma.',
        technologies: ['Figma', 'Design Systems'],
        repositoryUrl: 'https://github.com/skillforge-peers/studysprint-uikit',
      },
    ],
  },
  {
    name: 'Karthik Shetty',
    email: 'karthik.shetty.peer@skillforge.edu',
    college: 'NITK Surathkal',
    department: 'Computer Science',
    academicYear: '4th Year',
    bio: 'Systems & ML builder interested in Rust tooling, LLM agent evaluation, and peer code reviews.',
    interests: ['Systems Programming', 'LLM Agents', 'Rust'],
    mentoringTopics: [],
    preferredCategories: ['Web & Systems', 'AI & Data'],
    skills: [
      { name: 'Rust', proficiencyLevel: 'INTERMEDIATE' },
      { name: 'Python', proficiencyLevel: 'ADVANCED' },
      { name: 'LLM Agents', proficiencyLevel: 'INTERMEDIATE' },
    ],
    learningGoals: ['TypeScript', 'Node.js'],
    projects: [
      {
        title: 'PromptBench CLI',
        description: 'Lightweight Python runner for grading rubric consistency across LLM evaluators.',
        technologies: ['Python', 'LLM Agents', 'SQL'],
        repositoryUrl: 'https://github.com/skillforge-peers/promptbench-cli',
      },
    ],
  },
];

async function upsertSeedMember(
  client: PrismaClient,
  spec: MentorSeedSpec,
  openToMentoring: boolean,
  skillIdByName: Map<string, string>,
  defaultPasswordHash: string
): Promise<boolean> {
  const existing = await client.user.findUnique({
    where: { email: spec.email },
    select: { id: true },
  });

  if (existing) {
    await client.matchPreference.upsert({
      where: { userId: existing.id },
      update: {
        openToMentoring,
        isDiscoverable: true,
        mentoringTopics: JSON.stringify(spec.mentoringTopics),
        preferredCategories: JSON.stringify(spec.preferredCategories),
      },
      create: {
        userId: existing.id,
        openToMentoring,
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
    return false;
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
          openToMentoring,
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
  return true;
}

export async function seedMentors(client: PrismaClient = prisma) {
  await seedSkills(client);

  const skillRows = await client.skill.findMany({ select: { id: true, name: true } });
  const skillIdByName = new Map(skillRows.map((s) => [s.name, s.id]));
  const defaultPasswordHash = await hashPassword('MentorForge#2026');

  let createdCount = 0;

  for (const spec of DEMO_MENTORS) {
    if (await upsertSeedMember(client, spec, true, skillIdByName, defaultPasswordHash)) {
      createdCount += 1;
    }
  }

  for (const spec of DEMO_PEER_MEMBERS) {
    if (await upsertSeedMember(client, spec, false, skillIdByName, defaultPasswordHash)) {
      createdCount += 1;
    }
  }

  return { totalSpecs: DEMO_MENTORS.length + DEMO_PEER_MEMBERS.length, createdCount };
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
  const peerMemberEmails = new Set(DEMO_PEER_MEMBERS.map((p) => p.email));
  const allStudents = await client.user.findMany({
    where: { role: 'STUDENT', registrationStatus: 'COMPLETED' },
    select: { id: true, name: true, email: true },
  });

  const mentors = allStudents.filter((u) => mentorEmails.has(u.email));
  const seededPeerMembers = allStudents.filter((u) => peerMemberEmails.has(u.email));
  const activeStudents = allStudents.filter(
    (u) => !mentorEmails.has(u.email) && !peerMemberEmails.has(u.email)
  );

  let connectionsEnsured = 0;
  let conversationsCreated = 0;
  let mentorshipsCreated = 0;

  for (let i = 0; i < activeStudents.length; i += 1) {
    const student = activeStudents[i];

    // Connect active students with each other + open a conversation
    for (let j = i + 1; j < activeStudents.length; j += 1) {
      const connId = await ensureAcceptedConnection(client, student.id, activeStudents[j].id);
      connectionsEnsured += 1;
      const created = await ensureConversationWithWelcome(
        client,
        activeStudents[j].id,
        student.id,
        connId,
        `Hi ${student.name}! Excited to collaborate and exchange skills on SkillForge AI.`
      );
      if (created) conversationsCreated += 1;
    }

    // Connect each active student with the first 2 seeded peer members (leaving the rest discoverable in Suggested)
    for (let pIdx = 0; pIdx < Math.min(2, seededPeerMembers.length); pIdx += 1) {
      const peerMember = seededPeerMembers[pIdx];
      const connId = await ensureAcceptedConnection(client, student.id, peerMember.id);
      connectionsEnsured += 1;
      if (pIdx === 0) {
        const created = await ensureConversationWithWelcome(
          client,
          peerMember.id,
          student.id,
          connId,
          `Hey ${student.name}! Would love to team up for projects and share notes here.`
        );
        if (created) conversationsCreated += 1;
      }
    }

    // Connect each active student with the first 5 seeded mentors (leaving newer mentors discoverable in Suggested & Mentorship)
    for (let mIdx = 0; mIdx < Math.min(5, mentors.length); mIdx += 1) {
      const mentor = mentors[mIdx];
      const connId = await ensureAcceptedConnection(client, student.id, mentor.id);
      connectionsEnsured += 1;
      if (mIdx < 2) {
        const created = await ensureConversationWithWelcome(
          client,
          mentor.id,
          student.id,
          connId,
          `Hello ${student.name}! Feel free to message me here if you want guidance or project feedback.`
        );
        if (created) conversationsCreated += 1;
      }
    }

    // Ensure starter mentorship records if the student has none yet
    const existingMentorshipCount = await client.mentorship.count({
      where: { menteeId: student.id },
    });
    if (existingMentorshipCount === 0 && mentors.length >= 2) {
      await client.mentorship.create({
        data: {
          menteeId: student.id,
          mentorId: mentors[0].id,
          topic: 'Full-Stack & Portfolio Review',
          learningSummary: 'Weekly code review and architecture feedback for SkillForge campus projects.',
          preferredMethod: 'ONLINE_CALL',
          status: 'ACTIVE',
          respondedAt: new Date(),
          goals: {
            create: {
              authorId: student.id,
              title: 'Ship end-to-end project milestone & clean API tests',
              description: 'Review PR structure, schema design, and TypeScript rigor.',
              status: 'IN_PROGRESS',
            },
          },
        },
      });
      await client.mentorship.create({
        data: {
          menteeId: student.id,
          mentorId: mentors[1].id,
          topic: 'System Design & Peer Architecture',
          learningSummary: 'Guidance on API modularity and production deployment readiness.',
          preferredMethod: 'ASYNC_REVIEW',
          status: 'PENDING',
        },
      });
      mentorshipsCreated += 2;
    }
  }

  return { connectionsEnsured, conversationsCreated, mentorshipsCreated };
}

const isMain = process.argv[1]?.endsWith('seedMentors.ts');
if (isMain) {
  seedMentors()
    .then(async (summary) => {
      const msgSummary = await seedMessagingPeers();
      console.log(
        `Seeded ${summary.createdCount} new profiles (${summary.totalSpecs} mentors & peers ensured), ${msgSummary.connectionsEnsured} connections, ${msgSummary.conversationsCreated} new conversations, ${msgSummary.mentorshipsCreated} new mentorships.`
      );
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Mentor seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
