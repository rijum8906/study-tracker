#[derive(Debug, thiserror::Error)]
pub enum SessionError {
    #[error("{0}")]
    Wrong(String),
}
