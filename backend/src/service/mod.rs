mod error;
mod init;
mod reload;
mod server;
mod start;
mod stop;

pub use error::*;
pub use server::ApiServer;

use std::sync::Arc;

use tokio::sync::Mutex;

use crate::{db::DB, dbus::DBusService};

pub const API_PORT: u16 = 9000;

pub struct Service {
    dbus_service: DBusService,
    db: Option<Arc<Mutex<DB>>>,
    server: Option<ApiServer>,
}

impl Service {
    pub fn new() -> Self {
        let dbus_service = DBusService::new();
        Self {
            dbus_service,
            db: None,
            server: None,
        }
    }
}
