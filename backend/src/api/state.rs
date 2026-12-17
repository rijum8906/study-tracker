use std::sync::Arc;

use tokio::sync::{broadcast, Mutex};

use crate::db::DB;

use super::events::StateEvent;

/// Shared state passed to all API handlers.
#[derive(Clone)]
pub struct AppState {
    pub(super) db: Arc<Mutex<DB>>,
    pub(super) events: broadcast::Sender<StateEvent>,
}

impl AppState {
    pub fn new(db: Arc<Mutex<DB>>) -> Self {
        let (events, _) = broadcast::channel(64);
        Self { db, events }
    }

    /// Broadcast a state event to connected SSE clients.
    pub(super) fn publish(&self, event: StateEvent) {
        let _ = self.events.send(event);
    }
}
