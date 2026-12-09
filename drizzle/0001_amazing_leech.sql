ALTER TABLE "users" ADD COLUMN "privacy_accepted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "privacy_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "privacy_version" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "marketing_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "marketing_opt_in_updated_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "idx_users_marketing_opt_in" ON "users" USING btree ("marketing_opt_in","email_verified");