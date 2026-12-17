import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CreateSessionRequest, SubjectDto } from "@/types/api";

interface NewSessionDialogProps {
  open: boolean;
  subjects: SubjectDto[];
  onClose: () => void;
  onCreate: (body: CreateSessionRequest) => Promise<void> | void;
}

export default function NewSessionDialog({
  open,
  subjects,
  onClose,
  onCreate,
}: NewSessionDialogProps) {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSubject = subject.trim();
    if (!cleanName || !cleanSubject) return;

    setSaving(true);
    try {
      const body: CreateSessionRequest = { name: cleanName, subject: cleanSubject };
      const cleanTopic = topic.trim();
      if (cleanTopic) body.topic = cleanTopic;
      await onCreate(body);
      setName("");
      setSubject("");
      setTopic("");
      onClose();
    } catch {
      // The toast shows the error. Keep the dialog open so the user can fix it.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next: boolean) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>New session</DialogTitle>
            <DialogDescription>Create a study session to start tracking focus.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-1.5">
            <Label htmlFor="sessionName">Name</Label>
            <Input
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

          <div className="grid gap-1.5">
            <Label htmlFor="sessionSubject">Subject</Label>
            <Input
              id="sessionSubject"
              type="text"
              placeholder="e.g. Mathematics"
              required
              maxLength={80}
              autoComplete="off"
              list="subject-options"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <datalist id="subject-options">
              {subjects.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="sessionTopic">
              Topic <span className="font-normal text-muted-foreground">optional</span>
            </Label>
            <Input
              id="sessionTopic"
              type="text"
              placeholder="e.g. Limits and derivatives"
              maxLength={160}
              autoComplete="off"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !name.trim() || !subject.trim()}>
              {saving ? "Creating…" : "Create session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
