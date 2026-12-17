use crate::service::{Service, ServiceError};

impl Service {
    pub async fn init(&mut self) -> Result<(), ServiceError> {
        // 1. Initalize tracing
        tracing_subscriber::fmt()
            .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
            .init();
        tracing::info!("logger initalized");

        self.dbus_service.init().await?;
        // TODO:
        tracing::info!("Service initalized");
        Ok(())
    }
}
