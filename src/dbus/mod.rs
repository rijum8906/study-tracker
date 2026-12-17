mod error;
pub use error::*;

pub struct DBusService {}

impl DBusService {
    pub fn new() -> Self {
        Self {}
    }
}

impl DBusService {
    pub async fn init(&mut self) -> Result<(), DBusError> {
        // TODO:

        tracing::info!("DBusService initialized");
        Ok(())
    }
}

impl DBusService {
    pub async fn start(&mut self) -> Result<(), DBusError> {
        // TODO:

        tracing::info!("DBusService started");
        Ok(())
    }
}

impl DBusService {
    pub async fn stop(&mut self) -> Result<(), DBusError> {
        // TODO:

        tracing::info!("DBusService stopeed");
        Ok(())
    }
}
