use tokio::signal::unix::{SignalKind, signal};

use crate::service::{Service, ServiceError};

mod db;
mod dbus;
mod domain;
mod service;

#[derive(Debug, thiserror::Error)]
enum AppError {
    #[error(transparent)]
    Service(#[from] ServiceError),
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), AppError> {
    let mut service = Service::new();
    service.init().await?;
    service.stat().await?;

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
