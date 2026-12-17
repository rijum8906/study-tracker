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

use crate::db::DB;

pub const API_PORT: u16 = 9000;

pub struct Service {
    db: Option<Arc<Mutex<DB>>>,
    server: Option<ApiServer>,
}

impl Service {
    pub fn new() -> Self {
        Self {
            db: None,
            server: None,
        }
    }
}
