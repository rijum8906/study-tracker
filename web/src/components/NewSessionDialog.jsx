import { useEffect, useRef, useState } from "react";

export default function NewSessionDialog({ open, subjects = [], onClose, onCreate }) {
  const dialogRef = useRef(null);
  const nameRef = useRef(null);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setName("");
      setSubject("");
      setTopic("");
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
      setTimeout(() => nameRef.current?.focus(), 30);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleSubmit(e) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSubject = subject.trim();
    if (!cleanName || !cleanSubject) return;
    setSaving(true);
    try {
      const body = { name: cleanName, subject: cleanSubject };
      const cleanTopic = topic.trim();
      if (cleanTopic) body.topic = cleanTopic;
      await onCreate(body);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <form onSubmit={handleSubmit}>
        <div className="modal-head">
          <h2>New session</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Close">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="field">
          <label htmlFor="sessionName">Name</label>
          <input
            ref={nameRef}
            id="sessionName"
            type="text"
            placeholder="e.g. Calculus revision"
            required
            maxLength={120}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="sessionSubject">Subject</label>
          <input
            id="sessionSubject"
            type="text"
            placeholder="e.g. Mathematics"
            required
            maxLength={80}
            autoComplete="off"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            list="subject-options"
          />
          <datalist id="subject-options">
            {subjects.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <label htmlFor="sessionTopic">
            Topic <span className="optional">optional</span>
          </label>
          <input
            id="sessionTopic"
            type="text"
            placeholder="e.g. Limits and derivatives"
            maxLength={160}
            autoComplete="off"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </div>

        <div className="modal-actions">
          <button className="btn ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={saving}>
            {saving ? "Creating…" : "Create session"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
