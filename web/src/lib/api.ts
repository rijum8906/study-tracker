import type {
  ApiErrorBody,
  CreateSubjectRequest,
  DailyStat,
  SessionDetail,
  SessionDto,
  SubjectDto,
  SubjectStat,
  SummaryStat,
} from "@/types/api";
import type { DashboardData, DashboardFilters, SessionFilters, SessionsData } from "@/types/study";

type QueryParams = Record<string, string | number | boolean | null | undefined>;

function buildQuery(params: QueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

/** Convert a date-range option into an ISO `since` time. */
function rangeSince(range: string): string {
  if (!range || range === "all") return "";
  const now = new Date();
  if (range === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }
  const days = Number(range);
  if (!Number.isFinite(days) || days <= 0) return "";
  return new Date(now.getTime() - days * 86400000).toISOString();
}

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error("Cannot reach the server");
  }

  if (res.status === 204) return null as T;

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const body = data as Partial<ApiErrorBody> | null;
    const msg = body && body.error ? body.error : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

async function fetchCurrent(): Promise<SessionDto | null> {
  try {
    return await api<SessionDto>("/api/sessions/current");
  } catch {
    return null;
  }
}

/**
 * Load dashboard data.
 * `days` sets the stats window; `subject` limits stats to one subject.
 */
export async function loadDashboard({
  days = 30,
  subject = "",
}: Partial<DashboardFilters> = {}): Promise<DashboardData> {
  const query = buildQuery({ days, subject });
  const [current, daily, subjects, summary, rawSubjects] = await Promise.all([
    fetchCurrent(),
    api<DailyStat[]>(`/api/stats/daily${query}`),
    api<SubjectStat[]>(`/api/stats/subjects${query}`),
    api<SummaryStat>(`/api/stats/summary${query}`),
    api<SubjectDto[]>("/api/subjects").catch((): SubjectDto[] => []),
  ]);
  const subjectOptions = Array.isArray(rawSubjects) ? rawSubjects : [];

  let currentDetail: SessionDetail | null = null;
  if (current) {
    currentDetail = await api<SessionDetail>(`/api/sessions/${current.id}`).catch(() => null);
  }

  return {
    current,
    currentDetail,
    daily,
    subjects,
    summary,
    subjectOptions,
  };
}

export interface LoadSessionsParams extends Partial<SessionFilters> {
  limit?: number;
  offset?: number;
}

/**
 * Load sessions using backend filters.
 * Supports `q`, `status`, `subject`, `range` (all/today/7/30/90),
 * `sort` (newest/oldest/name), `limit`, and `offset`.
 */
export async function loadSessions({
  q = "",
  status = "",
  subject = "",
  range = "all",
  sort = "newest",
  limit = 200,
  offset = 0,
}: LoadSessionsParams = {}): Promise<SessionsData> {
  const query = buildQuery({
    q: q.trim(),
    status,
    subject,
    since: rangeSince(range),
    sort,
    limit,
    offset,
  });
  const sessions = await api<SessionDto[]>(`/api/sessions${query}`);

  const detailPairs = await Promise.all(
    sessions.map((s) =>
      api<SessionDetail>(`/api/sessions/${s.id}`)
        .then((payload): [number, SessionDetail | null] => [s.id, payload])
        .catch((): [number, SessionDetail | null] => [s.id, null])
    )
  );

  return { sessions, details: new Map<number, SessionDetail | null>(detailPairs) };
}

export async function loadSubjects(q = ""): Promise<SubjectDto[]> {
  const query = buildQuery({ q: q.trim() });
  const subjects = await api<SubjectDto[]>(`/api/subjects${query}`);
  return Array.isArray(subjects) ? subjects : [];
}

export async function createSubject(name: string): Promise<SubjectDto> {
  const body: CreateSubjectRequest = { name };
  return api<SubjectDto>("/api/subjects", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateSubject(id: number, name: string): Promise<SubjectDto> {
  const body: CreateSubjectRequest = { name };
  return api<SubjectDto>(`/api/subjects/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function deleteSubject(id: number): Promise<null> {
  return api<null>(`/api/subjects/${id}`, { method: "DELETE" });
}

export const SESSION_EVENTS = [
  "session_created",
  "session_started",
  "session_paused",
  "session_resumed",
  "session_ended",
  "session_deleted",
  "subject_updated",
  "subject_deleted",
] as const;
