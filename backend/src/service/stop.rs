use std::sync::Arc;

use crate::service::{Service, ServiceError};

impl Service {
    pub async fn stop(&mut self) -> Result<(), ServiceError> {
        // 1. stop HTTP API
        if let Some(mut server) = self.server.take() {
            server.stop().await;
        }

        // 2. stop dbus
        self.dbus_service.stop().await?;

        // 3. disconnect database
        if let Some(db) = self.db.take() {
            match Arc::try_unwrap(db) {
                Ok(mutex) => {
                    mutex.into_inner().disconnect()?;
                    tracing::info!("Database disconnected");
                }
                Err(_) => tracing::warn!("database still shared; skipping disconnect"),
            }
        }

        tracing::info!("Service stopped");
        Ok(())
    }
}
