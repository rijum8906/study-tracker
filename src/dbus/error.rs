#[derive(Debug, thiserror::Error)]
pub enum DBusError {
    #[error("{0}")]
    Error(String),
}
