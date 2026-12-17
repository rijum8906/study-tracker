use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};

use crate::{
    db::{DBError, Result},
    domain::Subject,
};

fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

fn row_to_subject(r: &rusqlite::Row) -> rusqlite::Result<Subject> {
    Ok(Subject {
        id: r.get(0)?,
        name: r.get(1)?,
        created_at: parse_dt(&r.get::<_, String>(2)?),
    })
}

/// Return the subject id for `name`, creating it if it does not exist.
/// Names are compared case-insensitively (COLLATE NOCASE).
pub fn get_or_create(
    conn: &Connection,
    name: impl AsRef<str>,
    now: DateTime<Utc>,
) -> Result<i64> {
    let name = name.as_ref().trim();
    if name.is_empty() {
        return Err(DBError::Conflict("subject is empty".into()));
    }
    conn.execute(
        "INSERT INTO subjects (name, created_at) VALUES (?1, ?2)
         ON CONFLICT(name) DO NOTHING",
        params![name, now.to_rfc3339()],
    )?;
    let id = conn.query_row(
        "SELECT id FROM subjects WHERE name = ?1",
        params![name],
        |r| r.get(0),
    )?;
    Ok(id)
}

/// Create a subject and return its row. If the name already exists
/// (case-insensitive), the existing subject is returned.
pub fn create(
    conn: &Connection,
    name: impl AsRef<str>,
    now: DateTime<Utc>,
) -> Result<Subject> {
    let id = get_or_create(conn, name, now)?;
    Ok(conn.query_row(
        "SELECT id, name, created_at FROM subjects WHERE id = ?1",
        params![id],
        row_to_subject,
    )?)
}

/// Subject row plus counts used by list pages.
pub struct SubjectSummary {
    pub subject: Subject,
    pub session_count: i64,
    /// Focused seconds in the requested window.
    pub focused_seconds: i64,
}

const SUMMARY_SELECT: &str = "SELECT sub.id, sub.name, sub.created_at,
    (SELECT COUNT(*) FROM sessions s WHERE s.subject_id = sub.id),
    (SELECT COALESCE(SUM(CAST(
        (julianday(COALESCE(seg.ended_at, ?1)) - julianday(MAX(seg.started_at, ?2))) * 86400
        AS INTEGER)), 0)
     FROM session_segments seg JOIN sessions s ON s.id = seg.session_id
     WHERE s.subject_id = sub.id AND COALESCE(seg.ended_at, ?1) > ?2)
  FROM subjects sub";

fn row_to_summary(r: &rusqlite::Row) -> rusqlite::Result<SubjectSummary> {
    Ok(SubjectSummary {
        subject: Subject {
            id: r.get(0)?,
            name: r.get(1)?,
            created_at: parse_dt(&r.get::<_, String>(2)?),
        },
        session_count: r.get(3)?,
        focused_seconds: r.get(4)?,
    })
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

/// List subjects with session count and focused seconds since `since`.
/// `q` filters by name (case-insensitive substring).
pub fn list_summaries(
    conn: &Connection,
    q: Option<&str>,
    since: DateTime<Utc>,
    now: DateTime<Utc>,
) -> Result<Vec<SubjectSummary>> {
    let q_s = q.map(like_pattern);
    let mut stmt = conn.prepare(&format!(
        "{SUMMARY_SELECT}
         WHERE (?3 IS NULL OR sub.name LIKE ?3 ESCAPE '\\')
         ORDER BY sub.name COLLATE NOCASE ASC"
    ))?;
    let rows = stmt.query_map(params![now.to_rfc3339(), since.to_rfc3339(), q_s], row_to_summary)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// One subject with session count and focused seconds since `since`.
pub fn find_summary(
    conn: &Connection,
    id: i64,
    since: DateTime<Utc>,
    now: DateTime<Utc>,
) -> Result<Option<SubjectSummary>> {
    Ok(conn
        .query_row(
            &format!("{SUMMARY_SELECT} WHERE sub.id = ?3"),
            params![now.to_rfc3339(), since.to_rfc3339(), id],
            row_to_summary,
        )
        .optional()?)
}

pub fn find_by_id(conn: &Connection, id: i64) -> Result<Option<Subject>> {
    Ok(conn
        .query_row(
            "SELECT id, name, created_at FROM subjects WHERE id = ?1",
            params![id],
            row_to_subject,
        )
        .optional()?)
}

/// Rename a subject. Returns `None` if the subject does not exist.
/// Fails with `Conflict` if the trimmed name is empty or another subject
/// already uses that name (case-insensitive).
pub fn rename(conn: &Connection, id: i64, name: impl AsRef<str>) -> Result<Option<Subject>> {
    let name = name.as_ref().trim();
    if name.is_empty() {
        return Err(DBError::Conflict("subject name is empty".into()));
    }
    if find_by_id(conn, id)?.is_none() {
        return Ok(None);
    }
    let taken: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM subjects WHERE name = ?1 AND id != ?2)",
        params![name, id],
        |r| r.get(0),
    )?;
    if taken {
        return Err(DBError::Conflict(
            "another subject already has this name".into(),
        ));
    }
    conn.execute(
        "UPDATE subjects SET name = ?1 WHERE id = ?2",
        params![name, id],
    )?;
    find_by_id(conn, id)
}

/// Delete a subject that no session uses. Returns `false` if it does not exist.
/// Fails with `Conflict` when sessions still point to the subject.
pub fn delete(conn: &Connection, id: i64) -> Result<bool> {
    if find_by_id(conn, id)?.is_none() {
        return Ok(false);
    }
    let sessions: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sessions WHERE subject_id = ?1",
        params![id],
        |r| r.get(0),
    )?;
    if sessions > 0 {
        let noun = if sessions == 1 { "session" } else { "sessions" };
        return Err(DBError::Conflict(format!(
            "this subject has {sessions} {noun}; delete them first"
        )));
    }
    conn.execute("DELETE FROM subjects WHERE id = ?1", params![id])?;
    Ok(true)
}
