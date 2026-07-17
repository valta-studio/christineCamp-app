CREATE TYPE "public"."ops_task_status" AS ENUM('open', 'resolved');--> statement-breakpoint
CREATE TABLE "ops_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"entity" text,
	"entity_id" text,
	"status" "ops_task_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" text
);
--> statement-breakpoint
ALTER TABLE "ops_tasks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ops_tasks" ADD CONSTRAINT "ops_tasks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ops_tasks_tenant_status_idx" ON "ops_tasks" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "ops_tasks_entity_idx" ON "ops_tasks" USING btree ("tenant_id","entity","entity_id");--> statement-breakpoint
CREATE POLICY "ops_tasks_tenant_isolation" ON "ops_tasks" AS PERMISSIVE FOR ALL TO "campreg_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);