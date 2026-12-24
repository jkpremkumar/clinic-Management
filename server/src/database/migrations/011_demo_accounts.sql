-- Free demo accounts: anyone can sign in with Google (through Clerk) and gets their own demo clinic.
-- A demo clinic is limited (see config: patients, reference books, AI questions) and ends after a few days.
-- Clinics created by us for paying clients stay on the 'full' plan.
ALTER TABLE clinics
  ADD COLUMN plan text NOT NULL DEFAULT 'full' CHECK (plan IN ('full', 'demo')),
  ADD COLUMN demo_expires_at timestamptz,
  ADD COLUMN ai_questions_used int NOT NULL DEFAULT 0;

-- The Clerk account a user signed in with (Google); demo users have no password.
ALTER TABLE users ADD COLUMN clerk_user_id text UNIQUE;
