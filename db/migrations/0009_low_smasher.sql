ALTER TABLE "bookings" ADD COLUMN "reservation_number" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "booking_seq" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_tenant_reservation_number_idx" ON "bookings" USING btree ("tenant_id","reservation_number");