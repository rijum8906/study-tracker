import { useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatDuration } from "@/lib/format";
import type { SubjectDto } from "@/types/api";

interface SubjectsPageProps {
  subjects: SubjectDto[];
  onCreate: (name: string) => Promise<void> | void;
  onUpdate: (id: number, name: string) => Promise<void> | void;
  onDelete: (id: number) => Promise<void> | void;
}

export default function SubjectsPage({
  subjects,
  onCreate,
  onUpdate,
  onDelete,
}: SubjectsPageProps) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const query = search.trim().toLowerCase();
  const visible = query
    ? subjects.filter((s) => s.name.toLowerCase().includes(query))
    : subjects;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setSaving(true);
    try {
      await onCreate(clean);
      setName("");
    } catch {
      // The toast shows the error.
    } finally {
      setSaving(false);
    }
  }

  function startEdit(s: SubjectDto) {
    setEditingId(s.id);
    setEditName(s.name);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName("");
  }

  async function saveEdit(s: SubjectDto) {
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
      // The toast shows the error. Keep the input open so the user can fix it.
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(s: SubjectDto) {
    const ok = window.confirm(`Delete subject "${s.name}"?`);
    if (!ok) return;
    setBusyId(s.id);
    try {
      await onDelete(s.id);
    } catch {
      // The toast shows the error.
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-5">
      <Card className="gap-0 py-5 shadow-sm shadow-foreground/5" aria-label="Create subject">
        <CardHeader className="px-5">
          <h2 className="text-base font-bold">Add a subject</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Subjects group your study sessions. Names ignore upper and lower case.
          </p>
        </CardHeader>
        <CardContent className="mt-4 px-5">
          <form className="flex flex-wrap items-end gap-2.5" onSubmit={handleSubmit}>
            <div className="grid min-w-[220px] flex-1 gap-1.5">
              <Label htmlFor="newSubjectName">Subject name</Label>
              <Input
                id="newSubjectName"
                type="text"
                placeholder="e.g. Mathematics"
                required
                maxLength={80}
                autoComplete="off"
                className="bg-card"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={saving || !name.trim()}>
              <Plus /> {saving ? "Adding…" : "Add subject"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="gap-0 overflow-hidden py-0 shadow-sm shadow-foreground/5" aria-label="Subjects">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="text-base font-bold">Subjects</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {visible.length}
              {query ? ` of ${subjects.length}` : ""}{" "}
              {subjects.length === 1 ? "subject" : "subjects"}
            </p>
          </div>
          {subjects.length > 0 && (
            <div className="relative w-full sm:w-[240px]">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Search subjects"
                aria-label="Search subjects"
                maxLength={80}
                autoComplete="off"
                className="bg-card pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </CardHeader>

        <CardContent className="px-0">
          {subjects.length === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center px-6 py-14 text-center text-sm text-muted-foreground">
              <strong className="mb-1 block text-foreground">No subjects yet</strong>
              Add your first subject above.
            </div>
          ) : visible.length === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center px-6 py-14 text-center text-sm text-muted-foreground">
              <strong className="mb-1 block text-foreground">
                No subjects match &quot;{search.trim()}&quot;
              </strong>
              Try a different name.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-11 pl-5 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Subject</TableHead>
                  <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Created</TableHead>
                  <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Sessions</TableHead>
                  <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Focused (30 days)</TableHead>
                  <TableHead className="h-11 pr-5 text-right text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((s) => {
                  const count = s.session_count || 0;
                  const editing = editingId === s.id;
                  return (
                    <TableRow key={s.id} className="hover:bg-muted/40">
                      <TableCell className="pl-5">
                        {editing ? (
                          <Input
                            aria-label={`New name for ${s.name}`}
                            maxLength={80}
                            autoComplete="off"
                            autoFocus
                            className="h-8 max-w-[220px]"
                            value={editName}
                            disabled={savingEdit}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void saveEdit(s);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelEdit();
                              }
                            }}
                          />
                        ) : (
                          <Badge variant="secondary">{s.name}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {formatDateTime(s.created_at)}
                      </TableCell>
                      <TableCell className="tabular-nums">{count}</TableCell>
                      <TableCell className="tabular-nums">
                        {formatDuration(s.focused_seconds || 0)}
                      </TableCell>
                      <TableCell className="pr-5 text-right">
                        {editing ? (
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={savingEdit || !editName.trim()}
                              onClick={() => void saveEdit(s)}
                            >
                              <Check /> {savingEdit ? "Saving…" : "Save"}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={savingEdit}
                              onClick={cancelEdit}
                            >
                              <X /> Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busyId === s.id}
                              onClick={() => startEdit(s)}
                            >
                              <Pencil /> Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={busyId === s.id || count > 0}
                              title={
                                count > 0
                                  ? "This subject has sessions. Delete those sessions first."
                                  : "Delete this subject"
                              }
                              onClick={() => void handleDelete(s)}
                            >
                              <Trash2 /> {busyId === s.id ? "Deleting…" : "Delete"}
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
