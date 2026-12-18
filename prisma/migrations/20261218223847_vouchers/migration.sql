-- AlterTable
ALTER TABLE "Order" ADD COLUMN "creditCode" TEXT;
ALTER TABLE "Order" ADD COLUMN "voucherCode" TEXT;

-- CreateTable
CREATE TABLE "Voucher" (
    "codeHash" TEXT NOT NULL PRIMARY KEY,
    "balanceCents" INTEGER NOT NULL,
    "createdDay" DATETIME NOT NULL
);
