use std::sync::Arc;

use tokio::sync::Mutex;

use crate::{
    DB_PATH,
    db::DB,
    service::{Service, ServiceError},
};

impl Service {
    pub async fn init(&mut self) -> Result<(), ServiceError> {
        // 1. Initialize tracing
        let _ = tracing_subscriber::fmt()
            .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
            .try_init();
        tracing::info!("logger initialized");

        // 2. initialize dbus
        self.dbus_service.init().await?;

        // 3. connect to database and ensure schema exists
        let mut db = DB::connect(DB_PATH.to_path_buf())?;
        db.init()?;
        self.db = Some(Arc::new(Mutex::new(db)));
        tracing::info!("Database connected successfully");

        tracing::info!("Service initialized");
        Ok(())
    }
}
