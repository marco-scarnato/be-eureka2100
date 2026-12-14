CREATE TABLE "daily_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date_key" text NOT NULL,
	"game_id" text NOT NULL,
	"challenge_number" integer NOT NULL,
	"seed" text NOT NULL,
	"override_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "survey_answer_buckets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" text NOT NULL,
	"canonical_key" text NOT NULL,
	"display_label" text NOT NULL,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"votes_count" integer DEFAULT 1 NOT NULL,
	"gameplay_votes" integer DEFAULT 0 NOT NULL,
	"postgame_votes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_daily_challenges_date_game" ON "daily_challenges" USING btree ("date_key","game_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_survey_question_canonical" ON "survey_answer_buckets" USING btree ("question_id","canonical_key");--> statement-breakpoint
CREATE INDEX "idx_survey_question_votes" ON "survey_answer_buckets" USING btree ("question_id","votes_count" desc);