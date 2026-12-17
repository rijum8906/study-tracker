use std::net::SocketAddr;

use crate::{
    api::AppState,
    service::{API_PORT, ApiServer, Service, ServiceError},
};

impl Service {
    pub async fn start(&mut self) -> Result<(), ServiceError> {
        // 1. start dbus
        self.dbus_service.start().await?;

        // 2. start HTTP API on port 9000
        let db = self
            .db
            .as_ref()
            .ok_or_else(|| ServiceError::Error("database not initialized".into()))?
            .clone();
        let addr = SocketAddr::from(([0, 0, 0, 0], API_PORT));
        let server = ApiServer::start(AppState::new(db), addr).await?;
        self.server = Some(server);

        tracing::info!("Service started");
        Ok(())
    }
}
