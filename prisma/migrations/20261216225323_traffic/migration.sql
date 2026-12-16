-- CreateTable
CREATE TABLE "TrafficHour" (
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "hour" DATETIME NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY ("kind", "key", "hour")
);

-- CreateIndex
CREATE INDEX "TrafficHour_hour_idx" ON "TrafficHour"("hour");
