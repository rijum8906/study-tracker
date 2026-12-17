use std::sync::Arc;

use tokio::sync::{broadcast, watch, Mutex};

use crate::db::DB;

use super::events::StateEvent;

/// Shared state passed to all API handlers.
#[derive(Clone)]
pub struct AppState {
    pub(super) db: Arc<Mutex<DB>>,
    pub(super) events: broadcast::Sender<StateEvent>,
    shutdown: watch::Sender<bool>,
}

impl AppState {
    pub fn new(db: Arc<Mutex<DB>>) -> Self {
        let (events, _) = broadcast::channel(64);
        let (shutdown, _) = watch::channel(false);
        Self {
            db,
            events,
            shutdown,
        }
    }

    /// Broadcast a state event to connected SSE clients.
    pub(super) fn publish(&self, event: StateEvent) {
        let _ = self.events.send(event);
    }

    /// Ask long-lived streams (SSE) to end so connections can close.
    pub(crate) fn shutdown(&self) {
        let _ = self.shutdown.send(true);
    }

    /// Subscribe to the shutdown signal. Becomes `true` when the server stops.
    pub(super) fn shutdown_signal(&self) -> watch::Receiver<bool> {
        self.shutdown.subscribe()
    }
}
