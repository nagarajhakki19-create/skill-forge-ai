-- CreateTable
CREATE TABLE "MatchPreference" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "isDiscoverable" BOOLEAN NOT NULL DEFAULT true,
    "preferredCategories" TEXT NOT NULL DEFAULT '[]',
    "openToMentoring" BOOLEAN NOT NULL DEFAULT false,
    "mentoringTopics" TEXT NOT NULL DEFAULT '[]',
    "preferredColleges" TEXT NOT NULL DEFAULT '[]',
    "minMatchScore" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MatchPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchFeedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "matchCategory" TEXT NOT NULL,
    "helpful" BOOLEAN NOT NULL,
    "rating" INTEGER,
    "reason" TEXT,
    "computedScore" REAL NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MatchFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchFeedback_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchInteraction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "matchCategory" TEXT NOT NULL DEFAULT 'ALL',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MatchInteraction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchInteraction_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchPreference_userId_key" ON "MatchPreference"("userId");

-- CreateIndex
CREATE INDEX "MatchPreference_isDiscoverable_openToMentoring_idx" ON "MatchPreference"("isDiscoverable", "openToMentoring");

-- CreateIndex
CREATE INDEX "MatchFeedback_targetUserId_idx" ON "MatchFeedback"("targetUserId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchFeedback_userId_targetUserId_matchCategory_key" ON "MatchFeedback"("userId", "targetUserId", "matchCategory");

-- CreateIndex
CREATE INDEX "MatchInteraction_userId_status_idx" ON "MatchInteraction"("userId", "status");

-- CreateIndex
CREATE INDEX "MatchInteraction_targetUserId_status_idx" ON "MatchInteraction"("targetUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MatchInteraction_userId_targetUserId_key" ON "MatchInteraction"("userId", "targetUserId");
