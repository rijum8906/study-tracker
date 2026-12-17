mod error;
mod init;
mod reload;
mod start;
mod stop;

pub use error::*;

use crate::{db::DB, dbus::DBusService};

pub struct Service {
    dbus_service: DBusService,
    db: Option<DB>,
}

impl Service {
    pub fn new() -> Self {
        let dbus_service = DBusService::new();
        Self {
            dbus_service,
            db: None,
        }
    }
}
