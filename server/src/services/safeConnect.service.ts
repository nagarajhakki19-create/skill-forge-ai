import crypto from 'node:crypto';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { classifyTextWithMdeberta } from './mdebertaClient.service.js';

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

export type ModerationCategoryType =
  | 'SAFE'
  | 'CLEAN'
  | 'PROFANITY'
  | 'TARGETED_ABUSE'
  | 'HARASSMENT'
  | 'VIOLENT_THREAT'
  | 'EDUCATIONAL_OR_REPORTING_CONTEXT'
  | 'UNCERTAIN'
  | 'THREAT'
  | 'SPAM'
  | 'MALICIOUS_LINK'
  | 'QUARANTINED_FILE'
  | 'PII'
  | 'MODERATION_UNAVAILABLE';

export interface ModerationDecision {
  outcome: 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW';
  category: ModerationCategoryType;
  mlLabel: ModerationCategoryType;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  confidence: number | null;
  modelId: string;
  serviceUnavailable: boolean;
  urgent: boolean;
  temporaryRestrictionHours: number | null;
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

  if (
    /(EICAR-STANDARD-ANTIVIRUS-TEST-FILE|<script|eval\(|powershell\s+-enc|cmd\.exe)/i.test(
      sample
    )
  ) {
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
  contextMessages?: string[];
}): Promise<ModerationDecision> {
  const linkScans = scanUrls(params.content);
  const scannedAttachment = scanAttachment(params.attachment);

  // 1. Deterministic URL security enforcement (phishing / credential theft)
  if (linkScans.some((l) => l.status === 'MALICIOUS')) {
    return {
      outcome: 'BLOCKED',
      category: 'MALICIOUS_LINK',
      mlLabel: 'MALICIOUS_LINK',
      severity: 'HIGH',
      confidence: 1,
      modelId: 'url-security-scanner',
      serviceUnavailable: false,
      urgent: false,
      temporaryRestrictionHours: null,
      reason: 'Message blocked: contains a phishing or malicious URL.',
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 2. Deterministic attachment quarantine
  if (scannedAttachment && scannedAttachment.scanStatus === 'QUARANTINED') {
    return {
      outcome: 'PENDING_REVIEW',
      category: 'QUARANTINED_FILE',
      mlLabel: 'QUARANTINED_FILE',
      severity: 'HIGH',
      confidence: 1,
      modelId: 'attachment-security-scanner',
      serviceUnavailable: false,
      urgent: false,
      temporaryRestrictionHours: null,
      reason: scannedAttachment.reason,
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 3. Spam / flooding check (last 30s)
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
  const duplicateCount = normalized
    ? recentSent.filter((m) => m.body.trim().toLowerCase() === normalized).length
    : 0;
  if (recentSent.length >= 8 || duplicateCount >= 3) {
    return {
      outcome: 'BLOCKED',
      category: 'SPAM',
      mlLabel: 'SPAM',
      severity: 'MEDIUM',
      confidence: 1,
      modelId: 'flood-rate-detector',
      serviceUnavailable: false,
      urgent: false,
      temporaryRestrictionHours: null,
      reason: 'Message blocked: repeated spam or rapid flooding detected.',
      autoBlockProfile: false,
      reportToAdmin: true,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  // 4. Context-aware multilingual ML moderation using fine-tuned mDeBERTa-v3-base
  const trimmedText = params.content.trim();
  if (trimmedText.length > 0) {
    const mlRes = await classifyTextWithMdeberta(trimmedText, params.contextMessages);

    // Fail-closed: NEVER silently deliver unmoderated messages when ML service is down
    if (!mlRes.available) {
      return {
        outcome: 'PENDING_REVIEW',
        category: 'MODERATION_UNAVAILABLE',
        mlLabel: 'MODERATION_UNAVAILABLE',
        severity: 'MEDIUM',
        confidence: null,
        modelId: 'microsoft/mdeberta-v3-base (unavailable)',
        serviceUnavailable: true,
        urgent: false,
        temporaryRestrictionHours: null,
        reason:
          'SafeConnect AI moderation is temporarily unavailable. Your message was held safely and not delivered. Please retry shortly or request support review.',
        autoBlockProfile: false,
        reportToAdmin: false,
        linkScans,
        attachment: scannedAttachment,
      };
    }

    const pred = mlRes.prediction;

    if (pred.label === 'VIOLENT_THREAT') {
      return {
        outcome: 'BLOCKED',
        category: 'THREAT',
        mlLabel: 'VIOLENT_THREAT',
        severity: 'CRITICAL',
        confidence: pred.confidence,
        modelId: pred.model_id,
        serviceUnavailable: false,
        urgent: true,
        temporaryRestrictionHours: 24,
        reason:
          'Message blocked for urgent safety review: potential violent threat detected. Temporary messaging restriction applied pending administrator review.',
        autoBlockProfile: true,
        reportToAdmin: true,
        linkScans,
        attachment: scannedAttachment,
      };
    }

    if (pred.label === 'TARGETED_ABUSE' || pred.label === 'HARASSMENT') {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const priorIncidents = await prisma.moderationIncident.count({
        where: {
          reportedUserId: params.senderId,
          createdAt: { gte: oneDayAgo },
          category: { in: ['TARGETED_ABUSE', 'HARASSMENT', 'THREAT', 'VIOLENT_THREAT'] },
        },
      });
      const isRepeated = priorIncidents >= 1;

      return {
        outcome: 'BLOCKED',
        category: pred.label,
        mlLabel: pred.label,
        severity: isRepeated ? 'CRITICAL' : 'HIGH',
        confidence: pred.confidence,
        modelId: pred.model_id,
        serviceUnavailable: false,
        urgent: isRepeated,
        temporaryRestrictionHours: isRepeated ? 2 : null,
        reason: isRepeated
          ? 'Message blocked due to repeated abusive or harassing behavior. A temporary messaging cooldown has been applied pending moderator review.'
          : 'Message blocked: targeted abuse or harassment violates SafeConnect guidelines and has been reported for moderator review.',
        autoBlockProfile: isRepeated,
        reportToAdmin: true,
        linkScans,
        attachment: scannedAttachment,
      };
    }

    if (pred.label === 'PROFANITY' || pred.label === 'UNCERTAIN') {
      return {
        outcome: 'PENDING_REVIEW',
        category: pred.label,
        mlLabel: pred.label,
        severity: 'MEDIUM',
        confidence: pred.confidence,
        modelId: pred.model_id,
        serviceUnavailable: false,
        urgent: false,
        temporaryRestrictionHours: null,
        reason:
          pred.label === 'PROFANITY'
            ? 'Message held for moderator review due to profanity. It has not been delivered to the recipient.'
            : 'Message held for review because automated context confidence was uncertain. You can request an appeal or wait for human review.',
        autoBlockProfile: false,
        reportToAdmin: true,
        linkScans,
        attachment: scannedAttachment,
      };
    }

    // pred.label === 'SAFE' or 'EDUCATIONAL_OR_REPORTING_CONTEXT':
    // Check suspicious shorteners or PII warnings before final SAFE delivery
    if (linkScans.some((l) => l.status === 'SUSPICIOUS')) {
      return {
        outcome: 'WARNING',
        category: 'MALICIOUS_LINK',
        mlLabel: pred.label,
        severity: 'LOW',
        confidence: pred.confidence,
        modelId: pred.model_id,
        serviceUnavailable: false,
        urgent: false,
        temporaryRestrictionHours: null,
        reason:
          'This message contains a shortened or unverified external link. Confirm before sending.',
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
        mlLabel: pred.label,
        severity: 'MEDIUM',
        confidence: pred.confidence,
        modelId: pred.model_id,
        serviceUnavailable: false,
        urgent: false,
        temporaryRestrictionHours: null,
        reason: 'This message appears to contain sensitive personal or key material.',
        autoBlockProfile: false,
        reportToAdmin: false,
        linkScans,
        attachment: scannedAttachment,
      };
    }

    return {
      outcome: 'SAFE',
      category:
        pred.label === 'EDUCATIONAL_OR_REPORTING_CONTEXT'
          ? 'EDUCATIONAL_OR_REPORTING_CONTEXT'
          : 'CLEAN',
      mlLabel: pred.label,
      severity: 'LOW',
      confidence: pred.confidence,
      modelId: pred.model_id,
      serviceUnavailable: false,
      urgent: false,
      temporaryRestrictionHours: null,
      reason: null,
      autoBlockProfile: false,
      reportToAdmin: false,
      linkScans,
      attachment: scannedAttachment,
    };
  }

  return {
    outcome: 'SAFE',
    category: 'CLEAN',
    mlLabel: 'SAFE',
    severity: 'LOW',
    confidence: 1,
    modelId: 'attachment-security-scanner',
    serviceUnavailable: false,
    urgent: false,
    temporaryRestrictionHours: null,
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
