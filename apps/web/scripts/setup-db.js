import { pool, query, backfillMissingUsernames } from "../lib/db.js";
import { collapseCountryStatsLevels } from "./collapse-country-stats-levels.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_scores (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  region TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'F1',
  score INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, mode, region, level)
);

CREATE INDEX IF NOT EXISTS game_scores_user_id_idx ON game_scores (user_id);

CREATE TABLE IF NOT EXISTS country_stats (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  level TEXT NOT NULL,
  first_try_correct INT NOT NULL DEFAULT 0,
  second_try_correct INT NOT NULL DEFAULT 0,
  needed_reveal INT NOT NULL DEFAULT 0,
  incorrect INT NOT NULL DEFAULT 0,
  response_time_ms_sum BIGINT NOT NULL DEFAULT 0,
  response_time_count INT NOT NULL DEFAULT 0,
  mastery_score REAL NOT NULL DEFAULT 0,
  fast_streak INT NOT NULL DEFAULT 0,
  speed_baseline_ms INT,
  graduated BOOLEAN NOT NULL DEFAULT false,
  last_attempt_at TIMESTAMPTZ,
  last_outcome TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS country_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  level TEXT NOT NULL,
  game_type TEXT NOT NULL,
  outcome TEXT NOT NULL,
  response_time_ms INT,
  question_tier TEXT,
  predicted_success REAL,
  question_type_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS country_attempts_user_lookup_idx
  ON country_attempts (user_id, country_id, mode, level, created_at DESC);

-- deprecated — superseded by per-country EMA tier selection.
-- Learn adaptive challenge level per user × mode × region. Do not drop;
-- application code no longer reads or writes this table on the live path.
CREATE TABLE IF NOT EXISTS learn_challenge (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  region TEXT NOT NULL,
  working_tier SMALLINT NOT NULL DEFAULT 4,
  momentum SMALLINT NOT NULL DEFAULT 0,
  recent_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, mode, region)
);

-- Learn mode: which country facts a user has already been shown (post-answer
-- fact modal / side panel). Fact identified by its index in the country's
-- facts[] array in data/countries.json (order is stable).
CREATE TABLE IF NOT EXISTS facts_seen (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_id TEXT NOT NULL,
  fact_index INT NOT NULL,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, country_id, fact_index)
);

CREATE INDEX IF NOT EXISTS facts_seen_user_country_idx
  ON facts_seen (user_id, country_id);

CREATE TABLE IF NOT EXISTS practice_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  practiced_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, practiced_at)
);

CREATE INDEX IF NOT EXISTS practice_sessions_user_lookup_idx
  ON practice_sessions (user_id, practiced_at DESC);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  type TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_tokens_lookup_idx
  ON auth_tokens (token_hash, type);

CREATE INDEX IF NOT EXISTS auth_tokens_user_type_idx
  ON auth_tokens (user_id, type, created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limit_events (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS rate_limit_events_key_idx
  ON rate_limit_events (key, created_at DESC);

CREATE TABLE IF NOT EXISTS user_friends (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

CREATE INDEX IF NOT EXISTS user_friends_user_id_idx ON user_friends (user_id);
CREATE INDEX IF NOT EXISTS user_friends_friend_id_idx ON user_friends (friend_id);
`;

const MIGRATIONS = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
UPDATE users SET email_verified_at = created_at
WHERE email_verified_at IS NULL AND created_at < TIMESTAMPTZ '2025-06-22T00:00:00Z';

ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_idx ON users (username);

ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS mastery_score REAL NOT NULL DEFAULT 0;
ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS fast_streak INT NOT NULL DEFAULT 0;
ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS speed_baseline_ms INT;
ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS graduated BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;
ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS last_outcome TEXT;
ALTER TABLE country_stats ADD COLUMN IF NOT EXISTS incorrect INT NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_type TEXT NOT NULL DEFAULT 'color';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_color TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_flag TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_image TEXT;

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_type TEXT NOT NULL DEFAULT 'color';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_color TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_flag TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_image TEXT;

ALTER TABLE users ADD COLUMN IF NOT EXISTS game_tour_completed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS friend_requests (
  id TEXT PRIMARY KEY,
  from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  UNIQUE (from_user_id, to_user_id),
  CHECK (from_user_id <> to_user_id)
);

CREATE INDEX IF NOT EXISTS friend_requests_to_user_pending_idx
  ON friend_requests (to_user_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS friend_requests_from_user_pending_idx
  ON friend_requests (from_user_id, created_at DESC)
  WHERE status = 'pending';

ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile_token_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile_token_expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS users_mobile_token_idx
  ON users (mobile_token_hash)
  WHERE mobile_token_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS push_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, platform)
);
CREATE INDEX IF NOT EXISTS push_tokens_user_idx
  ON push_tokens (user_id);

ALTER TABLE push_tokens
  ADD COLUMN IF NOT EXISTS last_overtake_notified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_notified_streak INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_notified_worldly REAL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS streak_reminder_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_milestone_notified INTEGER DEFAULT 0;

ALTER TABLE country_attempts ADD COLUMN IF NOT EXISTS question_tier TEXT;
ALTER TABLE country_attempts ADD COLUMN IF NOT EXISTS predicted_success REAL;
ALTER TABLE country_attempts ADD COLUMN IF NOT EXISTS question_type_id TEXT;

-- deprecated — superseded by per-country EMA tier selection.
CREATE TABLE IF NOT EXISTS learn_challenge (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  region TEXT NOT NULL,
  working_tier SMALLINT NOT NULL DEFAULT 4,
  momentum SMALLINT NOT NULL DEFAULT 0,
  recent_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, mode, region)
);

-- Domain-level Learn mastery. Legacy rows stay skill_domain = 'general'.
ALTER TABLE country_stats
  ADD COLUMN IF NOT EXISTS skill_domain TEXT NOT NULL DEFAULT 'general';

-- Convert the old 4-column unique so domain rows can coexist (legacy DBs).
-- The live unique is rebuilt after collapsing level out of the key
-- (see collapse-country-stats-levels.js).
ALTER TABLE country_stats
  DROP CONSTRAINT IF EXISTS country_stats_user_id_country_id_mode_level_key;

-- Global session counter on users.
-- Increments every time any session
-- completes regardless of mode or region.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS total_sessions
    INTEGER NOT NULL DEFAULT 0;

-- Recency tracking on country_stats.
-- last_correct_at / last_correct_session are new.
-- last_outcome already existed (skip recreate).
ALTER TABLE country_stats
  ADD COLUMN IF NOT EXISTS last_correct_at
    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_correct_session
    INTEGER;

-- Index for efficient session building queries
-- that filter by last_correct_session. Recreated without level after collapse.
CREATE INDEX IF NOT EXISTS
  country_stats_recency_idx
  ON country_stats (user_id, mode,
    last_correct_session)
  WHERE last_correct_session IS NOT NULL;

-- Photo-derived "have you been there" layer. Fully independent from
-- country_stats / mastery — never read by the EMA or Worldly-score pipeline.
CREATE TABLE IF NOT EXISTS visited_countries (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  country_id     TEXT NOT NULL,
  source         TEXT NOT NULL CHECK (source IN ('photo', 'manual')),
  first_seen     DATE,
  evidence_count INT NOT NULL DEFAULT 1,
  confirmed      BOOLEAN NOT NULL DEFAULT false,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, country_id)
);

CREATE INDEX IF NOT EXISTS visited_countries_user_idx
  ON visited_countries (user_id);

-- Stripe subscription (single tier) + client-reported IANA timezone used to
-- compute the user's local calendar day for the free Learn quota.
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_current_period_end TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone TEXT;

-- Complimentary Learn+ (granted by hand, no Stripe involved). Unlimited Learn
-- while in the future; NULL = none. Use a far-future date for "forever".
-- Grant/revoke with: npm run comp -- <email> <YYYY-MM-DD | forever | revoke>
ALTER TABLE users ADD COLUMN IF NOT EXISTS comp_access_until TIMESTAMPTZ;

-- Webhooks look users up by customer id; one Stripe customer per user.
CREATE UNIQUE INDEX IF NOT EXISTS users_stripe_customer_id_idx
  ON users (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

-- Learn sessions started per user per LOCAL calendar day (free-tier quota).
CREATE TABLE IF NOT EXISTS daily_learn_usage (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date    DATE NOT NULL,   -- the user's LOCAL calendar date, not UTC
  session_count INT NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, usage_date)
);
`;

// Convert numeric levels (1-4) to section codes. Idempotent: already-converted
// codes fall through the CASE unchanged via level::text.
const LEVEL_CASE = `CASE level::text
  WHEN '1' THEN 'F1'
  WHEN '2' THEN 'F2'
  WHEN '3' THEN 'N1'
  WHEN '4' THEN 'N2'
  ELSE level::text
END`;

const LEVEL_MIGRATIONS = `
ALTER TABLE game_scores ALTER COLUMN level DROP DEFAULT;
ALTER TABLE game_scores ALTER COLUMN level TYPE TEXT USING (${LEVEL_CASE});
ALTER TABLE game_scores ALTER COLUMN level SET DEFAULT 'F1';
ALTER TABLE country_stats ALTER COLUMN level TYPE TEXT USING (${LEVEL_CASE});
ALTER TABLE country_attempts ALTER COLUMN level TYPE TEXT USING (${LEVEL_CASE});
`;

async function main() {
  if (!pool) {
    console.error("DATABASE_URL is not set. Add it to your .env file first.");
    process.exit(1);
  }

  await query(SCHEMA);
  await query(MIGRATIONS);
  await query(LEVEL_MIGRATIONS);
  const collapse = await collapseCountryStatsLevels();
  if (collapse.deleteCount > 0) {
    console.log(
      `Collapsed country_stats levels: ${collapse.totalRows} → ${collapse.groupCount} rows` +
        (collapse.backupTable ? ` (backup ${collapse.backupTable})` : "")
    );
  }
  const backfilled = await backfillMissingUsernames();
  if (backfilled > 0) {
    console.log(`Backfilled usernames for ${backfilled} user(s).`);
  }
  console.log("Database tables are ready.");
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
