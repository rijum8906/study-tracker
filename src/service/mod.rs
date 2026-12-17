mod error;
mod init;
mod reload;
mod start;
mod stop;

pub use error::*;

use crate::dbus::DBusService;

pub struct Service {
    dbus_service: DBusService,
}

impl Service {
    pub fn new() -> Self {
        let dbus_service = DBusService::new();
        Self { dbus_service }
    }
}
