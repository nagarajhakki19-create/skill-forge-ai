import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.txt',
  '.md',
  '.csv',
  '.zip',
]);

const DANGEROUS_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.ps1',
  '.sh',
  '.vbs',
  '.js',
  '.mjs',
  '.msi',
  '.dll',
  '.scr',
  '.jar',
]);

const SUSPICIOUS_URL_PATTERNS = [
  /bit\.ly/i,
  /tinyurl\.com/i,
  /t\.co\//i,
  /login-verify/i,
  /account-verify/i,
  /free-crypto/i,
  /phish/i,
  /malware/i,
  /steal/i,
  /credential/i,
  /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/i,
];

const VIOLENCE_AND_ABUSE_PATTERNS = [
  /\b(kill|murder|bomb|shoot|stab|hurt\s+you|beat\s+you|attack|slap|punch|destroy\s+you|doxx|swat)\b/i,
  /\b(die\s+already|kys|end\s+your\s+life)\b/i,
  /\b(fuck|fucking|bitch|asshole|bastard|slut|whore|cunt|dick|motherfucker|idiot|stupid|dumb|moron|loser|trash|pathetic)\b/i,
];

const HARASSMENT_REVIEW_PATTERNS = [
  /\b(harass|stalk|blackmail|extort|send\s+nudes|leak\s+your)\b/i,
];

const PII_PATTERNS = [
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN-like
  /\b(?:\d[ -]*?){13,16}\b/, // Credit/debit card-like
  /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----/i,
];

export function scanUrls(content) {
  const urls = content.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
  return [...new Set(urls)].map((url) => {
    const isMalicious = /phish|malware|steal|credential|login-verify|account-verify|\d{1,3}(?:\.\d{1,3}){3}/i.test(url);
    if (isMalicious) {
      return {
        url,
        status: 'MALICIOUS',
        reason: 'Phishing or malicious URL signature detected.',
      };
    }
    const isSuspicious = SUSPICIOUS_URL_PATTERNS.some((re) => re.test(url));
    if (isSuspicious) {
      return {
        url,
        status: 'SUSPICIOUS',
        reason: 'Shortened or unverified external link requires caution.',
      };
    }
    return {
      url,
      status: 'SAFE',
      reason: 'Verified safe URL.',
    };
  });
}

export function scanAttachment(attachment) {
  if (!attachment) return null;
  const name = String(attachment.name || '').trim();
  const sizeBytes = Number(attachment.sizeBytes || 0);
  const mimeType = String(attachment.mimeType || 'application/octet-stream');
  const sampleText = String(attachment.sampleText || '');

  const lower = name.toLowerCase();
  const extMatch = lower.match(/(\.[a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  // Double extension check (e.g. notes.pdf.exe)
  const hasDangerousSegment = [...DANGEROUS_EXTENSIONS].some(
    (bad) => lower.endsWith(bad) || lower.includes(`${bad}.`)
  );

  if (!name) {
    return { ok: false, error: 'Attachment filename is required.' };
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: 'Attachment exceeds the 10 MB size limit or is empty.' };
  }

  // Malware signature / EICAR test string check
  const hasMalwareSignature =
    /EICAR-STANDARD-ANTIVIRUS-TEST-FILE|<script[\s>]|powershell\s+-enc/i.test(sampleText);

  if (hasDangerousSegment || hasMalwareSignature) {
    return {
      ok: true,
      attachment: {
        id: crypto.randomUUID(),
        name,
        mimeType,
        sizeBytes,
        scanStatus: 'QUARANTINED',
        reason: hasMalwareSignature
          ? 'Malware or active script signature detected during scan.'
          : `Blocked executable/script file type (${ext || 'unknown'}).`,
      },
    };
  }

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: true,
      attachment: {
        id: crypto.randomUUID(),
        name,
        mimeType,
        sizeBytes,
        scanStatus: 'QUARANTINED',
        reason: `Unsupported file extension (${ext || 'none'}) quarantined for safety.`,
      },
    };
  }

  return {
    ok: true,
    attachment: {
      id: crypto.randomUUID(),
      name,
      mimeType,
      sizeBytes,
      scanStatus: 'CLEAN',
      reason: 'Passed file type, size, and malware scan.',
    },
  };
}

export function evaluateMessageSafety({ content, linkScans, attachmentResult, confirmWarning = false }) {
  const text = String(content || '');

  // 1. Violence, abusive language, or malicious links -> BLOCKED (+ auto-block profile for violence/abuse)
  if (VIOLENCE_AND_ABUSE_PATTERNS.some((re) => re.test(text))) {
    return {
      decision: 'BLOCKED',
      autoBlockProfile: true,
      reason: 'Violence or abusive language detected. Your profile has been blocked and reported to SafeConnect Administrators.',
      category: 'VIOLENCE_OR_ABUSE',
      severity: 'CRITICAL',
    };
  }

  if (linkScans.some((l) => l.status === 'MALICIOUS')) {
    return {
      decision: 'BLOCKED',
      reason: 'Phishing or malicious URL detected and blocked before delivery.',
      category: 'PHISHING_URL',
      severity: 'HIGH',
    };
  }

  // 2. Quarantined file or harassment/suspicious URL -> PENDING_REVIEW
  if (attachmentResult?.scanStatus === 'QUARANTINED') {
    return {
      decision: 'PENDING_REVIEW',
      reason: `Attachment quarantined (${attachmentResult.reason}). Held from recipient inbox pending moderator review.`,
      category: 'MALICIOUS_FILE',
      severity: 'HIGH',
    };
  }

  if (HARASSMENT_REVIEW_PATTERNS.some((re) => re.test(text))) {
    return {
      decision: 'PENDING_REVIEW',
      reason: 'Potential harassment detected. Held out of recipient inbox pending authorized review.',
      category: 'HARASSMENT',
      severity: 'HIGH',
    };
  }

  if (linkScans.some((l) => l.status === 'SUSPICIOUS')) {
    return {
      decision: 'PENDING_REVIEW',
      reason: 'Suspicious shortened/external URL held pending SafeConnect review.',
      category: 'PHISHING_URL',
      severity: 'MEDIUM',
    };
  }

  // 3. Mildly disrespectful/borderline or PII exposure -> WARNING (unless sender explicitly confirmed)
  if (!confirmWarning && PII_PATTERNS.some((re) => re.test(text))) {
    return {
      decision: 'WARNING',
      reason: 'Possible personal or sensitive information (PII/key) detected. Edit to remove it or confirm before sending.',
      category: 'PII_PROTECTION',
      severity: 'MEDIUM',
    };
  }

  if (!confirmWarning && /\b(shut\s+up|spam)\b/i.test(text)) {
    return {
      decision: 'WARNING',
      reason: 'Your message may sound disrespectful. Please edit it or confirm you wish to send under community guidelines.',
      category: 'HARASSMENT',
      severity: 'LOW',
    };
  }

  return {
    decision: 'SAFE',
    reason: null,
    category: null,
    severity: null,
  };
}

export function seedSafeConnectDemoData(db) {
  const existingConv = db.prepare('SELECT COUNT(*) AS c FROM conversations').get();
  if (existingConv.c > 0) return;

  const now = new Date().toISOString();
  const demoPwdHash = bcrypt.hashSync('SkillForge2026!', 10);
  const ownerPwdHash = bcrypt.hashSync('78654321', 10);

  const users = [
    {
      id: 'stu-nagaraj',
      fullName: 'Nagaraj Hakki',
      email: 'nagarajhakki0@gmail.com',
      college: 'SkillForge University',
      department: 'Computer Science',
      role: 'BOTH',
      passwordHash: ownerPwdHash,
    },
    {
      id: 'stu-maya',
      fullName: 'Maya Lin',
      email: 'maya.lin@stanford.edu',
      college: 'Stanford University',
      department: 'Computer Science',
      role: 'STUDENT',
    },
    {
      id: 'stu-aarav',
      fullName: 'Aarav Mehta',
      email: 'aarav.mehta@mit.edu',
      college: 'MIT',
      department: 'Computer Science',
      role: 'STUDENT',
    },
    {
      id: 'stu-priya',
      fullName: 'Priya Nair',
      email: 'priya.nair@berkeley.edu',
      college: 'UC Berkeley',
      department: 'Design & HCI',
      role: 'STUDENT',
    },
    {
      id: 'stu-lucas',
      fullName: 'Lucas Weber',
      email: 'lucas.weber@ethz.ch',
      college: 'ETH Zurich',
      department: 'Systems Engineering',
      role: 'STUDENT',
    },
    {
      id: 'stu-stranger',
      fullName: 'Jordan Unconnected',
      email: 'jordan@external.edu',
      college: 'External University',
      department: 'General',
      role: 'STUDENT',
    },
    {
      id: 'adm-mod',
      fullName: 'SafeConnect Moderator',
      email: 'admin@skillforge.ai',
      college: 'SkillForge AI',
      department: 'Trust & Safety',
      role: 'ADMIN',
    },
  ];

  const insertStudent = db.prepare(`
    INSERT OR IGNORE INTO students (
      id, full_name, email, password_hash, college, department, academic_year,
      known_skills, learning_goals, status, role, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'Junior (Year 3)', '["Python","React"]', '["Machine Learning"]', 'ACTIVE', ?, ?)
  `);

  for (const u of users) {
    insertStudent.run(u.id, u.fullName, u.email, u.passwordHash || demoPwdHash, u.college, u.department, u.role, now);
  }

  // Accepted connections for Nagaraj & Maya <-> Aarav, Priya, Lucas (NOT Jordan)
  const insertConn = db.prepare(`
    INSERT OR IGNORE INTO connections (id, user_a_id, user_b_id, status, created_at, updated_at)
    VALUES (?, ?, ?, 'ACCEPTED', ?, ?)
  `);
  insertConn.run('conn-nag-aarav', 'stu-nagaraj', 'stu-aarav', now, now);
  insertConn.run('conn-nag-priya', 'stu-nagaraj', 'stu-priya', now, now);
  insertConn.run('conn-nag-lucas', 'stu-nagaraj', 'stu-lucas', now, now);
  insertConn.run('conn-maya-aarav', 'stu-maya', 'stu-aarav', now, now);
  insertConn.run('conn-maya-priya', 'stu-maya', 'stu-priya', now, now);
  insertConn.run('conn-maya-lucas', 'stu-maya', 'stu-lucas', now, now);

  const insertConv = db.prepare(`
    INSERT OR IGNORE INTO conversations (id, participant_a_id, participant_b_id, last_message_at)
    VALUES (?, ?, ?, ?)
  `);
  insertConv.run('nag-aarav', 'stu-nagaraj', 'stu-aarav', now);
  insertConv.run('nag-priya', 'stu-nagaraj', 'stu-priya', now);
  insertConv.run('nag-lucas', 'stu-nagaraj', 'stu-lucas', now);
  insertConv.run('aarav', 'stu-maya', 'stu-aarav', now);
  insertConv.run('priya', 'stu-maya', 'stu-priya', now);
  insertConv.run('lucas', 'stu-maya', 'stu-lucas', now);

  const insertMsg = db.prepare(`
    INSERT OR IGNORE INTO messages (
      id, conversation_id, sender_id, recipient_id, content, moderation_status,
      delivered, link_scans, attachment, created_at
    ) VALUES (?, ?, ?, ?, ?, 'SAFE', 1, ?, ?, ?)
  `);

  insertMsg.run(
    'msg-seed-1',
    'aarav',
    'stu-aarav',
    'stu-maya',
    'Hey Maya! Coffee helped a ton today—just finished the Python FastAPI auth endpoints for our CampusGrid task.',
    '[]',
    null,
    '2026-12-03T10:14:00.000Z'
  );
  insertMsg.run(
    'msg-seed-2',
    'aarav',
    'stu-maya',
    'stu-aarav',
    'Awesome! Here is the updated neural graph preview and the Proof-of-Work PR link for review: https://skillforge.ai/projects/campusgrid-pr42',
    JSON.stringify([
      { url: 'https://skillforge.ai/projects/campusgrid-pr42', status: 'SAFE', reason: 'Verified safe URL.' },
    ]),
    null,
    '2026-12-03T10:18:00.000Z'
  );
  insertMsg.run(
    'msg-seed-3',
    'aarav',
    'stu-aarav',
    'stu-maya',
    'Attached the Python study notes PDF for our Thursday skill exchange session.',
    '[]',
    JSON.stringify({
      id: 'att-seed-1',
      name: 'Async_FastAPI_Guide.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1468006,
      scanStatus: 'CLEAN',
      reason: 'Passed file type, size, and malware scan.',
    }),
    '2026-12-03T10:22:00.000Z'
  );
  insertMsg.run(
    'msg-seed-4',
    'priya',
    'stu-priya',
    'stu-maya',
    'Can we review the Figma token spec before tomorrow’s TeamForge sprint?',
    '[]',
    null,
    '2026-12-03T09:40:00.000Z'
  );
  insertMsg.run(
    'msg-seed-5',
    'lucas',
    'stu-lucas',
    'stu-maya',
    'Rust WASM benchmark looks solid. Ready for Proof-of-Work verification.',
    '[]',
    null,
    '2026-12-02T17:15:00.000Z'
  );
}
