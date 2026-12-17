use crate::service::{Service, ServiceError};

impl Service {
    pub async fn stat(&mut self) -> Result<(), ServiceError> {
        self.dbus_service.start().await?;

        // TODO:

        tracing::info!("Service started");
        Ok(())
    }
}
