CREATE TABLE "check_ins" (
	"member_id" uuid,
	"owner_id" text NOT NULL,
	"day" date,
	"time" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "check_ins_pkey" PRIMARY KEY("member_id","day")
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"whatsapp_opt_in" boolean DEFAULT false NOT NULL,
	"plan" text NOT NULL,
	"fee" integer NOT NULL,
	"due_on" date NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"member_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"amount" integer NOT NULL,
	"method" text NOT NULL,
	"day" date NOT NULL,
	"period_due_on" date NOT NULL,
	"next_due_on" date NOT NULL,
	"time" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"owner_id" text PRIMARY KEY,
	"gym_name" text DEFAULT 'Ironform Gym' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"payment_link" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX "check_ins_owner_day_idx" ON "check_ins" ("owner_id","day");--> statement-breakpoint
CREATE INDEX "members_owner_idx" ON "members" ("owner_id");--> statement-breakpoint
CREATE INDEX "payments_owner_day_idx" ON "payments" ("owner_id","day");--> statement-breakpoint
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");