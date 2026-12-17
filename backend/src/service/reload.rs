use crate::service::{Service, ServiceError};

impl Service {
    pub async fn reload(&mut self) -> Result<(), ServiceError> {
        self.stop().await?;
        self.init().await?;
        self.start().await?;

        Ok(())
    }
}
