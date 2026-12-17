// Types that mirror `backend/src/api/dto.rs`.

export type SessionStatus = "created" | "running" | "paused" | "ended";

export type SessionAction = "start" | "pause" | "resume" | "end" | "delete";

export type SessionSort = "newest" | "oldest" | "name";

// ---------- response DTOs ----------

export interface SubjectDto {
  id: number;
  name: string;
  /** RFC 3339 timestamp from the backend. */
  created_at: string;
  session_count: number;
  /** Focused seconds in the last 30 days. */
  focused_seconds: number;
}

export interface SessionDto {
  id: number;
  subject_id: number;
  name: string;
  subject: string;
  topic: string | null;
  status: SessionStatus;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
}

export interface SegmentDto {
  id: number;
  session_id: number;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
}

/** `SessionDetail` flattens `session` (`SessionDto`) and adds these fields. */
export interface SessionDetail extends SessionDto {
  focused_seconds: number;
  segments: SegmentDto[];
}

export interface DailyStat {
  date: string;
  focused_seconds: number;
}

export interface SubjectStat {
  subject: string;
  focused_seconds: number;
}

export interface SummaryStat {
  days: number;
  total_focused_seconds: number;
  today_focused_seconds: number;
  average_per_day_seconds: number;
  session_count: number;
  active_session_count: number;
  subject_count: number;
  best_day: DailyStat | null;
}

export interface ApiErrorBody {
  error: string;
}

// ---------- request / query types ----------

export interface CreateSubjectRequest {
  name: string;
}

export interface CreateSessionRequest {
  name: string;
  subject: string;
  topic?: string | null;
}

export interface SubjectListQuery {
  q?: string;
}

export interface ListQuery {
  status?: SessionStatus | "";
  subject?: string;
  q?: string;
  sort?: SessionSort | "";
  since?: string;
  before?: string;
  limit?: number;
  offset?: number;
}

export interface DeleteQuery {
  force?: boolean;
}

export interface DaysQuery {
  days?: number;
  subject?: string;
}
