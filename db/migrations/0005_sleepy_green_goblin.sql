ALTER TABLE "bookings" ADD COLUMN "checkin_token_hash" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_checkin_token_hash_unique" UNIQUE("checkin_token_hash");