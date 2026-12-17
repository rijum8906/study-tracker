use std::{path::PathBuf, sync::LazyLock};

use tokio::signal::unix::{SignalKind, signal};

use crate::service::{Service, ServiceError};

mod api;
mod db;
mod dbus;
mod domain;
mod service;

// ========= CONSTANTS ==========

/// Path to the SQLite DB, following the XDG Base Directory spec:
///   $XDG_DATA_HOME/rde/study-tracker/study-tracker.db
///   else $HOME/.local/share/rde/study-tracker/study-tracker.db
///
/// `LazyLock` caches it once; the directory is created on first access
/// so `Connection::open` succeeds.
pub static DB_PATH: LazyLock<PathBuf> = LazyLock::new(|| {
    let base = std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute()) // spec: ignore relative XDG_DATA_HOME
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))
        .unwrap_or_else(|| PathBuf::from(".")); // last resort: cwd

    let dir = base.join("rde").join("study-tracker");
    if let Err(e) = std::fs::create_dir_all(&dir) {
        // Don't panic inside LazyLock; surface it when the path is used.
        eprintln!("warning: could not create {}: {e}", dir.display());
    }
    dir.join("study-tracker.db")
});

#[derive(Debug, thiserror::Error)]
enum AppError {
    #[error(transparent)]
    Service(#[from] ServiceError),
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), AppError> {
    let mut service = Service::new();
    service.init().await?;
    service.start().await?;

    let mut sigint = signal(SignalKind::interrupt()).unwrap();
    let mut sigterm = signal(SignalKind::terminate()).unwrap();
    let mut sighup = signal(SignalKind::hangup()).unwrap();

    loop {
        tokio::select! {
            _ = sigint.recv()  => { tracing::info!("SIGINT"); break; }
            _ = sigterm.recv() => { tracing::info!("SIGTERM"); break; }
            _ = sighup.recv()  => { tracing::info!("SIGHUP: reloading config"); service.reload().await?; }
        }
    }

    service.stop().await?;

    Ok(())
}
