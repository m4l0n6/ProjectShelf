import { useState } from 'react';
import { FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { Idea } from '@/lib/schema';

type IdeaInput = Pick<Idea, 'title' | 'note'>;

export function IdeaForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: IdeaInput;
  onSubmit: (input: IdeaInput, done: () => void) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [note, setNote] = useState(initial?.note ?? '');

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        // Keep the typed text until the save succeeds.
        onSubmit({ title: title.trim(), note: note.trim() }, () => {
          setTitle('');
          setNote('');
        });
      }}
    >
      <Input
        aria-label="Idea title"
        placeholder="What's on your mind?"
        autoFocus={!!initial}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <Textarea
        aria-label="Notes"
        placeholder="Notes (optional)"
        className="min-h-14"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!title.trim()}>
          Save idea
        </Button>
      </div>
    </form>
  );
}

export function IdeaCard({
  idea,
  onEdit,
  onDelete,
  onConvert,
}: {
  idea: Idea;
  onEdit: (input: IdeaInput, done: () => void) => void;
  onDelete: () => void;
  onConvert: () => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <article className="space-y-2 bg-card p-3 border rounded-lg text-card-foreground">
      {editing ? (
        <IdeaForm
          initial={idea}
          onCancel={() => setEditing(false)}
          onSubmit={(input) => onEdit(input, () => setEditing(false))}
        />
      ) : (
        <>
          <div className="flex items-start gap-2">
            <h2 className="flex-1 min-w-0 font-semibold text-sm leading-6 wrap-anywhere">{idea.title}</h2>
            <Button variant="ghost" size="icon-xs" aria-label={`Edit ${idea.title}`} onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={`Delete ${idea.title}`} onClick={onDelete}>
              <Trash2 aria-hidden />
            </Button>
          </div>
          {idea.note && <p className="text-sm whitespace-pre-wrap wrap-anywhere">{idea.note}</p>}
          <Button variant="outline" size="sm" className="w-full" onClick={onConvert}>
            <FolderPlus aria-hidden /> Convert to project
          </Button>
        </>
      )}
    </article>
  );
}
