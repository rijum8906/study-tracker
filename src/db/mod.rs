pub mod repositories;

use std::path::{Path, PathBuf};

use rusqlite::Connection;

use crate::domain::Status;

#[derive(Debug)]
pub enum StoreError {
    Sql(rusqlite::Error),
    NotFound(i64),
    InvalidState {
        id: i64,
        current: Status,
        action: &'static str,
    },
    Conflict(String),
}
impl std::fmt::Display for StoreError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            StoreError::Sql(e) => write!(f, "sql: {e}"),
            StoreError::NotFound(id) => write!(f, "session {id} not found"),
            StoreError::InvalidState {
                id,
                current,
                action,
            } => write!(
                f,
                "cannot {action} session {id} in state {}",
                current.as_str()
            ),
            StoreError::Conflict(m) => write!(f, "{m}"),
        }
    }
}
impl std::error::Error for StoreError {}
impl From<rusqlite::Error> for StoreError {
    fn from(e: rusqlite::Error) -> Self {
        StoreError::Sql(e)
    }
}
pub type Result<T> = std::result::Result<T, StoreError>;

pub struct DB {
    conn: Connection,
    db_file: PathBuf,
}

impl DB {
    pub fn connect<P>(path: P) -> Result<Self>
    where
        P: AsRef<Path>,
    {
        let connection = rusqlite::Connection::open(&path)?;
        Ok(Self {
            conn: connection,
            db_file: path.as_ref().to_path_buf(),
        })
    }
}

impl DB {
    pub fn init(&mut self) -> Result<()> {
        let sql = include_str!("./initial_schema.sql");

        self.conn.execute_batch(sql)?;

        Ok(())
    }
}
