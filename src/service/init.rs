use crate::{
    DB_PATH,
    db::DB,
    service::{Service, ServiceError},
};

impl Service {
    pub async fn init(&mut self) -> Result<(), ServiceError> {
        // 1. Initalize tracing
        tracing_subscriber::fmt()
            .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
            .init();
        tracing::info!("logger initalized");

        // 2. initalize dbus
        self.dbus_service.init().await?;

        // 3. connect to database
        self.db = Some(DB::connect(DB_PATH.to_path_buf())?);
        tracing::info!("Database connected successfully");

        // TODO:
        tracing::info!("Service initalized");
        Ok(())
    }
}
