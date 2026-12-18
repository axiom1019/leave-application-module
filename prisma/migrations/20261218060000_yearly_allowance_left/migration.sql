-- Days of that year's SPL, forced leave and wellness allowance left on the leave card date (HR's summary).
ALTER TABLE "leave_credits" ADD COLUMN "spl_left" DECIMAL(5,3),
ADD COLUMN "fl_left" DECIMAL(5,3),
ADD COLUMN "wellness_left" DECIMAL(5,3);
