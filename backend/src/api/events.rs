use std::convert::Infallible;

use axum::{
    extract::State,
    response::sse::{Event, KeepAlive, Sse},
};
use futures_util::{stream::unfold, Stream, StreamExt};
use serde::Serialize;
use tokio_stream::wrappers::BroadcastStream;

use super::{dto::SessionDto, state::AppState};

/// Event sent to SSE clients when a session changes.
#[derive(Debug, Clone, Serialize)]
pub(super) struct StateEvent {
    pub(super) event: String,
    pub(super) id: Option<i64>,
    pub(super) session: Option<SessionDto>,
}

impl StateEvent {
    pub(super) fn session(event: &str, session: SessionDto) -> Self {
        Self {
            event: event.to_string(),
            id: Some(session.id),
            session: Some(session),
        }
    }

    pub(super) fn deleted(id: i64) -> Self {
        Self {
            event: "session_deleted".to_string(),
            id: Some(id),
            session: None,
        }
    }

    /// Event sent when a subject changes (rename or delete).
    pub(super) fn subject(event: &str, id: i64) -> Self {
        Self {
            event: event.to_string(),
            id: Some(id),
            session: None,
        }
    }
}

/// Stream session change events to the client.
/// The stream ends when the server shuts down, so the connection closes.
pub(super) async fn events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = BroadcastStream::new(state.events.subscribe());
    let shutdown = state.shutdown_signal();

    let stream = unfold(
        (rx, shutdown),
        |(mut rx, mut shutdown)| async move {
            loop {
                if *shutdown.borrow() {
                    return None;
                }
                tokio::select! {
                    biased;
                    changed = shutdown.changed() => {
                        if changed.is_err() || *shutdown.borrow() {
                            return None;
                        }
                    }
                    msg = rx.next() => match msg {
                        Some(Ok(event)) => {
                            let data = serde_json::to_string(&event).unwrap_or_else(|_| "{}".to_string());
                            let item = Ok::<_, Infallible>(
                                Event::default().event(event.event).data(data),
                            );
                            return Some((item, (rx, shutdown)));
                        }
                        Some(Err(_)) => continue,
                        None => return None,
                    },
                }
            }
        },
    );

    Sse::new(stream).keep_alive(KeepAlive::default())
}
