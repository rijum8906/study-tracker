use std::collections::{BTreeMap, BTreeSet};

use axum::{
    extract::{Query, State},
    Json,
};
use chrono::{DateTime, Duration, NaiveDate, Utc};

use crate::db::repositories::{session as session_repo, session_segment as segment_repo};

use super::{
    dto::{DailyStat, DaysQuery, SubjectStat, SummaryStat},
    error::ApiResult,
    state::AppState,
};

fn day_start(day: NaiveDate) -> DateTime<Utc> {
    day.and_hms_opt(0, 0, 0)
        .expect("valid midnight")
        .and_utc()
}

/// Window for a `days`-long range ending today (UTC).
struct Window {
    days: u32,
    start_day: NaiveDate,
    start: DateTime<Utc>,
    now: DateTime<Utc>,
}

fn window(days: Option<u32>) -> Window {
    let days = days.unwrap_or(30).clamp(1, 366);
    let now = Utc::now();
    let start_day = now.date_naive() - Duration::days(days as i64 - 1);
    Window {
        days,
        start_day,
        start: day_start(start_day),
        now,
    }
}

fn clean_subject(subject: Option<String>) -> Option<String> {
    subject
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

/// Split focus slices into per-day totals for the window.
fn collect_daily(
    slices: &[segment_repo::FocusSlice],
    window: &Window,
) -> Vec<DailyStat> {
    let mut totals: BTreeMap<NaiveDate, i64> = (0..window.days)
        .map(|i| (window.start_day + Duration::days(i as i64), 0))
        .collect();

    for slice in slices {
        let s = slice.started_at.max(window.start);
        let e = slice.ended_at.unwrap_or(window.now).min(window.now);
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

    totals
        .into_iter()
        .map(|(day, focused_seconds)| DailyStat {
            date: day.format("%Y-%m-%d").to_string(),
            focused_seconds,
        })
        .collect()
}

/// Return focused seconds for each day in the requested window (UTC).
/// Optional `subject` limits the result to one subject.
pub(super) async fn daily_stats(
    State(state): State<AppState>,
    Query(q): Query<DaysQuery>,
) -> ApiResult<Json<Vec<DailyStat>>> {
    let w = window(q.days);
    let subject = clean_subject(q.subject);
    let slices = {
        let db = state.db.lock().await;
        segment_repo::focus_slices_since(db.conn(), w.start, w.now, subject.as_deref())?
    };
    Ok(Json(collect_daily(&slices, &w)))
}

/// Return focused seconds per subject for the requested window (UTC).
/// Optional `subject` limits the result to one subject.
pub(super) async fn subject_stats(
    State(state): State<AppState>,
    Query(q): Query<DaysQuery>,
) -> ApiResult<Json<Vec<SubjectStat>>> {
    let w = window(q.days);
    let subject = clean_subject(q.subject);

    let slices = {
        let db = state.db.lock().await;
        segment_repo::focus_slices_since(db.conn(), w.start, w.now, subject.as_deref())?
    };

    let mut totals: BTreeMap<String, i64> = BTreeMap::new();
    for slice in &slices {
        let s = slice.started_at.max(w.start);
        let e = slice.ended_at.unwrap_or(w.now).min(w.now);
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

/// Summary numbers for the dashboard cards in the requested window.
/// Optional `subject` limits the result to one subject.
pub(super) async fn summary_stats(
    State(state): State<AppState>,
    Query(q): Query<DaysQuery>,
) -> ApiResult<Json<SummaryStat>> {
    let w = window(q.days);
    let subject = clean_subject(q.subject);
    let (slices, (session_count, active_session_count)) = {
        let db = state.db.lock().await;
        let slices =
            segment_repo::focus_slices_since(db.conn(), w.start, w.now, subject.as_deref())?;
        let counts = session_repo::counts_in_window(db.conn(), subject.as_deref(), w.start)?;
        (slices, counts)
    };

    let daily = collect_daily(&slices, &w);
    let total_focused_seconds: i64 = daily.iter().map(|d| d.focused_seconds).sum();
    let today_focused_seconds = daily.last().map(|d| d.focused_seconds).unwrap_or(0);
    let average_per_day_seconds = total_focused_seconds / w.days as i64;
    let best_day = daily
        .iter()
        .filter(|d| d.focused_seconds > 0)
        .max_by_key(|d| d.focused_seconds)
        .cloned();
    let subjects: BTreeSet<&str> = slices.iter().map(|s| s.subject.as_str()).collect();

    Ok(Json(SummaryStat {
        days: w.days,
        total_focused_seconds,
        today_focused_seconds,
        average_per_day_seconds,
        session_count,
        active_session_count,
        subject_count: subjects.len() as i64,
        best_day,
    }))
}
