PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS sessions (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  subject    TEXT NOT NULL,
  topic      TEXT,
  status     TEXT NOT NULL DEFAULT 'created'
             CHECK (status IN ('created','running','paused','ended')),
  created_at TEXT NOT NULL,
  started_at TEXT,      -- first time it entered 'running'; NULL until then
  ended_at   TEXT       -- set when it enters 'ended'; NULL otherwise
);

-- At most one session may be running at a time (paused ones are allowed
-- to coexist, but see the note on "only one active session" below).
CREATE UNIQUE INDEX IF NOT EXISTS one_running_session
  ON sessions(status) WHERE status = 'running';

CREATE TABLE IF NOT EXISTS session_segments (
  id         INTEGER PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at   TEXT        -- NULL while this segment is open
);

-- At most one open segment per session.
CREATE UNIQUE INDEX IF NOT EXISTS one_open_segment_per_session
  ON session_segments(session_id) WHERE ended_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_segments_session ON session_segments(session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status  ON sessions(status);
