-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Message" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "moderationStatus" TEXT NOT NULL DEFAULT 'SAFE',
    "moderationCategory" TEXT NOT NULL DEFAULT 'SAFE',
    "moderationSeverity" TEXT NOT NULL DEFAULT 'LOW',
    "moderationConfidence" REAL,
    "moderationModel" TEXT,
    "moderationReason" TEXT,
    "delivered" BOOLEAN NOT NULL DEFAULT true,
    "linkScansJson" TEXT NOT NULL DEFAULT '[]',
    "attachmentJson" TEXT,
    "clientNonce" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Message" ("attachmentJson", "body", "clientNonce", "conversationId", "createdAt", "delivered", "id", "linkScansJson", "moderationReason", "moderationStatus", "senderId", "updatedAt") SELECT "attachmentJson", "body", "clientNonce", "conversationId", "createdAt", "delivered", "id", "linkScansJson", "moderationReason", "moderationStatus", "senderId", "updatedAt" FROM "Message";
DROP TABLE "Message";
ALTER TABLE "new_Message" RENAME TO "Message";
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");
CREATE INDEX "Message_moderationStatus_idx" ON "Message"("moderationStatus");
CREATE TABLE "new_ModerationIncident" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "messageId" TEXT,
    "conversationId" TEXT NOT NULL,
    "reporterId" TEXT,
    "recipientId" TEXT,
    "reportedUserId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "mlCategory" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "detectionConfidence" REAL,
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgedByAdmin" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "evidencePreview" TEXT NOT NULL,
    "appealNote" TEXT,
    "reviewedById" TEXT,
    "reviewNotes" TEXT,
    "reviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ModerationIncident_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ModerationIncident_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ModerationIncident_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ModerationIncident_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ModerationIncident_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ModerationIncident" ("appealNote", "category", "conversationId", "createdAt", "evidencePreview", "id", "messageId", "reportedUserId", "reporterId", "reviewNotes", "reviewedAt", "reviewedById", "severity", "status", "updatedAt") SELECT "appealNote", "category", "conversationId", "createdAt", "evidencePreview", "id", "messageId", "reportedUserId", "reporterId", "reviewNotes", "reviewedAt", "reviewedById", "severity", "status", "updatedAt" FROM "ModerationIncident";
DROP TABLE "ModerationIncident";
ALTER TABLE "new_ModerationIncident" RENAME TO "ModerationIncident";
CREATE INDEX "ModerationIncident_status_severity_idx" ON "ModerationIncident"("status", "severity");
CREATE INDEX "ModerationIncident_conversationId_idx" ON "ModerationIncident"("conversationId");
CREATE INDEX "ModerationIncident_reportedUserId_idx" ON "ModerationIncident"("reportedUserId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
