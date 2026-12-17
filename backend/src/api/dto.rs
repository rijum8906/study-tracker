use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::domain::{Segment, Session, Subject};

// ---------- response DTOs ----------

#[derive(Debug, Clone, Serialize)]
pub(super) struct SubjectDto {
    pub(super) id: i64,
    pub(super) name: String,
    pub(super) created_at: DateTime<Utc>,
}

impl From<Subject> for SubjectDto {
    fn from(s: Subject) -> Self {
        Self {
            id: s.id,
            name: s.name,
            created_at: s.created_at,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub(super) struct SessionDto {
    pub(super) id: i64,
    pub(super) subject_id: i64,
    pub(super) name: String,
    pub(super) subject: String,
    pub(super) topic: Option<String>,
    pub(super) status: String,
    pub(super) created_at: DateTime<Utc>,
    pub(super) started_at: Option<DateTime<Utc>>,
    pub(super) ended_at: Option<DateTime<Utc>>,
}

impl From<Session> for SessionDto {
    fn from(s: Session) -> Self {
        Self {
            id: s.id,
            subject_id: s.subject_id,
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
pub(super) struct SegmentDto {
    pub(super) id: i64,
    pub(super) session_id: i64,
    pub(super) started_at: DateTime<Utc>,
    pub(super) ended_at: Option<DateTime<Utc>>,
    pub(super) duration_seconds: Option<i64>,
}

impl From<Segment> for SegmentDto {
    fn from(s: Segment) -> Self {
        Self {
            id: s.id,
            session_id: s.session_id,
            started_at: s.started_at,
            ended_at: s.ended_at,
            duration_seconds: s.duration_seconds,
        }
    }
}

#[derive(Debug, Serialize)]
pub(super) struct SessionDetail {
    #[serde(flatten)]
    pub(super) session: SessionDto,
    pub(super) focused_seconds: i64,
    pub(super) segments: Vec<SegmentDto>,
}

#[derive(Debug, Serialize)]
pub(super) struct DailyStat {
    pub(super) date: String,
    pub(super) focused_seconds: i64,
}

#[derive(Debug, Serialize)]
pub(super) struct SubjectStat {
    pub(super) subject: String,
    pub(super) focused_seconds: i64,
}

// ---------- request / query types ----------

#[derive(Debug, Deserialize)]
pub(super) struct CreateSubjectRequest {
    pub(super) name: String,
}

#[derive(Debug, Deserialize)]
pub(super) struct CreateSessionRequest {
    pub(super) name: String,
    pub(super) subject: String,
    #[serde(default)]
    pub(super) topic: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(super) struct ListQuery {
    pub(super) status: Option<String>,
    pub(super) since: Option<String>,
    pub(super) before: Option<String>,
    pub(super) limit: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub(super) struct DeleteQuery {
    #[serde(default)]
    pub(super) force: bool,
}

#[derive(Debug, Deserialize)]
pub(super) struct DaysQuery {
    pub(super) days: Option<u32>,
}
