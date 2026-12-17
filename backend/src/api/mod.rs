//! HTTP API layer.
//!
//! The router exposes session, subject, and stats endpoints under `/api` and
//! serves the built React frontend for all other paths.

mod dto;
mod error;
mod events;
mod sessions;
mod state;
mod stats;
mod subjects;
mod web;

use axum::{
    routing::{get, post, put},
    Router,
};

use events::events;
use sessions::{
    create_session, current_session, delete_session, end_session, get_session, list_sessions,
    pause_session, resume_session, start_session,
};
use stats::{daily_stats, subject_stats, summary_stats};
use subjects::{create_subject, delete_subject, list_subjects, update_subject};

pub use state::AppState;

/// Build the application router with API routes and the web frontend fallback.
pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/api/sessions", get(list_sessions).post(create_session))
        .route("/api/sessions/current", get(current_session))
        .route(
            "/api/sessions/{id}",
            get(get_session).delete(delete_session),
        )
        .route("/api/sessions/{id}/start", post(start_session))
        .route("/api/sessions/{id}/pause", post(pause_session))
        .route("/api/sessions/{id}/resume", post(resume_session))
        .route("/api/sessions/{id}/end", post(end_session))
        .route("/api/subjects", get(list_subjects).post(create_subject))
        .route(
            "/api/subjects/{id}",
            put(update_subject).delete(delete_subject),
        )
        .route("/api/stats/daily", get(daily_stats))
        .route("/api/stats/subjects", get(subject_stats))
        .route("/api/stats/summary", get(summary_stats))
        .route("/api/events", get(events))
        .with_state(state)
        .fallback_service(web::static_files())
}
