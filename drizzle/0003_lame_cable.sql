CREATE TABLE "game_play_stats" (
	"game_id" text PRIMARY KEY NOT NULL,
	"plays_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
