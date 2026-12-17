use crate::service::{Service, ServiceError};

impl Service {
    pub async fn stop(&mut self) -> Result<(), ServiceError> {
        self.dbus_service.stop().await?;

        // 2. disconnect database
        if let Some(db) = self.db.take() {
            db.disconnect()?;
        }
        tracing::info!("Database disconnected");

        // TODO:

        tracing::info!("Service stopped");
        Ok(())
    }
}
