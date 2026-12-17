use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use rusqlite::Connection;

use crate::{
    db::{
        repositories::{
            session as session_repo, session_segment as segment_repo, subject as subject_repo,
        },
        DBError,
    },
    domain::Status,
};
use crate::db::repositories::session::{ListParams, SortOrder};

use super::{
    dto::{
        CreateSessionRequest, DeleteQuery, ListQuery, SegmentDto, SessionDetail, SessionDto,
    },
    error::{ApiError, ApiResult},
    events::StateEvent,
    state::AppState,
};

// ---------- helpers ----------

fn parse_rfc3339(name: &str, value: Option<String>) -> ApiResult<Option<DateTime<Utc>>> {
    value
        .map(|v| {
            DateTime::parse_from_rfc3339(&v)
                .map(|d| d.with_timezone(&Utc))
                .map_err(|_| ApiError::bad_request(format!("invalid {name}: {v}")))
        })
        .transpose()
}

async fn mutate_session(
    state: &AppState,
    id: i64,
    event_name: &'static str,
    action: impl FnOnce(&Connection, i64, DateTime<Utc>) -> Result<(), DBError>,
) -> ApiResult<Json<SessionDto>> {
    let now = Utc::now();
    let session = {
        let db = state.db.lock().await;
        action(db.conn(), id, now)?;
        session_repo::find_by_id(db.conn(), id)?.ok_or(DBError::NotFound(id))?
    };
    let dto = SessionDto::from(session);
    state.publish(StateEvent::session(event_name, dto.clone()));
    Ok(Json(dto))
}

// ---------- handlers ----------

pub(super) async fn create_session(
    State(state): State<AppState>,
    Json(req): Json<CreateSessionRequest>,
) -> ApiResult<(StatusCode, Json<SessionDto>)> {
    let now = Utc::now();
    let session = {
        let db = state.db.lock().await;
        let subject_id = subject_repo::get_or_create(db.conn(), &req.subject, now)?;
        let id = session_repo::insert(
            db.conn(),
            &req.name,
            subject_id,
            req.topic.as_deref(),
            now,
        )?;
        session_repo::find_by_id(db.conn(), id)?.ok_or(DBError::NotFound(id))?
    };
    let dto = SessionDto::from(session);
    state.publish(StateEvent::session("session_created", dto.clone()));
    Ok((StatusCode::CREATED, Json(dto)))
}

pub(super) async fn list_sessions(
    State(state): State<AppState>,
    Query(q): Query<ListQuery>,
) -> ApiResult<Json<Vec<SessionDto>>> {
    let status = match q.status.as_deref() {
        Some(s) if !s.is_empty() => Some(
            Status::parse(s)
                .ok_or_else(|| ApiError::bad_request(format!("invalid status: {s}")))?,
        ),
        _ => None,
    };
    let since = parse_rfc3339("since", q.since)?;
    let before = parse_rfc3339("before", q.before)?;
    let subject = q
        .subject
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let search = q.q.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let sort = match q.sort.as_deref() {
        None | Some("") => SortOrder::Newest,
        Some(other) => SortOrder::parse(other)
            .ok_or_else(|| ApiError::bad_request(format!("invalid sort: {other}")))?,
    };
    let limit = q.limit.unwrap_or(50);
    let offset = q.offset.unwrap_or(0);
    let params = ListParams {
        status,
        since,
        before,
        subject,
        q: search,
        sort: Some(sort),
        limit,
        offset,
    };

    let sessions = {
        let db = state.db.lock().await;
        session_repo::list(db.conn(), &params)?
    };
    Ok(Json(sessions.into_iter().map(SessionDto::from).collect()))
}

pub(super) async fn get_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDetail>> {
    let now = Utc::now();
    let (session, focused_seconds, segments) = {
        let db = state.db.lock().await;
        let session = session_repo::find_by_id(db.conn(), id)?.ok_or(DBError::NotFound(id))?;
        let focused_seconds = segment_repo::focused_seconds(db.conn(), id, now)?;
        let segments = segment_repo::list_for_session(db.conn(), id)?;
        (session, focused_seconds, segments)
    };
    Ok(Json(SessionDetail {
        session: SessionDto::from(session),
        focused_seconds,
        segments: segments.into_iter().map(SegmentDto::from).collect(),
    }))
}

pub(super) async fn start_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_started", |conn, id, now| {
        session_repo::start_session(conn, id, now)
    })
    .await
}

pub(super) async fn pause_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_paused", |conn, id, now| {
        session_repo::pause_session(conn, id, now)
    })
    .await
}

pub(super) async fn resume_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_resumed", |conn, id, now| {
        session_repo::resume_session(conn, id, now)
    })
    .await
}

pub(super) async fn end_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_ended", |conn, id, now| {
        session_repo::end_session(conn, id, now)
    })
    .await
}

pub(super) async fn delete_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Query(q): Query<DeleteQuery>,
) -> ApiResult<StatusCode> {
    {
        let db = state.db.lock().await;
        session_repo::delete(db.conn(), id, q.force)?;
    }
    state.publish(StateEvent::deleted(id));
    Ok(StatusCode::NO_CONTENT)
}

pub(super) async fn current_session(
    State(state): State<AppState>,
) -> ApiResult<Json<SessionDto>> {
    let session = {
        let db = state.db.lock().await;
        session_repo::find_active(db.conn())?
    };
    session
        .map(|s| Json(SessionDto::from(s)))
        .ok_or_else(|| ApiError::not_found("no active session"))
}
