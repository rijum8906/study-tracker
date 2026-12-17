use std::{net::SocketAddr, time::Duration};

use tokio::{net::TcpListener, sync::oneshot, task::JoinHandle};

use crate::{
    api::{router, AppState},
    service::ServiceError,
};

pub struct ApiServer {
    state: AppState,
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
        let app = router(state.clone());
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
            state,
            shutdown: Some(tx),
            handle: Some(handle),
        })
    }

    pub async fn stop(&mut self) {
        // End open SSE streams first so graceful shutdown does not wait forever.
        self.state.shutdown();
        if let Some(tx) = self.shutdown.take() {
            let _ = tx.send(());
        }
        if let Some(mut handle) = self.handle.take() {
            match tokio::time::timeout(Duration::from_secs(5), &mut handle).await {
                Ok(Err(e)) => tracing::warn!("API server task failed: {e}"),
                Err(_) => {
                    tracing::warn!("API server did not stop in time; forcing shutdown");
                    handle.abort();
                }
                Ok(Ok(())) => {}
            }
        }
        tracing::info!("HTTP API stopped");
    }
}
