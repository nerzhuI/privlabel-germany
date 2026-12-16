-- CreateTable
CREATE TABLE "LabelBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "pdfPath" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicToken" TEXT NOT NULL,
    "email" TEXT,
    "productCode" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "recipientJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
    "paymentProvider" TEXT NOT NULL,
    "paymentRef" TEXT,
    "paymentUrl" TEXT,
    "shippingProvider" TEXT,
    "shipmentNo" TEXT,
    "labelPath" TEXT,
    "errorMessage" TEXT,
    "batchId" TEXT,
    "batchPos" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Order_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "LabelBatch" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Order" ("createdAt", "email", "errorMessage", "id", "labelPath", "paymentProvider", "paymentRef", "paymentUrl", "priceCents", "productCode", "publicToken", "recipientJson", "shipmentNo", "shippingProvider", "status", "updatedAt") SELECT "createdAt", "email", "errorMessage", "id", "labelPath", "paymentProvider", "paymentRef", "paymentUrl", "priceCents", "productCode", "publicToken", "recipientJson", "shipmentNo", "shippingProvider", "status", "updatedAt" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE UNIQUE INDEX "Order_publicToken_key" ON "Order"("publicToken");
CREATE UNIQUE INDEX "Order_shipmentNo_key" ON "Order"("shipmentNo");
CREATE INDEX "Order_email_idx" ON "Order"("email");
CREATE INDEX "Order_batchId_idx" ON "Order"("batchId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
