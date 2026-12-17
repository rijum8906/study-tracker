use chrono::{DateTime, Utc};
use rusqlite::{Connection, OptionalExtension, params};

use crate::{
    db::{DBError, Result},
    domain::{Segment, Session, Status},
};

// ---------- helpers ----------

fn now_rfc(t: DateTime<Utc>) -> String {
    t.to_rfc3339()
}

fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

fn row_to_session(r: &rusqlite::Row) -> rusqlite::Result<Session> {
    Ok(Session {
        id: r.get(0)?,
        name: r.get(1)?,
        subject: r.get(2)?,
        topic: r.get(3)?,
        status: Status::parse(&r.get::<_, String>(4)?).unwrap_or(Status::Created),
        created_at: parse_dt(&r.get::<_, String>(5)?),
        started_at: r.get::<_, Option<String>>(6)?.map(|s| parse_dt(&s)),
        ended_at: r.get::<_, Option<String>>(7)?.map(|s| parse_dt(&s)),
    })
}

const SELECT_COLS: &str = "id, name, subject, topic, status, created_at, started_at, ended_at";

// ---------- CRUD ----------

/// Create a new session in `created` state.
pub fn insert(
    conn: &Connection,
    name: impl AsRef<str>,
    subject: impl AsRef<str>,
    topic: Option<impl AsRef<str>>,
    created_at: DateTime<Utc>,
) -> Result<i64> {
    let name = name.as_ref().trim();
    let subject = subject.as_ref().trim();
    if name.is_empty() {
        return Err(DBError::Conflict("name is empty".into()));
    }
    if subject.is_empty() {
        return Err(DBError::Conflict("subject is empty".into()));
    }
    let topic = topic
        .as_ref()
        .map(|t| t.as_ref().trim())
        .filter(|t| !t.is_empty());

    conn.execute(
        "INSERT INTO sessions (name, subject, topic, status, created_at)
         VALUES (?1, ?2, ?3, 'created', ?4)",
        params![name, subject, topic, now_rfc(created_at)],
    )?;
    Ok(conn.last_insert_rowid())
}

/// Fetch one session by id.
pub fn find_by_id(conn: &Connection, id: i64) -> Result<Option<Session>> {
    Ok(conn
        .query_row(
            &format!("SELECT {SELECT_COLS} FROM sessions WHERE id = ?1"),
            params![id],
            row_to_session,
        )
        .optional()?)
}

/// Fetch the single running session, if any.
pub fn find_running(conn: &Connection) -> Result<Option<Session>> {
    Ok(conn
        .query_row(
            &format!("SELECT {SELECT_COLS} FROM sessions WHERE status = 'running' LIMIT 1"),
            [],
            row_to_session,
        )
        .optional()?)
}

/// Fetch the current active session (running preferred, else most recent paused).
pub fn find_active(conn: &Connection) -> Result<Option<Session>> {
    Ok(conn
        .query_row(
            &format!(
                "SELECT {SELECT_COLS} FROM sessions
             WHERE status IN ('running','paused')
             ORDER BY (status = 'running') DESC, started_at DESC
             LIMIT 1"
            ),
            [],
            row_to_session,
        )
        .optional()?)
}

/// Sessions whose `started_at` is strictly after `after`, newest first.
/// Cursor-pagination friendly: pass the last seen `started_at`.
pub fn find_many_after(
    conn: &Connection,
    after: DateTime<Utc>,
    limit: u32,
) -> Result<Vec<Session>> {
    let limit = limit.clamp(1, 1000) as i64;
    let mut stmt = conn.prepare(&format!(
        "SELECT {SELECT_COLS} FROM sessions
         WHERE started_at IS NOT NULL AND started_at > ?1
         ORDER BY started_at DESC
         LIMIT ?2"
    ))?;
    let rows = stmt.query_map(params![now_rfc(after), limit], row_to_session)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// Sessions whose `started_at` is strictly before `before`, newest first.
pub fn find_many_before(
    conn: &Connection,
    before: DateTime<Utc>,
    limit: u32,
) -> Result<Vec<Session>> {
    let limit = limit.clamp(1, 1000) as i64;
    let mut stmt = conn.prepare(&format!(
        "SELECT {SELECT_COLS} FROM sessions
         WHERE started_at IS NOT NULL AND started_at < ?1
         ORDER BY started_at DESC
         LIMIT ?2"
    ))?;
    let rows = stmt.query_map(params![now_rfc(before), limit], row_to_session)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// Most recent N sessions regardless of status, newest first.
pub fn find_recent(conn: &Connection, limit: u32) -> Result<Vec<Session>> {
    let limit = limit.clamp(1, 1000) as i64;
    let mut stmt = conn.prepare(&format!(
        "SELECT {SELECT_COLS} FROM sessions
         ORDER BY COALESCE(started_at, created_at) DESC
         LIMIT ?1"
    ))?;
    let rows = stmt.query_map(params![limit], row_to_session)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// List sessions with an optional status filter.
pub fn find_by_status(
    conn: &Connection,
    status: Option<Status>,
    limit: u32,
) -> Result<Vec<Session>> {
    let limit = limit.clamp(1, 1000) as i64;
    match status {
        Some(st) => {
            let mut stmt = conn.prepare(&format!(
                "SELECT {SELECT_COLS} FROM sessions WHERE status = ?1
                 ORDER BY COALESCE(started_at, created_at) DESC LIMIT ?2"
            ))?;
            let rows = stmt.query_map(params![st.as_str(), limit], row_to_session)?;
            Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
        }
        None => find_recent(conn, limit as u32),
    }
}

/// Search by subject (exact) within an optional time window.
pub fn find_by_subject_since(
    conn: &Connection,
    subject: &str,
    since: DateTime<Utc>,
    limit: u32,
) -> Result<Vec<Session>> {
    let limit = limit.clamp(1, 1000) as i64;
    let mut stmt = conn.prepare(&format!(
        "SELECT {SELECT_COLS} FROM sessions
         WHERE subject = ?1 AND COALESCE(started_at, created_at) >= ?2
         ORDER BY COALESCE(started_at, created_at) DESC LIMIT ?3"
    ))?;
    let rows = stmt.query_map(params![subject, now_rfc(since), limit], row_to_session)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// List sessions with optional status and time-range filters.
/// `since` is inclusive, `before` is exclusive; both compare against
/// `COALESCE(started_at, created_at)`.
pub fn list(
    conn: &Connection,
    status: Option<Status>,
    since: Option<DateTime<Utc>>,
    before: Option<DateTime<Utc>>,
    limit: u32,
) -> Result<Vec<Session>> {
    let limit = limit.clamp(1, 1000) as i64;
    let status_s = status.map(|s| s.as_str().to_string());
    let since_s = since.map(now_rfc);
    let before_s = before.map(now_rfc);
    let mut stmt = conn.prepare(&format!(
        "SELECT {SELECT_COLS} FROM sessions
         WHERE (?1 IS NULL OR status = ?1)
           AND (?2 IS NULL OR COALESCE(started_at, created_at) >= ?2)
           AND (?3 IS NULL OR COALESCE(started_at, created_at) < ?3)
         ORDER BY COALESCE(started_at, created_at) DESC
         LIMIT ?4"
    ))?;
    let rows = stmt.query_map(params![status_s, since_s, before_s, limit], row_to_session)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

// ---------- segments ----------

fn row_to_segment(r: &rusqlite::Row) -> rusqlite::Result<Segment> {
    Ok(Segment {
        id: r.get(0)?,
        session_id: r.get(1)?,
        started_at: parse_dt(&r.get::<_, String>(2)?),
        ended_at: r.get::<_, Option<String>>(3)?.map(|s| parse_dt(&s)),
    })
}

/// All segments for a session, oldest first.
pub fn segments_for_session(conn: &Connection, session_id: i64) -> Result<Vec<Segment>> {
    let mut stmt = conn.prepare(
        "SELECT id, session_id, started_at, ended_at FROM session_segments
         WHERE session_id = ?1 ORDER BY started_at ASC, id ASC",
    )?;
    let rows = stmt.query_map(params![session_id], row_to_segment)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

// ---------- state transitions ----------

fn require_transition(
    conn: &Connection,
    id: i64,
    allowed: &[Status],
    action: &'static str,
) -> Result<Session> {
    let s = find_by_id(conn, id)?.ok_or(DBError::NotFound(id))?;
    if !allowed.contains(&s.status) {
        return Err(DBError::InvalidState {
            id,
            current: s.status,
            action,
        });
    }
    Ok(s)
}

/// created → running. Opens the first segment.
pub fn start_session(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<()> {
    let _ = require_transition(conn, id, &[Status::Created], "start")?;
    if find_running(conn)?.is_some() {
        return Err(DBError::Conflict(
            "another session is already running".into(),
        ));
    }
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE sessions SET status='running', started_at=?1 WHERE id=?2",
        params![now_rfc(now), id],
    )?;
    tx.execute(
        "INSERT INTO session_segments (session_id, started_at) VALUES (?1, ?2)",
        params![id, now_rfc(now)],
    )?;
    tx.commit()?;
    Ok(())
}

/// running → paused. Closes the open segment.
pub fn pause_session(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<()> {
    let _ = require_transition(conn, id, &[Status::Running], "pause")?;
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE sessions SET status='paused' WHERE id=?1",
        params![id],
    )?;
    tx.execute(
        "UPDATE session_segments SET ended_at=?1
         WHERE session_id=?2 AND ended_at IS NULL",
        params![now_rfc(now), id],
    )?;
    tx.commit()?;
    Ok(())
}

/// paused → running. Opens a new segment.
pub fn resume_session(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<()> {
    let _ = require_transition(conn, id, &[Status::Paused], "resume")?;
    if find_running(conn)?.is_some() {
        return Err(DBError::Conflict(
            "another session is already running".into(),
        ));
    }
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE sessions SET status='running' WHERE id=?1",
        params![id],
    )?;
    tx.execute(
        "INSERT INTO session_segments (session_id, started_at) VALUES (?1, ?2)",
        params![id, now_rfc(now)],
    )?;
    tx.commit()?;
    Ok(())
}

/// running|paused → ended. Closes any open segment.
pub fn end_session(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<()> {
    let _ = require_transition(conn, id, &[Status::Running, Status::Paused], "end")?;
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE session_segments SET ended_at=?1
         WHERE session_id=?2 AND ended_at IS NULL",
        params![now_rfc(now), id],
    )?;
    tx.execute(
        "UPDATE sessions SET status='ended', ended_at=?1 WHERE id=?2",
        params![now_rfc(now), id],
    )?;
    tx.commit()?;
    Ok(())
}

/// Generic status update for admin/correction cases — bypasses the state
/// machine, so use sparingly. Keeps segments consistent where it can.
pub fn update_status(
    conn: &Connection,
    id: i64,
    new_status: Status,
    now: DateTime<Utc>,
) -> Result<()> {
    let cur = find_by_id(conn, id)?.ok_or(DBError::NotFound(id))?;
    if cur.status == new_status {
        return Ok(());
    }

    let tx = conn.unchecked_transaction()?;
    match (cur.status, new_status) {
        (_, Status::Ended) => {
            tx.execute(
                "UPDATE session_segments SET ended_at=?1
                 WHERE session_id=?2 AND ended_at IS NULL",
                params![now_rfc(now), id],
            )?;
            tx.execute(
                "UPDATE sessions SET status='ended', ended_at=?1 WHERE id=?2",
                params![now_rfc(now), id],
            )?;
        }
        (_, Status::Running) => {
            // close any stale open segment, open a new one
            tx.execute(
                "UPDATE session_segments SET ended_at=?1
                 WHERE session_id=?2 AND ended_at IS NULL",
                params![now_rfc(now), id],
            )?;
            tx.execute(
                "UPDATE sessions SET status='running',
                 started_at=COALESCE(started_at, ?1), ended_at=NULL WHERE id=?2",
                params![now_rfc(now), id],
            )?;
            tx.execute(
                "INSERT INTO session_segments (session_id, started_at) VALUES (?1, ?2)",
                params![id, now_rfc(now)],
            )?;
        }
        (_, Status::Paused) => {
            tx.execute(
                "UPDATE session_segments SET ended_at=?1
                 WHERE session_id=?2 AND ended_at IS NULL",
                params![now_rfc(now), id],
            )?;
            tx.execute(
                "UPDATE sessions SET status='paused' WHERE id=?1",
                params![id],
            )?;
        }
        (_, Status::Created) => {
            tx.execute(
                "UPDATE sessions SET status='created', started_at=NULL, ended_at=NULL
                 WHERE id=?1",
                params![id],
            )?;
        }
    }
    tx.commit()?;
    Ok(())
}

// ---------- delete ----------

/// Delete a session. Segments cascade via FK. Refuses to delete a running one
/// unless `force` is true (so an accidental call can't silently drop active work).
pub fn delete(conn: &Connection, id: i64, force: bool) -> Result<()> {
    let cur = find_by_id(conn, id)?.ok_or(DBError::NotFound(id))?;
    if !force && cur.status == Status::Running {
        return Err(DBError::InvalidState {
            id,
            current: cur.status,
            action: "delete running session",
        });
    }
    conn.execute("DELETE FROM sessions WHERE id=?1", params![id])?;
    Ok(())
}

// ---------- aggregate / misc ----------

/// Focused seconds for a session = sum of its segments; active segment
/// counts up to `now`.
pub fn focused_seconds(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<i64> {
    let mut stmt =
        conn.prepare("SELECT started_at, ended_at FROM session_segments WHERE session_id=?1")?;
    let rows = stmt.query_map(params![id], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
    })?;
    let mut total = 0i64;
    for row in rows {
        let (start_s, end_s) = row?;
        let start = parse_dt(&start_s);
        let end = end_s.map(|s| parse_dt(&s)).unwrap_or(now);
        total += (end - start).num_seconds().max(0);
    }
    Ok(total)
}

/// Total sessions count, optionally filtered by status.
pub fn count(conn: &Connection, status: Option<Status>) -> Result<i64> {
    let n: i64 = match status {
        Some(st) => conn.query_row(
            "SELECT COUNT(*) FROM sessions WHERE status=?1",
            params![st.as_str()],
            |r| r.get(0),
        )?,
        None => conn.query_row("SELECT COUNT(*) FROM sessions", [], |r| r.get(0))?,
    };
    Ok(n)
}

/// Delete ended sessions older than `before`. Returns rows deleted.
pub fn purge_ended_before(conn: &Connection, before: DateTime<Utc>) -> Result<usize> {
    let n = conn.execute(
        "DELETE FROM sessions WHERE status='ended' AND ended_at < ?1",
        params![now_rfc(before)],
    )?;
    Ok(n)
}
