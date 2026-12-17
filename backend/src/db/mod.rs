pub mod repositories;

use std::path::{Path, PathBuf};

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
    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    pub fn init(&mut self) -> Result<()> {
        let sql = include_str!("./initial_schema.sql");

        self.conn.execute_batch(sql)?;

        Ok(())
    }

    pub fn disconnect(self) -> Result<()> {
        self.conn.close().map_err(|(_, e)| DBError::from(e))
    }
}
