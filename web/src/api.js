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

export async function loadDashboard() {
  const [sessions, current, daily, subjects, rawSubjects] = await Promise.all([
    api("/api/sessions?limit=100"),
    fetchCurrent(),
    api("/api/stats/daily?days=30"),
    api("/api/stats/subjects?days=30"),
    api("/api/subjects").catch(() => []),
  ]);
  const subjectOptions = Array.isArray(rawSubjects) ? rawSubjects : [];

  const detailPairs = await Promise.all(
    sessions.map((s) =>
      api(`/api/sessions/${s.id}`)
        .then((payload) => [s.id, payload])
        .catch(() => [s.id, null])
    )
  );
  const details = new Map(detailPairs);

  let currentDetail = null;
  if (current) {
    currentDetail = details.get(current.id) || null;
    if (!currentDetail) {
      currentDetail = await api(`/api/sessions/${current.id}`).catch(() => null);
    }
  }

  return { sessions, current, currentDetail, daily, subjects, subjectOptions, details };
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
