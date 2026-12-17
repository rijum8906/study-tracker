use chrono::{DateTime, Utc};
use rusqlite::params;

use crate::db::Result;

fn parse_dt(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

/// A focus segment with its session's subject, used for aggregation.
pub struct FocusSlice {
    pub subject: String,
    pub started_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
}

/// Segments that are still open or ended after `since`.
/// Open segments are returned with `ended_at = None`; callers count them up to `now`.
pub fn focus_slices_since(
    conn: &rusqlite::Connection,
    since: DateTime<Utc>,
    now: DateTime<Utc>,
) -> Result<Vec<FocusSlice>> {
    let mut stmt = conn.prepare(
        "SELECT s.subject, seg.started_at, seg.ended_at
         FROM session_segments seg
         JOIN sessions s ON s.id = seg.session_id
         WHERE COALESCE(seg.ended_at, ?1) > ?2",
    )?;
    let rows = stmt.query_map(params![now.to_rfc3339(), since.to_rfc3339()], |r| {
        Ok(FocusSlice {
            subject: r.get(0)?,
            started_at: parse_dt(&r.get::<_, String>(1)?),
            ended_at: r.get::<_, Option<String>>(2)?.map(|s| parse_dt(&s)),
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}
