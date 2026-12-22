ALTER TABLE "Product" ADD COLUMN "imageUrl" TEXT;
CREATE INDEX "Product_status_name_idx" ON "Product"("status", "name");
CREATE INDEX "Product_currentStock_minimumStock_idx" ON "Product"("currentStock", "minimumStock");
