-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT,
    "action" TEXT NOT NULL,
    "detail" TEXT
);

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");
