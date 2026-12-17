use crate::{db::DBError, dbus::DBusError};

#[derive(Debug, thiserror::Error)]
pub enum ServiceError {
    #[error("{0}")]
    Error(String),

    #[error(transparent)]
    Dbus(#[from] DBusError),

    #[error(transparent)]
    DB(#[from] DBError),
}
