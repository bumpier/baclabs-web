-- CreateTable
CREATE TABLE "AdSpend" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "brand" TEXT NOT NULL DEFAULT 'baclab',
    "from_day" TEXT NOT NULL,
    "to_day" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "actor" TEXT NOT NULL DEFAULT '',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "AdSpend_to_day_idx" ON "AdSpend"("to_day");
