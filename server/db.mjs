import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createDatabase(dbPath = path.join(__dirname, 'skillforge.db')) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      college TEXT NOT NULL,
      department TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      known_skills TEXT NOT NULL,
      learning_goals TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      role TEXT NOT NULL DEFAULT 'STUDENT',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registration_sessions (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      college TEXT NOT NULL,
      department TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      known_skills TEXT NOT NULL,
      learning_goals TEXT NOT NULL,
      question_count INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL,
      camera_required INTEGER NOT NULL DEFAULT 1,
      camera_status TEXT NOT NULL DEFAULT 'PENDING',
      student_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      student_id TEXT,
      domain TEXT NOT NULL,
      assessment_type TEXT NOT NULL,
      question_count INTEGER NOT NULL,
      question_ids TEXT NOT NULL,
      answers TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'PENDING',
      score INTEGER,
      max_score INTEGER NOT NULL,
      percentage REAL,
      submitted_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES registration_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    -- SafeConnect Messaging & Moderation Tables
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      status TEXT NOT NULL, -- 'ACCEPTED' | 'PENDING' | 'BLOCKED'
      blocked_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      participant_a_id TEXT NOT NULL,
      participant_b_id TEXT NOT NULL,
      last_message_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      content TEXT NOT NULL,
      client_nonce TEXT,
      moderation_status TEXT NOT NULL, -- 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW'
      moderation_reason TEXT,
      delivered INTEGER NOT NULL DEFAULT 0, -- 1 only when SAFE or confirmed WARNING
      link_scans TEXT NOT NULL DEFAULT '[]',
      attachment TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_sender_nonce
      ON messages(sender_id, client_nonce)
      WHERE client_nonce IS NOT NULL;

    CREATE TABLE IF NOT EXISTS moderation_incidents (
      id TEXT PRIMARY KEY,
      message_id TEXT,
      conversation_id TEXT NOT NULL,
      reporter_id TEXT NOT NULL,
      reported_user_id TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL, -- 'OPEN' | 'APPROVED_RELEASED' | 'REJECTED_BLOCKED' | 'APPEAL_PENDING'
      evidence_preview TEXT NOT NULL,
      appeal_note TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moderation_audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  return db;
}
