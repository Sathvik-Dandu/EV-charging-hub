-- Peak-hour prices and idle fee.
-- Each station price now has a normal price and a peak price per kWh.
-- Invoices split energy into normal and peak kWh and add an idle fee.
-- Existing data is kept: the peak price starts equal to the normal price.

-- 1. Prices: add the peak price, starting at the current normal price
ALTER TABLE "Price" ADD COLUMN "peakPricePerKwh" DOUBLE PRECISION;
UPDATE "Price" SET "peakPricePerKwh" = "pricePerKwh";
ALTER TABLE "Price" ALTER COLUMN "peakPricePerKwh" SET NOT NULL;

-- 2. Sessions: minutes the car stayed plugged in after the battery was full
ALTER TABLE "ChargingSession" ADD COLUMN "idleMinutes" INTEGER NOT NULL DEFAULT 0;

-- 3. Invoices: normal/peak split and idle fee
ALTER TABLE "Invoice" ADD COLUMN "peakPricePerKwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "normalKwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "peakKwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "peakCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "idleMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "idleFee" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Old invoices were billed entirely at the normal price
UPDATE "Invoice" i
SET "normalKwh" = s."energyKwh", "peakPricePerKwh" = i."pricePerKwh"
FROM "ChargingSession" s
WHERE s."id" = i."sessionId";
