use crate::service::{Service, ServiceError};

impl Service {
    pub async fn reload(&mut self) -> Result<(), ServiceError> {
        // TODO:
        self.stop().await?;
        self.stat().await?;

        Ok(())
    }
}
