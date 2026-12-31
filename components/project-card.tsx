import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { ChevronDown, ExternalLink, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { RepoStatusRow } from '@/components/repo-status';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { parseRepo } from '@/lib/repo';
import type { Project, Todo } from '@/lib/schema';
import type { RepoStatus } from '@/lib/store';
import { cn } from '@/lib/utils';

type Props = {
  project: Project;
  status: RepoStatus | undefined;
  sortable: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSeen: () => void;
  onTodosChange: (change: (todos: Todo[]) => Todo[]) => void;
};

export function ProjectCard({ project, status, sortable, onEdit, onDelete, onSeen, onTodosChange }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: project.id, disabled: !sortable });
  const [open, setOpen] = useState(false);
  const [newTodo, setNewTodo] = useState('');
  const done = project.todos.filter((todo) => todo.done).length;
  const links = [
    { label: 'Repo', url: project.repoUrl, onClick: onSeen },
    { label: 'Prod', url: project.prodUrl },
    { label: 'Staging', url: project.stagingUrl },
  ].filter((link) => link.url);

  return (
    <article
      ref={setNodeRef}
      // The list has a single column, so only move vertically.
      style={{ transform: transform ? `translateY(${transform.y}px)` : undefined, transition }}
      className={cn(
        'relative space-y-3 bg-card p-3 border rounded-lg text-card-foreground',
        isDragging && 'z-10 shadow-lg',
      )}
    >
      <div className="flex items-start gap-2">
        {sortable && (
          <Button
            ref={setActivatorNodeRef}
            variant="ghost"
            size="icon-xs"
            className="-mr-1 -ml-1.5 text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
            {...attributes}
            {...listeners}
            aria-roledescription="sortable item"
            aria-label={`Drag to reorder ${project.name}`}
            title="Drag to reorder"
          >
            <GripVertical aria-hidden />
          </Button>
        )}
        <h2 className="flex-1 min-w-0 font-semibold text-sm leading-6 wrap-anywhere">{project.name}</h2>
        <Button variant="ghost" size="icon-xs" aria-label={`Edit ${project.name}`} onClick={onEdit}>
          <Pencil aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label={`Delete ${project.name}`} onClick={onDelete}>
          <Trash2 aria-hidden />
        </Button>
      </div>

      {parseRepo(project.repoUrl) && <RepoStatusRow status={status} onSeen={onSeen} />}

      {links.length > 0 && (
        <div className="flex gap-2">
          {links.map(({ label, url, onClick }) => (
            <Button key={label} asChild variant="outline" size="sm" className="flex-1 min-w-0">
              <a href={url} target="_blank" rel="noreferrer" title={url} onClick={onClick}>
                {label} <ExternalLink aria-hidden className="size-3" />
              </a>
            </Button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs">
        <Progress value={project.progress} aria-label="Progress" className="flex-1 h-1.5" />
        <span className="tabular-nums">{project.progress}%</span>
        <Button
          variant="ghost"
          size="xs"
          aria-expanded={open}
          className="-mr-1.5 text-muted-foreground"
          onClick={() => setOpen(!open)}
        >
          {project.todos.length ? `Todos ${done}/${project.todos.length}` : 'Details'}
          <ChevronDown aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
        </Button>
      </div>

      {open && (
        <div className="space-y-3 pt-3 border-t text-sm">
          {project.note && <p className="whitespace-pre-wrap wrap-anywhere">{project.note}</p>}
          {project.todos.length > 0 && (
            <ul className="space-y-2">
              {project.todos.map((todo) => (
                <li key={todo.id}>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <Checkbox
                      className="mt-0.5"
                      checked={todo.done}
                      onCheckedChange={(checked) =>
                        onTodosChange((todos) =>
                          todos.map((t) => (t.id === todo.id ? { ...t, done: checked === true } : t)),
                        )
                      }
                    />
                    <span className={cn('min-w-0 wrap-anywhere', todo.done && 'text-muted-foreground line-through')}>
                      {todo.text}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const text = newTodo.trim();
              if (!text) return;
              onTodosChange((todos) => [...todos, { id: crypto.randomUUID(), text, done: false }]);
              setNewTodo('');
            }}
          >
            <Input
              aria-label="New todo"
              placeholder="Add a todo"
              className="h-8 text-sm"
              value={newTodo}
              onChange={(event) => setNewTodo(event.target.value)}
            />
            <Button type="submit" variant="outline" size="icon-sm" aria-label="Add todo">
              <Plus aria-hidden />
            </Button>
          </form>
        </div>
      )}
    </article>
  );
}
