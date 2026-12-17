use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};

use crate::{
    db::{repositories::session_segment as segment_repo, DBError, Result},
    domain::{Session, Status},
};

fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

const SELECT_FROM: &str = "SELECT s.id, s.subject_id, sub.name, s.name, s.topic, s.status,
        s.created_at, s.started_at, s.ended_at
 FROM sessions s JOIN subjects sub ON sub.id = s.subject_id";

fn row_to_session(r: &rusqlite::Row) -> rusqlite::Result<Session> {
    Ok(Session {
        id: r.get(0)?,
        subject_id: r.get(1)?,
        subject: r.get(2)?,
        name: r.get(3)?,
        topic: r.get(4)?,
        status: Status::parse(&r.get::<_, String>(5)?).unwrap_or(Status::Created),
        created_at: parse_dt(&r.get::<_, String>(6)?),
        started_at: r.get::<_, Option<String>>(7)?.map(|s| parse_dt(&s)),
        ended_at: r.get::<_, Option<String>>(8)?.map(|s| parse_dt(&s)),
    })
}

// ---------- CRUD ----------

/// Create a new session in `created` state.
pub fn insert(
    conn: &Connection,
    name: impl AsRef<str>,
    subject_id: i64,
    topic: Option<impl AsRef<str>>,
    created_at: DateTime<Utc>,
) -> Result<i64> {
    let name = name.as_ref().trim();
    if name.is_empty() {
        return Err(DBError::Conflict("name is empty".into()));
    }
    let topic = topic
        .as_ref()
        .map(|t| t.as_ref().trim())
        .filter(|t| !t.is_empty());

    let now = created_at.to_rfc3339();
    conn.execute(
        "INSERT INTO sessions (subject_id, name, topic, status, created_at, updated_at)
         VALUES (?1, ?2, ?3, 'created', ?4, ?4)",
        params![subject_id, name, topic, now],
    )?;
    Ok(conn.last_insert_rowid())
}

/// Fetch one session by id.
pub fn find_by_id(conn: &Connection, id: i64) -> Result<Option<Session>> {
    Ok(conn
        .query_row(
            &format!("{SELECT_FROM} WHERE s.id = ?1"),
            params![id],
            row_to_session,
        )
        .optional()?)
}

/// Fetch the single running session, if any.
pub fn find_running(conn: &Connection) -> Result<Option<Session>> {
    Ok(conn
        .query_row(
            &format!("{SELECT_FROM} WHERE s.status = 'running' LIMIT 1"),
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
                "{SELECT_FROM}
                 WHERE s.status IN ('running','paused')
                 ORDER BY (s.status = 'running') DESC, s.started_at DESC
                 LIMIT 1"
            ),
            [],
            row_to_session,
        )
        .optional()?)
}

/// Sort order for session lists.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SortOrder {
    Newest,
    Oldest,
    Name,
}

impl SortOrder {
    pub fn parse(s: &str) -> Option<Self> {
        Some(match s {
            "newest" => SortOrder::Newest,
            "oldest" => SortOrder::Oldest,
            "name" => SortOrder::Name,
            _ => return None,
        })
    }
}

/// Filters and paging for `list`.
#[derive(Debug, Default)]
pub struct ListParams<'a> {
    pub status: Option<Status>,
    pub since: Option<DateTime<Utc>>,
    pub before: Option<DateTime<Utc>>,
    pub subject: Option<&'a str>,
    /// Search text in session name, topic, and subject name.
    pub q: Option<&'a str>,
    pub sort: Option<SortOrder>,
    pub limit: u32,
    pub offset: u32,
}

fn like_pattern(q: &str) -> String {
    let mut out = String::with_capacity(q.len() + 2);
    out.push('%');
    for ch in q.chars() {
        if matches!(ch, '%' | '_' | '\\') {
            out.push('\\');
        }
        out.push(ch);
    }
    out.push('%');
    out
}

/// List sessions with optional status, subject, search, time-range, sort,
/// and paging filters. `since` is inclusive, `before` is exclusive; both
/// compare against `COALESCE(started_at, created_at)`.
pub fn list(conn: &Connection, p: &ListParams) -> Result<Vec<Session>> {
    let limit = p.limit.clamp(1, 1000) as i64;
    let offset = p.offset as i64;
    let status_s = p.status.map(|s| s.as_str().to_string());
    let since_s = p.since.map(|d| d.to_rfc3339());
    let before_s = p.before.map(|d| d.to_rfc3339());
    let subject_s = p.subject.map(|s| s.to_string());
    let q_s = p.q.map(like_pattern);
    let order = match p.sort.unwrap_or(SortOrder::Newest) {
        SortOrder::Newest => "COALESCE(s.started_at, s.created_at) DESC, s.id DESC",
        SortOrder::Oldest => "COALESCE(s.started_at, s.created_at) ASC, s.id ASC",
        SortOrder::Name => "s.name COLLATE NOCASE ASC, s.id DESC",
    };
    let mut stmt = conn.prepare(&format!(
        "{SELECT_FROM}
         WHERE (?1 IS NULL OR s.status = ?1)
           AND (?2 IS NULL OR COALESCE(s.started_at, s.created_at) >= ?2)
           AND (?3 IS NULL OR COALESCE(s.started_at, s.created_at) < ?3)
           AND (?4 IS NULL OR sub.name = ?4 COLLATE NOCASE)
           AND (?5 IS NULL
                OR s.name LIKE ?5 ESCAPE '\\'
                OR COALESCE(s.topic, '') LIKE ?5 ESCAPE '\\'
                OR sub.name LIKE ?5 ESCAPE '\\')
         ORDER BY {order}
         LIMIT ?6 OFFSET ?7"
    ))?;

    let rows = stmt.query_map(
        params![status_s, since_s, before_s, subject_s, q_s, limit, offset],
        row_to_session,
    )?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// Count sessions that started (or were created) since `since`, optionally
/// for one subject. Returns `(total, active)` where active means running or
/// paused.
pub fn counts_in_window(
    conn: &Connection,
    subject: Option<&str>,
    since: DateTime<Utc>,
) -> Result<(i64, i64)> {
    let subject_s = subject.map(|s| s.to_string());
    let row = conn.query_row(
        "SELECT COUNT(*),
                COALESCE(SUM(CASE WHEN s.status IN ('running','paused') THEN 1 ELSE 0 END), 0)
         FROM sessions s JOIN subjects sub ON sub.id = s.subject_id
         WHERE (?1 IS NULL OR sub.name = ?1 COLLATE NOCASE)
           AND COALESCE(s.started_at, s.created_at) >= ?2",
        params![subject_s, since.to_rfc3339()],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    Ok(row)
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
        "UPDATE sessions SET status='running', started_at=?1, updated_at=?1 WHERE id=?2",
        params![now.to_rfc3339(), id],
    )?;
    segment_repo::open(&tx, id, now)?;
    tx.commit()?;
    Ok(())
}

/// running → paused. Closes the open segment.
pub fn pause_session(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<()> {
    let _ = require_transition(conn, id, &[Status::Running], "pause")?;
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE sessions SET status='paused', updated_at=?1 WHERE id=?2",
        params![now.to_rfc3339(), id],
    )?;
    segment_repo::close_open(&tx, id, now)?;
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
        "UPDATE sessions SET status='running', updated_at=?1 WHERE id=?2",
        params![now.to_rfc3339(), id],
    )?;
    segment_repo::open(&tx, id, now)?;
    tx.commit()?;
    Ok(())
}

/// running|paused → ended. Closes any open segment.
pub fn end_session(conn: &Connection, id: i64, now: DateTime<Utc>) -> Result<()> {
    let _ = require_transition(conn, id, &[Status::Running, Status::Paused], "end")?;
    let tx = conn.unchecked_transaction()?;
    segment_repo::close_open(&tx, id, now)?;
    tx.execute(
        "UPDATE sessions SET status='ended', ended_at=?1, updated_at=?1 WHERE id=?2",
        params![now.to_rfc3339(), id],
    )?;
    tx.commit()?;
    Ok(())
}

// ---------- delete ----------

/// Delete a session. Segments cascade via FK. Refuses to delete a running one
/// unless `force` is true.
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
