use std::{
    collections::BTreeMap,
    convert::Infallible,
    sync::Arc,
};

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Response,
    },
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use futures_util::{stream::Stream, StreamExt};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tokio::sync::{broadcast, Mutex};
use tokio_stream::wrappers::BroadcastStream;
use tower_http::services::{ServeDir, ServeFile};

use crate::{
    db::{
        DBError,
        repositories::{session as session_repo, stats as stats_repo},
    },
    domain::{Segment, Session, Status},
};

// ---------- state ----------

#[derive(Clone)]
pub struct AppState {
    pub db: Arc<Mutex<crate::db::DB>>,
    pub events: broadcast::Sender<StateEvent>,
}

impl AppState {
    pub fn new(db: Arc<Mutex<crate::db::DB>>) -> Self {
        let (events, _) = broadcast::channel(64);
        Self { db, events }
    }

    pub fn publish(&self, event: StateEvent) {
        let _ = self.events.send(event);
    }
}

// ---------- DTOs ----------

#[derive(Debug, Clone, Serialize)]
pub struct SessionDto {
    pub id: i64,
    pub name: String,
    pub subject: String,
    pub topic: Option<String>,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub started_at: Option<DateTime<Utc>>,
    pub ended_at: Option<DateTime<Utc>>,
}

impl From<Session> for SessionDto {
    fn from(s: Session) -> Self {
        Self {
            id: s.id,
            name: s.name,
            subject: s.subject,
            topic: s.topic,
            status: s.status.as_str().to_string(),
            created_at: s.created_at,
            started_at: s.started_at,
            ended_at: s.ended_at,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct SegmentDto {
    pub id: i64,
    pub session_id: i64,
    pub started_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
}

impl From<Segment> for SegmentDto {
    fn from(s: Segment) -> Self {
        Self {
            id: s.id,
            session_id: s.session_id,
            started_at: s.started_at,
            ended_at: s.ended_at,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct StateEvent {
    pub event: String,
    pub id: Option<i64>,
    pub session: Option<SessionDto>,
}

impl StateEvent {
    fn session(event: &str, session: SessionDto) -> Self {
        Self {
            event: event.to_string(),
            id: Some(session.id),
            session: Some(session),
        }
    }

    fn deleted(id: i64) -> Self {
        Self {
            event: "session_deleted".to_string(),
            id: Some(id),
            session: None,
        }
    }
}

// ---------- errors ----------

#[derive(Debug)]
pub struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn bad_request(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            message: message.into(),
        }
    }

    fn not_found(message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::NOT_FOUND,
            message: message.into(),
        }
    }
}

impl From<DBError> for ApiError {
    fn from(e: DBError) -> Self {
        let status = match &e {
            DBError::NotFound(_) => StatusCode::NOT_FOUND,
            DBError::InvalidState { .. } => StatusCode::CONFLICT,
            DBError::Conflict(msg) if msg.contains("already running") => StatusCode::CONFLICT,
            DBError::Conflict(_) => StatusCode::BAD_REQUEST,
            DBError::Sql(_) => {
                tracing::error!("database error: {e}");
                StatusCode::INTERNAL_SERVER_ERROR
            }
        };
        let message = match &e {
            DBError::Sql(_) => "database error".to_string(),
            _ => e.to_string(),
        };
        Self { status, message }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.status, Json(serde_json::json!({ "error": self.message }))).into_response()
    }
}

type ApiResult<T> = Result<T, ApiError>;

// ---------- request / query types ----------

#[derive(Debug, Deserialize)]
struct CreateSessionRequest {
    name: String,
    subject: String,
    #[serde(default)]
    topic: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    status: Option<String>,
    since: Option<String>,
    before: Option<String>,
    limit: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct DeleteQuery {
    #[serde(default)]
    force: bool,
}

#[derive(Debug, Deserialize)]
struct DaysQuery {
    days: Option<u32>,
}

#[derive(Debug, Serialize)]
struct SessionDetail {
    #[serde(flatten)]
    session: SessionDto,
    focused_seconds: i64,
    segments: Vec<SegmentDto>,
}

#[derive(Debug, Serialize)]
struct DailyStat {
    date: String,
    focused_seconds: i64,
}

#[derive(Debug, Serialize)]
struct SubjectStat {
    subject: String,
    focused_seconds: i64,
}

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

fn day_start(day: NaiveDate) -> DateTime<Utc> {
    day.and_hms_opt(0, 0, 0)
        .expect("valid midnight")
        .and_utc()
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

async fn create_session(
    State(state): State<AppState>,
    Json(req): Json<CreateSessionRequest>,
) -> ApiResult<(StatusCode, Json<SessionDto>)> {
    let now = Utc::now();
    let session = {
        let db = state.db.lock().await;
        let id = session_repo::insert(
            db.conn(),
            &req.name,
            &req.subject,
            req.topic.as_deref(),
            now,
        )?;
        session_repo::find_by_id(db.conn(), id)?.ok_or(DBError::NotFound(id))?
    };
    let dto = SessionDto::from(session);
    state.publish(StateEvent::session("session_created", dto.clone()));
    Ok((StatusCode::CREATED, Json(dto)))
}

async fn list_sessions(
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
    let limit = q.limit.unwrap_or(50);

    let sessions = {
        let db = state.db.lock().await;
        session_repo::list(db.conn(), status, since, before, limit)?
    };
    Ok(Json(sessions.into_iter().map(SessionDto::from).collect()))
}

async fn get_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDetail>> {
    let now = Utc::now();
    let (session, focused_seconds, segments) = {
        let db = state.db.lock().await;
        let session = session_repo::find_by_id(db.conn(), id)?.ok_or(DBError::NotFound(id))?;
        let focused_seconds = session_repo::focused_seconds(db.conn(), id, now)?;
        let segments = session_repo::segments_for_session(db.conn(), id)?;
        (session, focused_seconds, segments)
    };
    Ok(Json(SessionDetail {
        session: SessionDto::from(session),
        focused_seconds,
        segments: segments.into_iter().map(SegmentDto::from).collect(),
    }))
}

async fn start_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_started", |conn, id, now| {
        session_repo::start_session(conn, id, now)
    })
    .await
}

async fn pause_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_paused", |conn, id, now| {
        session_repo::pause_session(conn, id, now)
    })
    .await
}

async fn resume_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_resumed", |conn, id, now| {
        session_repo::resume_session(conn, id, now)
    })
    .await
}

async fn end_session(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<Json<SessionDto>> {
    mutate_session(&state, id, "session_ended", |conn, id, now| {
        session_repo::end_session(conn, id, now)
    })
    .await
}

async fn delete_session(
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

async fn current_session(State(state): State<AppState>) -> ApiResult<Json<SessionDto>> {
    let session = {
        let db = state.db.lock().await;
        session_repo::find_active(db.conn())?
    };
    session
        .map(|s| Json(SessionDto::from(s)))
        .ok_or_else(|| ApiError::not_found("no active session"))
}

async fn daily_stats(
    State(state): State<AppState>,
    Query(q): Query<DaysQuery>,
) -> ApiResult<Json<Vec<DailyStat>>> {
    let days = q.days.unwrap_or(30).clamp(1, 366);
    let now = Utc::now();
    let today = now.date_naive();
    let start_day = today - Duration::days(days as i64 - 1);
    let window_start = day_start(start_day);

    let slices = {
        let db = state.db.lock().await;
        stats_repo::focus_slices_since(db.conn(), window_start, now)?
    };

    let mut totals: BTreeMap<NaiveDate, i64> = (0..days)
        .map(|i| (start_day + Duration::days(i as i64), 0))
        .collect();

    for slice in &slices {
        let s = slice.started_at.max(window_start);
        let e = slice.ended_at.unwrap_or(now).min(now);
        if e <= s {
            continue;
        }
        let mut cur = s;
        while cur < e {
            let day = cur.date_naive();
            let next = day_start(day + Duration::days(1));
            let seg_end = e.min(next);
            *totals.entry(day).or_insert(0) += (seg_end - cur).num_seconds();
            cur = seg_end;
        }
    }

    let out = totals
        .into_iter()
        .map(|(day, focused_seconds)| DailyStat {
            date: day.format("%Y-%m-%d").to_string(),
            focused_seconds,
        })
        .collect();
    Ok(Json(out))
}

async fn subject_stats(
    State(state): State<AppState>,
    Query(q): Query<DaysQuery>,
) -> ApiResult<Json<Vec<SubjectStat>>> {
    let days = q.days.unwrap_or(30).clamp(1, 366);
    let now = Utc::now();
    let today = now.date_naive();
    let start_day = today - Duration::days(days as i64 - 1);
    let window_start = day_start(start_day);

    let slices = {
        let db = state.db.lock().await;
        stats_repo::focus_slices_since(db.conn(), window_start, now)?
    };

    let mut totals: BTreeMap<String, i64> = BTreeMap::new();
    for slice in &slices {
        let s = slice.started_at.max(window_start);
        let e = slice.ended_at.unwrap_or(now).min(now);
        if e <= s {
            continue;
        }
        *totals.entry(slice.subject.clone()).or_insert(0) += (e - s).num_seconds();
    }

    let mut out: Vec<SubjectStat> = totals
        .into_iter()
        .map(|(subject, focused_seconds)| SubjectStat {
            subject,
            focused_seconds,
        })
        .collect();
    out.sort_by(|a, b| {
        b.focused_seconds
            .cmp(&a.focused_seconds)
            .then_with(|| a.subject.cmp(&b.subject))
    });
    Ok(Json(out))
}

async fn events(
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

// ---------- router ----------

fn web_dir() -> std::path::PathBuf {
    let candidates = [
        std::env::var_os("STUDY_TRACKER_WEB_DIR").map(std::path::PathBuf::from),
        Some(
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("..")
                .join("web")
                .join("dist"),
        ),
        Some(std::path::PathBuf::from("/usr/local/share/StudyTrackerd/web")),
    ];

    for dir in candidates.into_iter().flatten() {
        if dir.join("index.html").is_file() {
            return dir;
        }
    }

    std::path::PathBuf::from("/usr/local/share/StudyTrackerd/web")
}

pub fn router(state: AppState) -> Router {
    let web_dir = web_dir();
    tracing::info!("Serving web frontend from {}", web_dir.display());
    let index_file = ServeFile::new(web_dir.join("index.html"));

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
        .route("/api/stats/daily", get(daily_stats))
        .route("/api/stats/subjects", get(subject_stats))
        .route("/api/events", get(events))
        .with_state(state)
        .fallback_service(ServeDir::new(web_dir).fallback(index_file))
}
