-- connection-level pragmas (must run on EVERY connection open)
PRAGMA foreign_keys = ON;
-- persistent, runs once at DB creation (harmless to repeat)
PRAGMA journal_mode = WAL;

-- 1. Subjects (reference table — one row per canonical subject)
CREATE TABLE IF NOT EXISTS subjects (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL
);

-- COLLATE NOCASE + unique index: "Rust" and "rust" are the same subject.
CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_name ON subjects(name);

-- 2. Sessions (logical study unit; time lives in segments)
CREATE TABLE IF NOT EXISTS sessions (
  id          INTEGER PRIMARY KEY,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  name        TEXT NOT NULL,                 -- free-form label, e.g. "Tue morning"
  topic       TEXT,                          -- free-form within subject
  status      TEXT NOT NULL DEFAULT 'created'
              CHECK (status IN ('created','running','paused','ended')),
  created_at  TEXT NOT NULL,
  started_at  TEXT,                          -- first entry to 'running'
  ended_at    TEXT,                          -- entry to 'ended'
  updated_at  TEXT NOT NULL,                 -- last mutation

  -- Status/column consistency: running/paused/ended must have started_at;
  -- ended must have ended_at; created must not have either.
  CHECK (
    (status = 'created' AND started_at IS NULL     AND ended_at IS NULL) OR
    (status = 'running' AND started_at IS NOT NULL AND ended_at IS NULL) OR
    (status = 'paused'  AND started_at IS NOT NULL AND ended_at IS NULL) OR
    (status = 'ended'   AND started_at IS NOT NULL AND ended_at IS NOT NULL)
  )
);

-- At most one running session at a time (partial unique index).
CREATE UNIQUE INDEX IF NOT EXISTS one_running_session
  ON sessions(status) WHERE status = 'running';

-- 3. Segments (focused intervals; pauses are gaps between them)
CREATE TABLE IF NOT EXISTS session_segments (
  id          INTEGER PRIMARY KEY,
  session_id  INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  started_at  TEXT NOT NULL,
  ended_at    TEXT,                          -- NULL while this segment is open

  -- Materialized duration for closed segments; NULL for open ones.
  -- Generated column: SQLite computes it, cannot drift, is indexable.
  duration_seconds INTEGER GENERATED ALWAYS AS (
    CASE WHEN ended_at IS NOT NULL
         THEN CAST((julianday(ended_at) - julianday(started_at)) * 86400 AS INTEGER)
         ELSE NULL
    END
  ) STORED,

  -- Sanity: an open segment must have no duration; closed must be non-negative.
  CHECK (ended_at IS NULL OR julianday(ended_at) >= julianday(started_at))
);

-- At most one open segment per session.
CREATE UNIQUE INDEX IF NOT EXISTS one_open_segment_per_session
  ON session_segments(session_id) WHERE ended_at IS NULL;

-- 4. Indexes for the queries you'll actually run
CREATE INDEX IF NOT EXISTS idx_sessions_started    ON sessions(COALESCE(started_at, created_at));
CREATE INDEX IF NOT EXISTS idx_sessions_status     ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_sessions_subject    ON sessions(subject_id);
CREATE INDEX IF NOT EXISTS idx_segments_session    ON session_segments(session_id);
CREATE INDEX IF NOT EXISTS idx_segments_started    ON session_segments(started_at);
CREATE INDEX IF NOT EXISTS idx_segments_ended_open ON session_segments(session_id) WHERE ended_at IS NULL;
