use crate::db::DBError;

#[derive(Debug, thiserror::Error)]
pub enum ServiceError {
    #[error("{0}")]
    Error(String),

    #[error(transparent)]
    DB(#[from] DBError),
}
