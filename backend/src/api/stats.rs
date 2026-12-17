use std::collections::BTreeMap;

use axum::{
    extract::{Query, State},
    Json,
};
use chrono::{DateTime, Duration, NaiveDate, Utc};

use crate::db::repositories::session_segment as segment_repo;

use super::{
    dto::{DailyStat, DaysQuery, SubjectStat},
    error::ApiResult,
    state::AppState,
};

fn day_start(day: NaiveDate) -> DateTime<Utc> {
    day.and_hms_opt(0, 0, 0)
        .expect("valid midnight")
        .and_utc()
}

/// Return focused seconds for each day in the requested window (UTC).
pub(super) async fn daily_stats(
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
        segment_repo::focus_slices_since(db.conn(), window_start, now)?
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

/// Return focused seconds per subject for the requested window (UTC).
pub(super) async fn subject_stats(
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
        segment_repo::focus_slices_since(db.conn(), window_start, now)?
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
