-- CreateTable
CREATE TABLE "PastSale" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "brand" TEXT NOT NULL DEFAULT 'baclab',
    "email" TEXT NOT NULL,
    "paid_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "PastSale_email_idx" ON "PastSale"("email");
