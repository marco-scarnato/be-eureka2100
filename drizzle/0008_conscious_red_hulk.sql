CREATE TABLE "achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"category" text NOT NULL,
	"tier" text DEFAULT 'bronze' NOT NULL,
	"points" integer DEFAULT 10 NOT NULL,
	"game_id" text,
	"mode" text,
	"rule_type" text NOT NULL,
	"threshold" double precision DEFAULT 1 NOT NULL,
	"title_it" text NOT NULL,
	"title_en" text NOT NULL,
	"description_it" text NOT NULL,
	"description_en" text NOT NULL,
	"icon_key" text DEFAULT 'trophy' NOT NULL,
	"reward_avatar_id" text,
	"is_secret" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "avatars" (
	"slug" text PRIMARY KEY NOT NULL,
	"name_it" text NOT NULL,
	"name_en" text NOT NULL,
	"stereotype_it" text NOT NULL,
	"stereotype_en" text NOT NULL,
	"asset_path" text NOT NULL,
	"accent_color" text DEFAULT '#38bdf8' NOT NULL,
	"unlock_achievement_slug" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"achievement_id" uuid NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"progress_snapshot" double precision,
	"granted_by_admin_id" text
);
--> statement-breakpoint
CREATE TABLE "user_activity_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"date_key" text NOT NULL,
	"games_played" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"daily_games_completed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"matches_count" integer DEFAULT 0 NOT NULL,
	"has_any_game" boolean DEFAULT true NOT NULL,
	"has_all_dailies" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_streaks" (
	"user_id" text PRIMARY KEY NOT NULL,
	"any_game_current_streak" integer DEFAULT 0 NOT NULL,
	"any_game_best_streak" integer DEFAULT 0 NOT NULL,
	"any_game_last_date_key" text,
	"all_dailies_current_streak" integer DEFAULT 0 NOT NULL,
	"all_dailies_best_streak" integer DEFAULT 0 NOT NULL,
	"all_dailies_last_date_key" text,
	"total_active_days" integer DEFAULT 0 NOT NULL,
	"total_daily_sweeps" integer DEFAULT 0 NOT NULL,
	"total_matches_completed" integer DEFAULT 0 NOT NULL,
	"retroactive_synced_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "profile_public" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "pinned_achievement_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_achievement_id_achievements_id_fk" FOREIGN KEY ("achievement_id") REFERENCES "public"."achievements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_activity_days" ADD CONSTRAINT "user_activity_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_streaks" ADD CONSTRAINT "user_streaks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_achievements_slug" ON "achievements" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_achievements_active_cat_sort" ON "achievements" USING btree ("is_active","category","sort_order");--> statement-breakpoint
CREATE INDEX "idx_achievements_game_mode" ON "achievements" USING btree ("game_id","mode");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_achievements_user_ach" ON "user_achievements" USING btree ("user_id","achievement_id");--> statement-breakpoint
CREATE INDEX "idx_user_achievements_user_unlocked" ON "user_achievements" USING btree ("user_id","unlocked_at" desc);--> statement-breakpoint
CREATE INDEX "idx_user_achievements_ach" ON "user_achievements" USING btree ("achievement_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_activity_days_user_date" ON "user_activity_days" USING btree ("user_id","date_key");--> statement-breakpoint
CREATE INDEX "idx_user_activity_days_user_date_desc" ON "user_activity_days" USING btree ("user_id","date_key" desc);