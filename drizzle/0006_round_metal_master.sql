CREATE TABLE "game_content_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" text NOT NULL,
	"item_type" text NOT NULL,
	"item_key" text NOT NULL,
	"lang" text DEFAULT 'all' NOT NULL,
	"category" text,
	"difficulty" text,
	"payload" jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"times_served" integer DEFAULT 0 NOT NULL,
	"times_completed" integer DEFAULT 0 NOT NULL,
	"times_won" integer DEFAULT 0 NOT NULL,
	"total_turns" integer DEFAULT 0 NOT NULL,
	"total_score" double precision DEFAULT 0 NOT NULL,
	"extra_stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wordle_words" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lang" text NOT NULL,
	"word_length" integer NOT NULL,
	"word" text NOT NULL,
	"is_solution" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"times_served" integer DEFAULT 0 NOT NULL,
	"times_completed" integer DEFAULT 0 NOT NULL,
	"times_won" integer DEFAULT 0 NOT NULL,
	"total_turns" integer DEFAULT 0 NOT NULL,
	"extra_stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "uq_daily_challenges_date_game";--> statement-breakpoint
ALTER TABLE "daily_challenges" ADD COLUMN "lang" text DEFAULT 'it' NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_challenges" ADD COLUMN "pinned_item_keys" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_game_content_item" ON "game_content_items" USING btree ("game_id","item_type","item_key","lang");--> statement-breakpoint
CREATE INDEX "idx_game_content_least_played" ON "game_content_items" USING btree ("game_id","lang","is_active","times_served" asc);--> statement-breakpoint
CREATE INDEX "idx_game_content_game_type" ON "game_content_items" USING btree ("game_id","item_type","lang");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_wordle_words_lang_len_word" ON "wordle_words" USING btree ("lang","word_length","word");--> statement-breakpoint
CREATE INDEX "idx_wordle_words_solution_least_played" ON "wordle_words" USING btree ("lang","word_length","is_solution","is_active","times_served" asc);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_daily_challenges_date_game_lang" ON "daily_challenges" USING btree ("date_key","game_id","lang");