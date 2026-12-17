pub mod repositories;

use std::path::Path;

use rusqlite::Connection;

use crate::domain::Status;

#[derive(Debug, thiserror::Error)]
pub enum DBError {
    #[error(transparent)]
    Sql(#[from] rusqlite::Error),

    #[error("session not found with id {0}")]
    NotFound(i64),

    #[error("cannot {action} session {id}: current state is {current}")]
    InvalidState {
        id: i64,
        current: Status,
        action: &'static str,
    },

    #[error("{0}")]
    Conflict(String),
}

pub type Result<T> = std::result::Result<T, DBError>;

pub struct DB {
    conn: Connection,
}

impl DB {
    pub fn connect<P>(path: P) -> Result<Self>
    where
        P: AsRef<Path>,
    {
        let connection = rusqlite::Connection::open(&path)?;
        connection.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
        Ok(Self { conn: connection })
    }
}

impl DB {
    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    fn table_exists(&self, table: &str) -> Result<bool> {
        let exists: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
            rusqlite::params![table],
            |r| r.get(0),
        )?;
        Ok(exists > 0)
    }

    fn has_column(&self, table: &str, column: &str) -> Result<bool> {
        let mut stmt = self
            .conn
            .prepare(&format!("PRAGMA table_info({table})"))?;
        let cols = stmt.query_map([], |r| r.get::<_, String>(1))?;
        for col in cols {
            if col? == column {
                return Ok(true);
            }
        }
        Ok(false)
    }

    /// Older databases stored a plain `subject` column in `sessions` and had
    /// no generated `duration_seconds` in `session_segments`.
    /// Rebuild both tables into the schema in `initial_schema.sql`.
    fn migrate_legacy(&mut self) -> Result<()> {
        let old_sessions =
            self.table_exists("sessions")? && !self.has_column("sessions", "subject_id")?;
        let old_segments = self.table_exists("session_segments")?
            && !self.has_column("session_segments", "duration_seconds")?;
        if !old_sessions && !old_segments {
            return Ok(());
        }

        self.conn.execute_batch(
            r#"
PRAGMA foreign_keys = OFF;
BEGIN IMMEDIATE;

CREATE TABLE IF NOT EXISTS subjects (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL
);
"#,
        )?;

        if old_sessions {
            self.conn.execute_batch(
                r#"
INSERT OR IGNORE INTO subjects (name, created_at)
SELECT subject, MIN(created_at) FROM sessions
GROUP BY subject COLLATE NOCASE;

CREATE TABLE sessions_new (
  id          INTEGER PRIMARY KEY,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  name        TEXT NOT NULL,
  topic       TEXT,
  status      TEXT NOT NULL DEFAULT 'created'
              CHECK (status IN ('created','running','paused','ended')),
  created_at  TEXT NOT NULL,
  started_at  TEXT,
  ended_at    TEXT,
  updated_at  TEXT NOT NULL,
  CHECK (
    (status = 'created' AND started_at IS NULL     AND ended_at IS NULL) OR
    (status = 'running' AND started_at IS NOT NULL AND ended_at IS NULL) OR
    (status = 'paused'  AND started_at IS NOT NULL AND ended_at IS NULL) OR
    (status = 'ended'   AND started_at IS NOT NULL AND ended_at IS NOT NULL)
  )
);

INSERT INTO sessions_new
  (id, subject_id, name, topic, status, created_at, started_at, ended_at, updated_at)
SELECT o.id, sub.id, o.name, o.topic, o.status, o.created_at, o.started_at, o.ended_at,
       COALESCE(o.ended_at, o.started_at, o.created_at)
FROM sessions o
JOIN subjects sub ON sub.name = o.subject COLLATE NOCASE;
"#,
            )?;
        }

        if old_segments {
            self.conn.execute_batch(
                r#"
CREATE TABLE session_segments_new (
  id          INTEGER PRIMARY KEY,
  session_id  INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  started_at  TEXT NOT NULL,
  ended_at    TEXT,
  duration_seconds INTEGER GENERATED ALWAYS AS (
    CASE WHEN ended_at IS NOT NULL
         THEN CAST((julianday(ended_at) - julianday(started_at)) * 86400 AS INTEGER)
         ELSE NULL
    END
  ) STORED,
  CHECK (ended_at IS NULL OR julianday(ended_at) >= julianday(started_at))
);

INSERT INTO session_segments_new (id, session_id, started_at, ended_at)
SELECT id, session_id, started_at, ended_at FROM session_segments;
"#,
            )?;
        }

        if old_sessions {
            self.conn.execute_batch(
                "DROP TABLE sessions; ALTER TABLE sessions_new RENAME TO sessions;",
            )?;
        }
        if old_segments {
            self.conn.execute_batch(
                "DROP TABLE session_segments; ALTER TABLE session_segments_new RENAME TO session_segments;",
            )?;
        }

        let finish = self.conn.execute_batch("COMMIT; PRAGMA foreign_keys = ON;");
        if let Err(e) = finish {
            let _ = self.conn.execute_batch("ROLLBACK; PRAGMA foreign_keys = ON;");
            return Err(e.into());
        }
        Ok(())
    }

    pub fn init(&mut self) -> Result<()> {
        self.migrate_legacy()?;

        let sql = include_str!("./initial_schema.sql");
        self.conn.execute_batch(sql)?;

        Ok(())
    }

    pub fn disconnect(self) -> Result<()> {
        self.conn.close().map_err(|(_, e)| DBError::from(e))
    }
}
