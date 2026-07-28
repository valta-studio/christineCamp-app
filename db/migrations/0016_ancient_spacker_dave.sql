-- carry the legacy head-count into the new structured party fields: the old
-- party_size counted people, so it maps to adults (children/pets stay unknown)
UPDATE "bookings" SET "adults" = "party_size" WHERE "party_size" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" DROP COLUMN "party_size";
