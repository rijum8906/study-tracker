import { useState } from "react";
import { formatDateTime, formatDuration } from "../utils.js";

export default function SubjectsPage({ subjects, onCreate, onUpdate, onDelete }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const query = search.trim().toLowerCase();
  const visible = query
    ? subjects.filter((s) => s.name.toLowerCase().includes(query))
    : subjects;

  async function handleSubmit(e) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setSaving(true);
    try {
      await onCreate(clean);
      setName("");
    } catch {
      // App shows the error toast.
    } finally {
      setSaving(false);
    }
  }

  function startEdit(s) {
    setEditingId(s.id);
    setEditName(s.name);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName("");
  }

  async function saveEdit(s) {
    const clean = editName.trim();
    if (!clean) return;
    if (clean === s.name) {
      cancelEdit();
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdate(s.id, clean);
      cancelEdit();
    } catch {
      // App shows the error toast. Keep the input open so the user can fix it.
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(s) {
    const ok = window.confirm(`Delete subject "${s.name}"?`);
    if (!ok) return;
    setBusyId(s.id);
    try {
      await onDelete(s.id);
    } catch {
      // App shows the error toast.
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page">
      <section className="card subject-create-card" aria-label="Create subject">
        <div className="card-header">
          <div>
            <h2>Add a subject</h2>
            <p>Subjects group your study sessions. Names ignore upper and lower case.</p>
          </div>
        </div>
        <form className="subject-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="e.g. Mathematics"
            aria-label="Subject name"
            required
            maxLength={80}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn primary" type="submit" disabled={saving || !name.trim()}>
            {saving ? "Adding…" : "Add subject"}
          </button>
        </form>
      </section>

      <section className="card table-card" aria-label="Subjects">
        <div className="card-header table-header">
          <div>
            <h2>Subjects</h2>
            <p>
              {visible.length}
              {query ? ` of ${subjects.length}` : ""}{" "}
              {subjects.length === 1 ? "subject" : "subjects"}
            </p>
          </div>
          {subjects.length > 0 && (
            <div className="table-tools">
              <input
                className="filter-search"
                type="search"
                placeholder="Search subjects"
                aria-label="Search subjects"
                maxLength={80}
                autoComplete="off"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        {subjects.length === 0 ? (
          <div className="empty">
            <div className="empty-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="28"
                height="28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 5h16v14H4z" />
                <path d="M4 9h16M9 9v10" />
              </svg>
            </div>
            <h3>No subjects yet</h3>
            <p>Add your first subject above.</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty">
            <h3>No subjects match "{search.trim()}"</h3>
            <p>Try a different name.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="subjects-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Created</th>
                  <th>Sessions</th>
                  <th>Focused (30 days)</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => {
                  const count = s.session_count || 0;
                  const editing = editingId === s.id;
                  return (
                    <tr key={s.id}>
                      <td>
                        {editing ? (
                          <input
                            className="subject-edit-input"
                            type="text"
                            aria-label={`New name for ${s.name}`}
                            maxLength={80}
                            autoComplete="off"
                            autoFocus
                            value={editName}
                            disabled={savingEdit}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                saveEdit(s);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelEdit();
                              }
                            }}
                          />
                        ) : (
                          <span className="subject-chip">{s.name}</span>
                        )}
                      </td>
                      <td className="time-cell">{formatDateTime(s.created_at)}</td>
                      <td className="focus-cell">{count}</td>
                      <td className="focus-cell">
                        {formatDuration(s.focused_seconds || 0)}
                      </td>
                      <td className="align-right">
                        {editing ? (
                          <div className="row-actions">
                            <button
                              className="btn subtle good"
                              type="button"
                              disabled={savingEdit || !editName.trim()}
                              onClick={() => saveEdit(s)}
                            >
                              {savingEdit ? "Saving…" : "Save"}
                            </button>
                            <button
                              className="btn subtle"
                              type="button"
                              disabled={savingEdit}
                              onClick={cancelEdit}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="row-actions">
                            <button
                              className="btn subtle"
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => startEdit(s)}
                            >
                              Edit
                            </button>
                            <button
                              className="btn subtle danger"
                              type="button"
                              disabled={busyId === s.id || count > 0}
                              title={
                                count > 0
                                  ? "This subject has sessions. Delete those sessions first."
                                  : "Delete this subject"
                              }
                              onClick={() => handleDelete(s)}
                            >
                              {busyId === s.id ? "Deleting…" : "Delete"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
