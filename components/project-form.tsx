import { useState, type ReactNode } from 'react';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { GROUP_LABEL, projectInputSchema, type Group, type ProjectInput } from '@/lib/schema';

const EMPTY: ProjectInput = {
  name: '',
  group: 'personal',
  repoUrl: '',
  prodUrl: '',
  stagingUrl: '',
  note: '',
  todos: [],
  progress: 0,
};

const LINKS = [
  { key: 'repoUrl', label: 'Repo link', placeholder: 'github.com/owner/repo' },
  { key: 'prodUrl', label: 'Prod link', placeholder: 'app.example.com' },
  { key: 'stagingUrl', label: 'Staging link', placeholder: 'staging.example.com' },
] as const;

type Errors = Partial<Record<keyof ProjectInput, string[]>>;

function Field({ id, label, errors, children }: { id: string; label: string; errors?: string[]; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {errors && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-xs">
          {errors[0]}
        </p>
      )}
    </div>
  );
}

export function ProjectForm({
  title,
  initial,
  saving,
  onCancel,
  onSubmit,
}: {
  title: string;
  initial: Partial<ProjectInput>;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (input: ProjectInput) => void;
}) {
  const [value, setValue] = useState<ProjectInput>({ ...EMPTY, ...initial });
  const [newTodo, setNewTodo] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  const set = (change: Partial<ProjectInput>) => {
    setValue((prev) => ({ ...prev, ...change }));
    // Editing a field clears its previous error.
    setErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(change).map((key) => [key, undefined])) }));
  };
  const withNewTodo = (todos: ProjectInput['todos']) =>
    newTodo.trim() ? [...todos, { id: crypto.randomUUID(), text: newTodo.trim(), done: false }] : todos;
  const addTodo = () => {
    set({ todos: withNewTodo(value.todos) });
    setNewTodo('');
  };
  const invalid = (key: keyof ProjectInput) => ({
    'aria-invalid': !!errors[key],
    'aria-describedby': errors[key] ? `${key}-error` : undefined,
  });

  const submit = () => {
    // Keep a todo that was typed but not added yet, and drop empty ones.
    const todos = withNewTodo(value.todos).filter((todo) => todo.text.trim());
    const result = projectInputSchema.safeParse({ ...value, todos });
    if (result.success) return onSubmit(result.data);
    const found: Errors = z.flattenError(result.error).fieldErrors;
    setErrors(found);
    document.getElementById(Object.keys(found)[0] ?? '')?.focus();
  };

  return (
    <form
      noValidate
      className="flex flex-col flex-1 min-h-0"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <header className="flex items-center gap-1 px-2 py-2 border-b shrink-0">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Back" onClick={onCancel}>
          <ArrowLeft aria-hidden />
        </Button>
        <h1 className="font-semibold text-sm">{title}</h1>
      </header>

      <div className="flex-1 space-y-4 p-3 min-h-0 overflow-y-auto">
        <Field id="name" label="Project name" errors={errors.name}>
          <Input id="name" autoFocus value={value.name} onChange={(e) => set({ name: e.target.value })} {...invalid('name')} />
        </Field>

        <div role="group" aria-label="Group" className="gap-2 grid grid-cols-2">
          {(Object.keys(GROUP_LABEL) as Group[]).map((group) => (
            <Button
              key={group}
              type="button"
              size="sm"
              variant={value.group === group ? 'default' : 'outline'}
              aria-pressed={value.group === group}
              onClick={() => set({ group })}
            >
              {GROUP_LABEL[group]}
            </Button>
          ))}
        </div>

        {LINKS.map(({ key, label, placeholder }) => (
          <Field key={key} id={key} label={label} errors={errors[key]}>
            <Input
              id={key}
              inputMode="url"
              spellCheck={false}
              placeholder={placeholder}
              value={value[key]}
              onChange={(e) => set({ [key]: e.target.value })}
              {...invalid(key)}
            />
          </Field>
        ))}

        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="font-medium">Progress</span>
            <span className="tabular-nums">{value.progress}%</span>
          </div>
          <Slider
            aria-label="Progress"
            step={5}
            value={[value.progress]}
            onValueChange={([progress]) => set({ progress })}
          />
        </div>

        <Field id="note" label="Notes">
          <Textarea id="note" value={value.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>

        <Field id="todos" label="Todos" errors={errors.todos}>
          {value.todos.map((todo) => {
            const edit = (change: Partial<typeof todo>) =>
              set({ todos: value.todos.map((t) => (t.id === todo.id ? { ...t, ...change } : t)) });
            return (
              <div key={todo.id} className="flex items-center gap-2">
                <Checkbox
                  aria-label={`Done: ${todo.text}`}
                  checked={todo.done}
                  onCheckedChange={(checked) => edit({ done: checked === true })}
                />
                <Input
                  aria-label="Todo text"
                  className="h-8"
                  value={todo.text}
                  onChange={(e) => edit({ text: e.target.value })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove todo: ${todo.text}`}
                  onClick={() => set({ todos: value.todos.filter((t) => t.id !== todo.id) })}
                >
                  <X aria-hidden />
                </Button>
              </div>
            );
          })}
          <div className="flex gap-2">
            <Input
              id="todos"
              className="h-8"
              placeholder="Add a todo"
              value={newTodo}
              onChange={(e) => setNewTodo(e.target.value)}
              onKeyDown={(e) => {
                // isComposing: while an IME is composing, Enter only commits the text.
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                addTodo();
              }}
            />
            <Button type="button" variant="outline" size="icon-sm" aria-label="Add todo" onClick={addTodo}>
              <Plus aria-hidden />
            </Button>
          </div>
        </Field>
      </div>

      <footer className="flex gap-2 p-3 border-t shrink-0">
        <Button type="button" variant="outline" className="flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" disabled={saving}>
          Save project
        </Button>
      </footer>
    </form>
  );
}
