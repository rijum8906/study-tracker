function buildQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

/** Convert a date-range option into an ISO `since` time. */
function rangeSince(range) {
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

export async function api(path, options = {}) {
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error("Cannot reach the server");
  }

  if (res.status === 204) return null;

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg = data && data.error ? data.error : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

async function fetchCurrent() {
  try {
    return await api("/api/sessions/current");
  } catch {
    return null;
  }
}

/**
 * Load dashboard data.
 * `days` sets the stats window; `subject` limits stats to one subject.
 */
export async function loadDashboard({ days = 30, subject = "" } = {}) {
  const query = buildQuery({ days, subject });
  const [current, daily, subjects, summary, rawSubjects] = await Promise.all([
    fetchCurrent(),
    api(`/api/stats/daily${query}`),
    api(`/api/stats/subjects${query}`),
    api(`/api/stats/summary${query}`),
    api("/api/subjects").catch(() => []),
  ]);
  const subjectOptions = Array.isArray(rawSubjects) ? rawSubjects : [];

  let currentDetail = null;
  if (current) {
    currentDetail = await api(`/api/sessions/${current.id}`).catch(() => null);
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
} = {}) {
  const query = buildQuery({
    q: q.trim(),
    status,
    subject,
    since: rangeSince(range),
    sort,
    limit,
    offset,
  });
  const sessions = await api(`/api/sessions${query}`);

  const detailPairs = await Promise.all(
    sessions.map((s) =>
      api(`/api/sessions/${s.id}`)
        .then((payload) => [s.id, payload])
        .catch(() => [s.id, null])
    )
  );

  return { sessions, details: new Map(detailPairs) };
}

export async function loadSubjects(q = "") {
  const query = buildQuery({ q: q.trim() });
  const subjects = await api(`/api/subjects${query}`);
  return Array.isArray(subjects) ? subjects : [];
}

export async function createSubject(name) {
  return api("/api/subjects", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function updateSubject(id, name) {
  return api(`/api/subjects/${id}`, {
    method: "PUT",
    body: JSON.stringify({ name }),
  });
}

export async function deleteSubject(id) {
  return api(`/api/subjects/${id}`, { method: "DELETE" });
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
];
