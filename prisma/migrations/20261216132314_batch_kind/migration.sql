-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LabelBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL DEFAULT 'PARCEL',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "pdfPath" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_LabelBatch" ("createdAt", "id", "pdfPath", "status", "updatedAt") SELECT "createdAt", "id", "pdfPath", "status", "updatedAt" FROM "LabelBatch";
DROP TABLE "LabelBatch";
ALTER TABLE "new_LabelBatch" RENAME TO "LabelBatch";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
