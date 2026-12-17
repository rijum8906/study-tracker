use std::net::SocketAddr;

use tokio::{net::TcpListener, sync::oneshot, task::JoinHandle};

use crate::{
    api::{router, AppState},
    service::ServiceError,
};

pub struct ApiServer {
    shutdown: Option<oneshot::Sender<()>>,
    handle: Option<JoinHandle<()>>,
}

impl ApiServer {
    pub async fn start(state: AppState, addr: SocketAddr) -> Result<Self, ServiceError> {
        let listener = TcpListener::bind(addr)
            .await
            .map_err(|e| ServiceError::Error(format!("failed to bind {addr}: {e}")))?;
        let local_addr = listener
            .local_addr()
            .map_err(|e| ServiceError::Error(format!("local_addr: {e}")))?;

        let (tx, rx) = oneshot::channel::<()>();
        let app = router(state);
        let handle = tokio::spawn(async move {
            let shutdown = async {
                let _ = rx.await;
            };
            if let Err(e) = axum::serve(listener, app)
                .with_graceful_shutdown(shutdown)
                .await
            {
                tracing::error!("API server error: {e}");
            }
        });

        tracing::info!("HTTP API listening on http://{local_addr}");
        Ok(Self {
            shutdown: Some(tx),
            handle: Some(handle),
        })
    }

    pub async fn stop(&mut self) {
        if let Some(tx) = self.shutdown.take() {
            let _ = tx.send(());
        }
        if let Some(handle) = self.handle.take() {
            if let Err(e) = handle.await {
                tracing::warn!("API server task failed: {e}");
            }
        }
        tracing::info!("HTTP API stopped");
    }
}
