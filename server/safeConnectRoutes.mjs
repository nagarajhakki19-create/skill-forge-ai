import crypto from 'node:crypto';
import {
  evaluateMessageSafety,
  scanAttachment,
  scanUrls,
  seedSafeConnectDemoData,
} from './safeConnect.mjs';

function parseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function getAuthenticatedUser(db, req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;

  return (
    db
      .prepare(
        `
      SELECT s.* FROM auth_sessions a
      JOIN students s ON s.id = a.student_id
      WHERE a.token = ? AND s.status = 'ACTIVE'
    `
      )
      .get(token) || null
  );
}

function getConnectionBetween(db, userA, userB) {
  return (
    db
      .prepare(
        `
      SELECT * FROM connections
      WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
    `
      )
      .get(userA, userB, userB, userA) || null
  );
}

function logModerationAction(db, { actorId, actorRole, action, targetId, details }) {
  db.prepare(
    `
    INSERT INTO moderation_audit_logs (id, actor_id, actor_role, action, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `
  ).run(crypto.randomUUID(), actorId, actorRole, action, targetId, details, new Date().toISOString());
}

export function registerSafeConnectRoutes(app, db) {
  seedSafeConnectDemoData(db);

  // Demo student session helper for the Stitch prototype inbox (Maya Lin)
  app.post('/api/messaging/demo-session', (_req, res) => {
    const maya = db.prepare("SELECT * FROM students WHERE id = 'stu-maya'").get();
    if (!maya) return res.status(404).json({ error: 'Demo user not found.' });
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO auth_sessions (token, student_id, created_at) VALUES (?, ?, ?)').run(
      token,
      maya.id,
      new Date().toISOString()
    );
    return res.json({
      token,
      user: { id: maya.id, fullName: maya.full_name, email: maya.email, role: maya.role },
    });
  });

  // List authenticated student's conversations
  app.get('/api/messaging/conversations', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const rows = db
      .prepare(
        `
      SELECT * FROM conversations
      WHERE participant_a_id = ? OR participant_b_id = ?
      ORDER BY last_message_at DESC
    `
      )
      .all(user.id, user.id);

    const conversations = rows.map((c) => {
      const peerId = c.participant_a_id === user.id ? c.participant_b_id : c.participant_a_id;
      const peer = db.prepare('SELECT id, full_name, email, college, department FROM students WHERE id = ?').get(peerId);
      const conn = getConnectionBetween(db, user.id, peerId);
      const lastMsg = db
        .prepare(
          `
        SELECT content, created_at, moderation_status
        FROM messages
        WHERE conversation_id = ? AND delivered = 1
        ORDER BY created_at DESC LIMIT 1
      `
        )
        .get(c.id);

      return {
        id: c.id,
        peer: peer
          ? {
              id: peer.id,
              fullName: peer.full_name,
              email: peer.email,
              college: peer.college,
              department: peer.department,
            }
          : null,
        connectionStatus: conn ? conn.status : 'NONE',
        blockedBy: conn?.blocked_by || null,
        lastMessage: lastMsg?.content || 'Connected via SkillForge AI',
        lastMessageAt: lastMsg?.created_at || c.last_message_at,
      };
    });

    return res.json({ user: { id: user.id, fullName: user.full_name, role: user.role }, conversations });
  });

  // Get messages for a conversation (recipient NEVER sees BLOCKED or PENDING_REVIEW messages)
  app.get('/api/messaging/conversations/:conversationId/messages', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.participant_a_id !== user.id && conv.participant_b_id !== user.id) {
      return res.status(403).json({ error: 'You do not have access to this private conversation.' });
    }

    const peerId = conv.participant_a_id === user.id ? conv.participant_b_id : conv.participant_a_id;
    const conn = getConnectionBetween(db, user.id, peerId);

    const rows = db
      .prepare(
        `
      SELECT * FROM messages
      WHERE conversation_id = ? AND (delivered = 1 OR sender_id = ?)
      ORDER BY created_at ASC
    `
      )
      .all(conv.id, user.id);

    const messages = rows.map((m) => ({
      id: m.id,
      conversationId: m.conversation_id,
      senderId: m.sender_id,
      recipientId: m.recipient_id,
      content: m.content,
      moderationStatus: m.moderation_status,
      moderationReason: m.moderation_reason,
      delivered: Boolean(m.delivered),
      linkScans: parseJson(m.link_scans, []),
      attachment: m.attachment ? parseJson(m.attachment, null) : null,
      createdAt: m.created_at,
    }));

    return res.json({
      conversationId: conv.id,
      connectionStatus: conn ? conn.status : 'NONE',
      blockedBy: conn?.blocked_by || null,
      messages,
    });
  });

  // Send message pipeline: Auth -> Connection Check -> SafeConnect Scan -> Delivery Decision
  app.post('/api/messaging/conversations/:conversationId/messages', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.participant_a_id !== user.id && conv.participant_b_id !== user.id) {
      return res.status(403).json({ error: 'You are not a participant in this conversation.' });
    }

    const recipientId = conv.participant_a_id === user.id ? conv.participant_b_id : conv.participant_a_id;
    const conn = getConnectionBetween(db, user.id, recipientId);
    if (!conn || conn.status !== 'ACCEPTED') {
      return res.status(403).json({
        error:
          conn?.status === 'BLOCKED'
            ? 'Messaging is disabled because this connection is blocked.'
            : 'Only accepted SkillForge AI connections can message each other.',
      });
    }

    const { content = '', attachment = null, confirmWarning = false, clientNonce = null } = req.body || {};
    const trimmedContent = String(content).trim();
    if (!trimmedContent && !attachment) {
      return res.status(400).json({ error: 'Message content or attachment is required.' });
    }

    // Race-condition idempotency check
    if (clientNonce) {
      const existing = db
        .prepare('SELECT * FROM messages WHERE sender_id = ? AND client_nonce = ?')
        .get(user.id, String(clientNonce));
      if (existing) {
        return res.status(200).json({
          outcome: existing.moderation_status,
          deduplicated: true,
          message: {
            id: existing.id,
            conversationId: existing.conversation_id,
            senderId: existing.sender_id,
            recipientId: existing.recipient_id,
            content: existing.content,
            moderationStatus: existing.moderation_status,
            moderationReason: existing.moderation_reason,
            delivered: Boolean(existing.delivered),
            linkScans: parseJson(existing.link_scans, []),
            attachment: existing.attachment ? parseJson(existing.attachment, null) : null,
            createdAt: existing.created_at,
          },
        });
      }
    }

    // Scan URLs & Attachments
    const linkScans = scanUrls(trimmedContent);
    let scannedAttachment = null;
    if (attachment) {
      const attCheck = scanAttachment(attachment);
      if (!attCheck.ok) {
        return res.status(400).json({ error: attCheck.error });
      }
      scannedAttachment = attCheck.attachment;
    }

    const safety = evaluateMessageSafety({
      content: trimmedContent,
      linkScans,
      attachmentResult: scannedAttachment,
      confirmWarning: Boolean(confirmWarning),
    });

    // WARNING does not deliver or persist until sender edits or explicitly confirms
    if (safety.decision === 'WARNING') {
      return res.status(200).json({
        outcome: 'WARNING',
        reason: safety.reason,
        linkScans,
        attachment: scannedAttachment,
      });
    }

    const messageId = crypto.randomUUID();
    const now = new Date().toISOString();
    const delivered = safety.decision === 'SAFE' ? 1 : 0;

    db.exec('BEGIN');
    try {
      db.prepare(
        `
        INSERT INTO messages (
          id, conversation_id, sender_id, recipient_id, content, client_nonce,
          moderation_status, moderation_reason, delivered, link_scans, attachment, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      ).run(
        messageId,
        conv.id,
        user.id,
        recipientId,
        trimmedContent,
        clientNonce ? String(clientNonce) : null,
        safety.decision,
        safety.reason,
        delivered,
        JSON.stringify(linkScans),
        scannedAttachment ? JSON.stringify(scannedAttachment) : null,
        now
      );

      if (delivered === 1) {
        db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(now, conv.id);
      }

      if (safety.decision === 'BLOCKED' || safety.decision === 'PENDING_REVIEW') {
        db.prepare(
          `
          INSERT INTO moderation_incidents (
            id, message_id, conversation_id, reporter_id, reported_user_id,
            category, severity, status, evidence_preview, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
        `
        ).run(
          crypto.randomUUID(),
          messageId,
          conv.id,
          'SAFECONNECT_AI',
          user.id,
          safety.category || 'POLICY_VIOLATION',
          safety.severity || 'MEDIUM',
          trimmedContent || `[Attachment: ${scannedAttachment?.name}]`,
          now
        );
      }

      if (safety.autoBlockProfile) {
        db.prepare(`UPDATE students SET status = 'BLOCKED' WHERE id = ?`).run(user.id);
        db.prepare(
          `UPDATE connections SET status = 'BLOCKED', blocked_by = 'SAFECONNECT_AI', updated_at = ? WHERE user_a_id = ? OR user_b_id = ?`
        ).run(now, user.id, user.id);
        logModerationAction(db, {
          actorId: 'SAFECONNECT_AI',
          actorRole: 'SYSTEM',
          action: 'AUTO_BLOCK_PROFILE',
          targetId: user.id,
          details: `Profile blocked and reported to admin due to ${safety.category}: "${trimmedContent.slice(0, 120)}"`,
        });
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return res.status(201).json({
      outcome: safety.decision,
      profileBlocked: Boolean(safety.autoBlockProfile),
      reportedToAdmin: safety.decision === 'BLOCKED' || safety.decision === 'PENDING_REVIEW',
      reason: safety.reason,
      message: {
        id: messageId,
        conversationId: conv.id,
        senderId: user.id,
        recipientId,
        content: trimmedContent,
        moderationStatus: safety.decision,
        moderationReason: safety.reason,
        delivered: Boolean(delivered),
        linkScans,
        attachment: scannedAttachment,
        createdAt: now,
      },
    });
  });

  // Report user or specific message
  app.post('/api/messaging/conversations/:conversationId/report', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.participant_a_id !== user.id && conv.participant_b_id !== user.id) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }

    const reportedUserId = conv.participant_a_id === user.id ? conv.participant_b_id : conv.participant_a_id;
    const { messageId = null, reason = 'User reported inappropriate conduct.' } = req.body || {};
    const incidentId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `
      INSERT INTO moderation_incidents (
        id, message_id, conversation_id, reporter_id, reported_user_id,
        category, severity, status, evidence_preview, created_at
      ) VALUES (?, ?, ?, ?, ?, 'USER_REPORT', 'HIGH', 'OPEN', ?, ?)
    `
    ).run(incidentId, messageId, conv.id, user.id, reportedUserId, String(reason), now);

    return res.status(201).json({ ok: true, incidentId });
  });

  // Block user
  app.post('/api/messaging/conversations/:conversationId/block', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.participant_a_id !== user.id && conv.participant_b_id !== user.id) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }

    const peerId = conv.participant_a_id === user.id ? conv.participant_b_id : conv.participant_a_id;
    const now = new Date().toISOString();
    db.prepare(
      `
      UPDATE connections
      SET status = 'BLOCKED', blocked_by = ?, updated_at = ?
      WHERE (user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?)
    `
    ).run(user.id, now, user.id, peerId, peerId, user.id);

    return res.json({ ok: true, connectionStatus: 'BLOCKED', blockedBy: user.id });
  });

  // Unblock user (only the blocker can unblock)
  app.post('/api/messaging/conversations/:conversationId/unblock', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const peerId = conv.participant_a_id === user.id ? conv.participant_b_id : conv.participant_a_id;
    const conn = getConnectionBetween(db, user.id, peerId);
    if (!conn || conn.blocked_by !== user.id) {
      return res.status(403).json({ error: 'Only the user who initiated the block can unblock.' });
    }

    db.prepare(
      `UPDATE connections SET status = 'ACCEPTED', blocked_by = NULL, updated_at = ? WHERE id = ?`
    ).run(new Date().toISOString(), conn.id);

    return res.json({ ok: true, connectionStatus: 'ACCEPTED' });
  });

  // Appeal a blocked or pending-review message
  app.post('/api/messaging/messages/:messageId/appeal', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const msg = db.prepare('SELECT * FROM messages WHERE id = ? AND sender_id = ?').get(req.params.messageId, user.id);
    if (!msg) return res.status(404).json({ error: 'Message not found.' });
    if (msg.moderation_status !== 'BLOCKED' && msg.moderation_status !== 'PENDING_REVIEW') {
      return res.status(400).json({ error: 'Only blocked or held messages can be appealed.' });
    }

    const { appealNote = 'Requesting human moderator review.' } = req.body || {};
    const incident = db.prepare('SELECT * FROM moderation_incidents WHERE message_id = ?').get(msg.id);
    if (incident) {
      db.prepare(`UPDATE moderation_incidents SET status = 'APPEAL_PENDING', appeal_note = ? WHERE id = ?`).run(
        String(appealNote),
        incident.id
      );
    } else {
      db.prepare(
        `
        INSERT INTO moderation_incidents (
          id, message_id, conversation_id, reporter_id, reported_user_id,
          category, severity, status, evidence_preview, appeal_note, created_at
        ) VALUES (?, ?, ?, ?, ?, 'APPEAL', 'MEDIUM', 'APPEAL_PENDING', ?, ?, ?)
      `
      ).run(
        crypto.randomUUID(),
        msg.id,
        msg.conversation_id,
        user.id,
        user.id,
        msg.content,
        String(appealNote),
        new Date().toISOString()
      );
    }

    return res.json({ ok: true, status: 'APPEAL_PENDING' });
  });

  // Admin Moderation Endpoints (strictly restricted to ADMIN or BOTH)
  app.get('/api/admin/moderation/incidents', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (user.role !== 'ADMIN' && user.role !== 'BOTH') {
      return res.status(403).json({ error: 'Forbidden: authorized SafeConnect moderator role required.' });
    }

    const incidents = db.prepare('SELECT * FROM moderation_incidents ORDER BY created_at DESC').all();
    logModerationAction(db, {
      actorId: user.id,
      actorRole: user.role,
      action: 'VIEW_INCIDENTS',
      targetId: 'ALL',
      details: `Viewed ${incidents.length} moderation incident(s).`,
    });

    return res.json({ incidents });
  });

  app.post('/api/admin/moderation/incidents/:incidentId/decision', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (user.role !== 'ADMIN' && user.role !== 'BOTH') {
      return res.status(403).json({ error: 'Forbidden: authorized SafeConnect moderator role required.' });
    }

    const incident = db.prepare('SELECT * FROM moderation_incidents WHERE id = ?').get(req.params.incidentId);
    if (!incident) return res.status(404).json({ error: 'Incident not found.' });

    const { decision, notes = '' } = req.body || {};
    if (decision !== 'APPROVE_RELEASE' && decision !== 'KEEP_BLOCKED') {
      return res.status(400).json({ error: 'Decision must be APPROVE_RELEASE or KEEP_BLOCKED.' });
    }

    const now = new Date().toISOString();
    const nextStatus = decision === 'APPROVE_RELEASE' ? 'APPROVED_RELEASED' : 'REJECTED_BLOCKED';

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE moderation_incidents SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
      ).run(nextStatus, user.id, now, incident.id);

      if (incident.message_id) {
        if (decision === 'APPROVE_RELEASE') {
          db.prepare(
            `UPDATE messages SET delivered = 1, moderation_status = 'SAFE', moderation_reason = 'Approved by moderator' WHERE id = ?`
          ).run(incident.message_id);
          db.prepare(`UPDATE students SET status = 'ACTIVE' WHERE id = ?`).run(incident.reported_user_id);
          db.prepare(
            `UPDATE connections SET status = 'ACCEPTED', blocked_by = NULL WHERE blocked_by = 'SAFECONNECT_AI' AND (user_a_id = ? OR user_b_id = ?)`
          ).run(incident.reported_user_id, incident.reported_user_id);
        } else {
          db.prepare(
            `UPDATE messages SET delivered = 0, moderation_status = 'BLOCKED', moderation_reason = 'Rejected by moderator' WHERE id = ?`
          ).run(incident.message_id);
        }
      }

      logModerationAction(db, {
        actorId: user.id,
        actorRole: user.role,
        action: decision,
        targetId: incident.id,
        details: notes || `Moderator marked incident as ${nextStatus}`,
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return res.json({ ok: true, status: nextStatus });
  });

  app.get('/api/admin/moderation/audit-logs', (req, res) => {
    const user = getAuthenticatedUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (user.role !== 'ADMIN' && user.role !== 'BOTH') {
      return res.status(403).json({ error: 'Forbidden: authorized SafeConnect moderator role required.' });
    }

    const logs = db.prepare('SELECT * FROM moderation_audit_logs ORDER BY created_at DESC LIMIT 100').all();
    return res.json({ logs });
  });
}
