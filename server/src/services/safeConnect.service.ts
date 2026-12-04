import crypto from 'node:crypto';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';

export interface LinkScanResult {
  url: string;
  status: 'SAFE' | 'SUSPICIOUS' | 'MALICIOUS';
  reason: string;
}

export interface AttachmentScanInput {
  name: string;
  mimeType: string;
  sizeBytes: number;
  sampleText?: string;
}

export interface AttachmentScanResult {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: 'CLEAN' | 'QUARANTINED';
  reason: string;
}

export interface ModerationDecision {
  outcome: 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW';
  category:
    | 'CLEAN'
    | 'THREAT'
    | 'HARASSMENT'
    | 'SPAM'
    | 'MALICIOUS_LINK'
    | 'QUARANTINED_FILE'
    | 'PII';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  reason: string | null;
  autoBlockProfile: boolean;
  reportToAdmin: boolean;
  linkScans: LinkScanResult[];
  attachment: AttachmentScanResult | null;
}

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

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

const MALICIOUS_URL_REGEX =
  /phish|malware|steal|credential|login-verify|account-verify|https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/i;

const SUSPICIOUS_URL_PATTERNS = [
  /bit\.ly/i,
  /tinyurl\.com/i,
  /t\.co\//i,
  /free-crypto/i,
];

const VIOLENCE_THREAT_PATTERNS = [
  /\b(kill|murder|bomb|shoot|stab|hurt\s+you|beat\s+you|attack|slap|punch|destroy\s+you|doxx|swat)\b/i,
  /\b(die\s+already|kys|end\s+your\s+life|go\s+die|hang\s+yourself)\b/i,
  /\b(i\s+(?:will|am\s+going\s+to|gonna)\s+(?:hurt|harm|beat|break|smash|crush|punch|slap|attack|destroy|hunt)|i'?ll\s+(?:hurt|harm|beat|destroy|smash|punch|slap)\s+you)\b/i,
  /\b(threaten(?:ing)?\s+you|choke\s+you|burn\s+your|break\s+your\s+(?:bones|legs|face|neck)|kick\s+your\s+ass)\b/i,
];

const SEVERE_ABUSE_PATTERNS = [
  /\b(fuck|fucking|fucked|fucker|fck|bitch|bitches|asshole|bastard|bastards|slut|whore|cunt|motherfucker)\b/i,
  /\b(bullshit|shithead|piece\s+of\s+shit|asshat|dickhead|dumbass|jackass|scumbag|stfu|gtfo)\b/i,
  /\b(idiot|stupid|dumb|moron|loser|trash|pathetic|worthless|useless|garbage|jerk)\b/i,
  /\b(shut\s+up|shut\s+the\s+(?:hell|fuck)\s+up|go\s+to\s+hell|you\s+suck|hate\s+you|nobody\s+likes\s+you)\b/i,
];

const OBFUSCATED_ABUSE_PATTERNS = [
  /\bf[\W_]*u[\W_]*c[\W_]*k/i,
  /\bb[\W_]*i[\W_]*t[\W_]*c[\W_]*h/i,
  /\ba[\W_]*s[\W_]*s[\W_]*h[\W_]*o[\W_]*l[\W_]*e/i,
  /\bk[\W_]*i[\W_]*l[\W_]*l\s+y[\W_]*o[\W_]*u/i,
];

function containsPatternWithMaskNormalization(content: string, patterns: RegExp[]): boolean {
  if (patterns.some((re) => re.test(content))) return true;
  const unmasked = content
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i')
    .replace(/0/g, 'o');
  return OBFUSCATED_ABUSE_PATTERNS.some((re) => re.test(unmasked));
}

const HARASSMENT_REVIEW_PATTERNS = [
  /\b(harass|stalk|blackmail|extort|send\s+nudes|leak\s+your)\b/i,
];

const PII_PATTERNS = [
  /\b\d{3}-\d{2}-\d{4}\b/,
  /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----/i,
];

export function scanUrls(content: string): LinkScanResult[] {
  const urls = content.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
  return Array.from(new Set(urls)).map((url) => {
    if (MALICIOUS_URL_REGEX.test(url)) {
      return {
        url,
        status: 'MALICIOUS',
        reason: 'Phishing or malicious URL signature detected.',
      };
    }
    if (SUSPICIOUS_URL_PATTERNS.some((re) => re.test(url))) {
      return {
        url,
        status: 'SUSPICIOUS',
        reason: 'Shortened or unverified external link requires caution.',
      };
    }
    return {
      url,
      status: 'SAFE',
      reason: 'No known malicious signature detected.',
    };
  });
}

export function scanAttachment(
  attachment?: AttachmentScanInput | null
): AttachmentScanResult | null {
  if (!attachment) return null;
  const id = crypto.randomUUID();
  const ext = path.extname(attachment.name || '').toLowerCase();
  const sample = attachment.sampleText || '';

  if (attachment.sizeBytes > MAX_ATTACHMENT_BYTES) {
    return {
      id,
      name: attachment.name,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      scanStatus: 'QUARANTINED',
      reason: 'File exceeds maximum 10 MB safety limit.',
    };
  }

  if (DANGEROUS_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      id,
      name: attachment.name,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      scanStatus: 'QUARANTINED',
      reason: `Executable or unsupported file type (${ext || 'unknown'}) quarantined for review.`,
    };
  }

  if (/(EICAR-STANDARD-ANTIVIRUS-TEST-FILE|<script|eval\(|powershell\s+-enc|cmd\.exe)/i.test(sample)) {
    return {
      id,
      name: attachment.name,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      scanStatus: 'QUARANTINED',
      reason: 'Malicious payload or script signature detected in file scan.',
    };
  }

  return {
    id,
    name: attachment.name,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    scanStatus: 'CLEAN',
    reason: 'File extension, size, and signature checks passed.',
  };
}

export async function moderateMessage(params: {
  senderId: string;
  conversationId: string;
  content: string;
  attachment?: AttachmentScanInput | null;
}): Promise<ModerationDecision> {
  const linkScans = scanUrls(params.content);
  const scannedAttachment = scanAttachment(params.attachment);

  // 1. Serious violence / threat detection -> immediate BLOCK + profile auto-block + admin escalation
  if (VIOLENCE_THREAT_PATTERNS.some((re) => re.test(params.content))) {
    return {
      outcome: 'BLOCKED',
      category: 'THREAT',
      severity: 'CRITICAL',
      reason:
        'Message blocked: violent threat detected. Your messaging privileges in this thread have been restricted and an incident was escalated to moderators.',
      autoBlockProfile: true,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 2. Severe abuse / profanity / obfuscated slurs -> BLOCK + profile auto-block + admin escalation
  if (containsPatternWithMaskNormalization(params.content, SEVERE_ABUSE_PATTERNS)) {
    return {
      outcome: 'BLOCKED',
      category: 'HARASSMENT',
      severity: 'HIGH',
      reason:
        'Message blocked: abusive or harassing language violates SafeConnect community guidelines and was reported to Admin.',
      autoBlockProfile: true,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 3. Malicious URL -> BLOCK + admin incident
  if (linkScans.some((l) => l.status === 'MALICIOUS')) {
    return {
      outcome: 'BLOCKED',
      category: 'MALICIOUS_LINK',
      severity: 'HIGH',
      reason: 'Message blocked: contains a phishing or malicious URL.',
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 4. Quarantined file -> PENDING_REVIEW (not delivered to recipient)
  if (scannedAttachment && scannedAttachment.scanStatus === 'QUARANTINED') {
    return {
      outcome: 'PENDING_REVIEW',
      category: 'QUARANTINED_FILE',
      severity: 'HIGH',
      reason: scannedAttachment.reason,
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 5. Harassment / extortion phrases -> PENDING_REVIEW
  if (HARASSMENT_REVIEW_PATTERNS.some((re) => re.test(params.content))) {
    return {
      outcome: 'PENDING_REVIEW',
      category: 'HARASSMENT',
      severity: 'HIGH',
      reason: 'Message held for moderator safety review.',
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 6. Spam / flooding check (last 30s)
  const thirtySecondsAgo = new Date(Date.now() - 30_000);
  const recentSent = await prisma.message.findMany({
    where: {
      conversationId: params.conversationId,
      senderId: params.senderId,
      createdAt: { gte: thirtySecondsAgo },
    },
    select: { body: true },
    take: 10,
  });

  const normalized = params.content.trim().toLowerCase();
  const duplicateCount = recentSent.filter((m) => m.body.trim().toLowerCase() === normalized).length;
  if (recentSent.length >= 8 || duplicateCount >= 3) {
    return {
      outcome: 'BLOCKED',
      category: 'SPAM',
      severity: 'MEDIUM',
      reason: 'Message blocked: repeated spam or rapid flooding detected.',
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 7. Suspicious URL or PII -> WARNING (requires confirmWarning or warns sender)
  if (linkScans.some((l) => l.status === 'SUSPICIOUS')) {
    return {
      outcome: 'WARNING',
      category: 'MALICIOUS_LINK',
      severity: 'LOW',
      reason: 'This message contains a shortened or unverified external link. Confirm before sending.',
      autoBlockProfile: false,
      reportToAdmin: false,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  if (PII_PATTERNS.some((re) => re.test(params.content))) {
    return {
      outcome: 'WARNING',
      category: 'PII',
      severity: 'MEDIUM',
      reason: 'This message appears to contain sensitive personal or key material.',
      autoBlockProfile: false,
      reportToAdmin: false,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  return {
    outcome: 'SAFE',
    category: 'CLEAN',
    severity: 'LOW',
    reason: null,
    autoBlockProfile: false,
    reportToAdmin: false,
    linkScans,
    attachment: scannedAttachment,
  };
}

export async function recordModerationAudit(params: {
  actorId: string;
  actorRole: string;
  action: string;
  targetId: string;
  details: string;
}) {
  return prisma.moderationAuditLog.create({
    data: {
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.action,
      targetId: params.targetId,
      details: params.details,
    },
  });
}
