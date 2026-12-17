use crate::service::{Service, ServiceError};

impl Service {
    pub async fn stop(&mut self) -> Result<(), ServiceError> {
        self.dbus_service.stop().await?;

        // TODO:

        tracing::info!("Service stopped");
        Ok(())
    }
}
