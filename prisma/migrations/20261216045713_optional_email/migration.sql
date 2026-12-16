-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicToken" TEXT NOT NULL,
    "email" TEXT,
    "productCode" TEXT NOT NULL,
    "deliveryMode" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "recipientJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
    "paymentProvider" TEXT NOT NULL,
    "paymentRef" TEXT,
    "shippingProvider" TEXT,
    "shipmentNo" TEXT,
    "labelPath" TEXT,
    "qrPath" TEXT,
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Order" ("createdAt", "deliveryMode", "email", "errorMessage", "id", "labelPath", "paymentProvider", "paymentRef", "priceCents", "productCode", "publicToken", "qrPath", "recipientJson", "shipmentNo", "shippingProvider", "status", "updatedAt") SELECT "createdAt", "deliveryMode", "email", "errorMessage", "id", "labelPath", "paymentProvider", "paymentRef", "priceCents", "productCode", "publicToken", "qrPath", "recipientJson", "shipmentNo", "shippingProvider", "status", "updatedAt" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE UNIQUE INDEX "Order_publicToken_key" ON "Order"("publicToken");
CREATE UNIQUE INDEX "Order_shipmentNo_key" ON "Order"("shipmentNo");
CREATE INDEX "Order_email_idx" ON "Order"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
