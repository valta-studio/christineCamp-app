ALTER TYPE "public"."report_method" ADD VALUE 'manual';--> statement-breakpoint
CREATE TABLE "sent_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sent_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sent_alerts" ADD CONSTRAINT "sent_alerts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sent_alerts_once_idx" ON "sent_alerts" USING btree ("tenant_id","kind","entity_id");--> statement-breakpoint
CREATE POLICY "sent_alerts_tenant_isolation" ON "sent_alerts" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);