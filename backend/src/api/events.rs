use std::convert::Infallible;

use axum::{
    extract::State,
    response::sse::{Event, KeepAlive, Sse},
};
use futures_util::{stream::Stream, StreamExt};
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
pub(super) async fn events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.events.subscribe();
    let stream = BroadcastStream::new(rx).filter_map(|msg| async move {
        let event = msg.ok()?;
        let data = serde_json::to_string(&event).unwrap_or_else(|_| "{}".to_string());
        Some(Ok::<_, Infallible>(
            Event::default().event(event.event).data(data),
        ))
    });
    Sse::new(stream).keep_alive(KeepAlive::default())
}
