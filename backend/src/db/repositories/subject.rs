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

const SELECT_COLS: &str = "id, name, created_at";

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

pub fn find_by_id(conn: &Connection, id: i64) -> Result<Option<Subject>> {
    Ok(conn
        .query_row(
            &format!("SELECT {SELECT_COLS} FROM subjects WHERE id = ?1"),
            params![id],
            row_to_subject,
        )
        .optional()?)
}

pub fn find_by_name(conn: &Connection, name: &str) -> Result<Option<Subject>> {
    Ok(conn
        .query_row(
            &format!("SELECT {SELECT_COLS} FROM subjects WHERE name = ?1"),
            params![name.trim()],
            row_to_subject,
        )
        .optional()?)
}

pub fn list(conn: &Connection) -> Result<Vec<Subject>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {SELECT_COLS} FROM subjects ORDER BY name COLLATE NOCASE ASC"
    ))?;
    let rows = stmt.query_map([], row_to_subject)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    let n = conn.execute("DELETE FROM subjects WHERE id = ?1", params![id])?;
    if n == 0 {
        return Err(DBError::NotFound(id));
    }
    Ok(())
}
