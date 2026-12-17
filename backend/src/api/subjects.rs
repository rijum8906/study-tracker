use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;

use crate::db::{repositories::subject as subject_repo, DBError};

use super::{
    dto::{CreateSubjectRequest, SubjectDto},
    error::{ApiError, ApiResult},
    events::StateEvent,
    state::AppState,
};

fn map_subject_error(err: DBError) -> ApiError {
    match err {
        DBError::Conflict(msg) => ApiError::conflict(msg),
        other => ApiError::Database(other),
    }
}

/// List all subjects (reference table), sorted by name.
pub(super) async fn list_subjects(
    State(state): State<AppState>,
) -> ApiResult<Json<Vec<SubjectDto>>> {
    let subjects = {
        let db = state.db.lock().await;
        subject_repo::list(db.conn())?
    };
    Ok(Json(subjects.into_iter().map(SubjectDto::from).collect()))
}

/// Create a subject. Returns the existing subject if the name already exists.
pub(super) async fn create_subject(
    State(state): State<AppState>,
    Json(req): Json<CreateSubjectRequest>,
) -> ApiResult<(StatusCode, Json<SubjectDto>)> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(ApiError::bad_request("subject name is empty"));
    }
    let now = Utc::now();
    let subject = {
        let db = state.db.lock().await;
        subject_repo::create(db.conn(), name, now).map_err(map_subject_error)?
    };
    Ok((StatusCode::CREATED, Json(SubjectDto::from(subject))))
}

/// Rename a subject.
pub(super) async fn update_subject(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateSubjectRequest>,
) -> ApiResult<Json<SubjectDto>> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(ApiError::bad_request("subject name is empty"));
    }
    let subject = {
        let db = state.db.lock().await;
        subject_repo::rename(db.conn(), id, name).map_err(map_subject_error)?
    };
    let subject =
        subject.ok_or_else(|| ApiError::not_found(format!("subject not found with id {id}")))?;
    state.publish(StateEvent::subject("subject_updated", id));
    Ok(Json(SubjectDto::from(subject)))
}

/// Delete a subject. Refuses when sessions still use it.
pub(super) async fn delete_subject(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> ApiResult<StatusCode> {
    let deleted = {
        let db = state.db.lock().await;
        subject_repo::delete(db.conn(), id).map_err(map_subject_error)?
    };
    if !deleted {
        return Err(ApiError::not_found(format!("subject not found with id {id}")));
    }
    state.publish(StateEvent::subject("subject_deleted", id));
    Ok(StatusCode::NO_CONTENT)
}
