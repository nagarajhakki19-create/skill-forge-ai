-- CreateTable
CREATE TABLE "AssessmentIntegrityEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assessmentSessionId" TEXT NOT NULL,
    "assessmentId" TEXT,
    "eventType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "description" TEXT NOT NULL,
    "metadataJson" TEXT NOT NULL DEFAULT '{}',
    "occurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewerNotes" TEXT,
    "studentExplanation" TEXT,
    "reviewedAt" DATETIME,
    "reviewerId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AssessmentIntegrityEvent_assessmentSessionId_fkey" FOREIGN KEY ("assessmentSessionId") REFERENCES "RegistrationSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssessmentIntegrityEvent_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AssessmentIntegrityEvent_assessmentSessionId_occurredAt_idx" ON "AssessmentIntegrityEvent"("assessmentSessionId", "occurredAt");

-- CreateIndex
CREATE INDEX "AssessmentIntegrityEvent_reviewStatus_severity_idx" ON "AssessmentIntegrityEvent"("reviewStatus", "severity");

-- CreateIndex
CREATE INDEX "AssessmentIntegrityEvent_eventType_idx" ON "AssessmentIntegrityEvent"("eventType");
