use chrono::{DateTime, Utc};
use rusqlite::{params, Connection};

use crate::{
    db::Result,
    domain::Segment,
};

fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

fn row_to_segment(r: &rusqlite::Row) -> rusqlite::Result<Segment> {
    Ok(Segment {
        id: r.get(0)?,
        session_id: r.get(1)?,
        started_at: parse_dt(&r.get::<_, String>(2)?),
        ended_at: r.get::<_, Option<String>>(3)?.map(|s| parse_dt(&s)),
        duration_seconds: r.get(4)?,
    })
}

/// All segments for a session, oldest first.
pub fn list_for_session(conn: &Connection, session_id: i64) -> Result<Vec<Segment>> {
    let mut stmt = conn.prepare(
        "SELECT id, session_id, started_at, ended_at, duration_seconds
         FROM session_segments
         WHERE session_id = ?1 ORDER BY started_at ASC, id ASC",
    )?;
    let rows = stmt.query_map(params![session_id], row_to_segment)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// Open a new segment (ended_at NULL) for a session. Returns the segment id.
pub fn open(conn: &Connection, session_id: i64, started_at: DateTime<Utc>) -> Result<i64> {
    conn.execute(
        "INSERT INTO session_segments (session_id, started_at) VALUES (?1, ?2)",
        params![session_id, started_at.to_rfc3339()],
    )?;
    Ok(conn.last_insert_rowid())
}

/// Close the open segment of a session, if any. Returns rows updated.
pub fn close_open(
    conn: &Connection,
    session_id: i64,
    ended_at: DateTime<Utc>,
) -> Result<usize> {
    let n = conn.execute(
        "UPDATE session_segments SET ended_at = ?1
         WHERE session_id = ?2 AND ended_at IS NULL",
        params![ended_at.to_rfc3339(), session_id],
    )?;
    Ok(n)
}

/// Focused seconds for a session = sum of its segments; an open segment
/// counts up to `now`.
pub fn focused_seconds(
    conn: &Connection,
    session_id: i64,
    now: DateTime<Utc>,
) -> Result<i64> {
    let mut stmt = conn.prepare(
        "SELECT started_at, ended_at FROM session_segments WHERE session_id = ?1",
    )?;
    let rows = stmt.query_map(params![session_id], |r| {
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

/// A focus segment with its session's subject, used for aggregation.
pub struct FocusSlice {
    pub subject: String,
    pub started_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
}

/// Segments that are still open or ended after `since`, optionally limited
/// to one subject name. Open segments are returned with `ended_at = None`;
/// callers count them up to `now`.
pub fn focus_slices_since(
    conn: &Connection,
    since: DateTime<Utc>,
    now: DateTime<Utc>,
    subject: Option<&str>,
) -> Result<Vec<FocusSlice>> {
    let subject_s = subject.map(|s| s.to_string());
    let mut stmt = conn.prepare(
        "SELECT sub.name, seg.started_at, seg.ended_at
         FROM session_segments seg
         JOIN sessions s ON s.id = seg.session_id
         JOIN subjects sub ON sub.id = s.subject_id
         WHERE COALESCE(seg.ended_at, ?1) > ?2
           AND (?3 IS NULL OR sub.name = ?3 COLLATE NOCASE)",
    )?;
    let rows = stmt.query_map(
        params![now.to_rfc3339(), since.to_rfc3339(), subject_s],
        |r| {
            Ok(FocusSlice {
                subject: r.get(0)?,
                started_at: parse_dt(&r.get::<_, String>(1)?),
                ended_at: r.get::<_, Option<String>>(2)?.map(|s| parse_dt(&s)),
            })
        },
    )?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}
