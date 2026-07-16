CREATE TYPE "public"."booking_status" AS ENUM('expected', 'arrived', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."at_gender" AS ENUM('maennlich', 'weiblich', 'divers', 'inter', 'offen', 'keine_angabe');--> statement-breakpoint
CREATE TYPE "public"."report_method" AS ENUM('ws', 'unl');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('pending', 'exported', 'submitted', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."retention_status" AS ENUM('scheduled', 'done');--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"label" text NOT NULL,
	"arrival_date" date NOT NULL,
	"departure_date" date,
	"status" "booking_status" DEFAULT 'expected' NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "co_travelers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"name" text NOT NULL,
	"birth_date" date NOT NULL
);
--> statement-breakpoint
ALTER TABLE "co_travelers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "guests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"booking_id" uuid,
	"mrz_raw" text,
	"document_type" text NOT NULL,
	"document_number" text NOT NULL,
	"issuing_state" text,
	"nationality" text NOT NULL,
	"last_name" text NOT NULL,
	"first_name" text NOT NULL,
	"birth_date" date NOT NULL,
	"gender" "at_gender",
	"address_street" text,
	"address_city" text,
	"address_postal_code" text,
	"address_country" text,
	"arrival_date" date NOT NULL,
	"departure_date" date,
	"actual_departure_date" date,
	"visa_number" text,
	"purpose_code" text,
	"signature_object_key" text,
	"meldezettel_required" boolean DEFAULT false NOT NULL,
	"arrival_at" timestamp with time zone DEFAULT now() NOT NULL,
	"registered_at" timestamp with time zone,
	"checked_out_at" timestamp with time zone,
	"confirmed_despite_checksum" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "police_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"method" "report_method" NOT NULL,
	"status" "report_status" DEFAULT 'pending' NOT NULL,
	"payload_ref" text,
	"reported_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "police_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "retention_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"delete_after" date NOT NULL,
	"status" "retention_status" DEFAULT 'scheduled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "retention_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tax_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"amount_cents" integer,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tax_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "co_travelers" ADD CONSTRAINT "co_travelers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "co_travelers" ADD CONSTRAINT "co_travelers_guest_id_guests_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "police_reports" ADD CONSTRAINT "police_reports_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "police_reports" ADD CONSTRAINT "police_reports_guest_id_guests_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retention_jobs" ADD CONSTRAINT "retention_jobs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_records" ADD CONSTRAINT "tax_records_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_records" ADD CONSTRAINT "tax_records_guest_id_guests_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_tenant_arrival_idx" ON "bookings" USING btree ("tenant_id","arrival_date");--> statement-breakpoint
CREATE INDEX "co_travelers_guest_idx" ON "co_travelers" USING btree ("guest_id");--> statement-breakpoint
CREATE INDEX "guests_tenant_arrival_idx" ON "guests" USING btree ("tenant_id","arrival_date");--> statement-breakpoint
CREATE INDEX "guests_tenant_registered_idx" ON "guests" USING btree ("tenant_id","registered_at");--> statement-breakpoint
CREATE INDEX "police_reports_tenant_status_idx" ON "police_reports" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "retention_jobs_due_idx" ON "retention_jobs" USING btree ("delete_after","status");--> statement-breakpoint
CREATE POLICY "bookings_tenant_isolation" ON "bookings" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "co_travelers_tenant_isolation" ON "co_travelers" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "guests_tenant_isolation" ON "guests" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "police_reports_tenant_isolation" ON "police_reports" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "retention_jobs_tenant_isolation" ON "retention_jobs" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tax_records_tenant_isolation" ON "tax_records" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);