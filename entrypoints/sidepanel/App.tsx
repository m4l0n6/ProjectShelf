import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { browser } from 'wxt/browser';
import { Download, EllipsisVertical, KeyRound, Moon, Plus, RefreshCw, Search, Sun, Upload, X } from 'lucide-react';
import { z } from 'zod';
import { IdeaCard, IdeaForm } from '@/components/ideas';
import { ProjectCard } from '@/components/project-card';
import { ProjectForm } from '@/components/project-form';
import { SortableProjects } from '@/components/sortable-projects';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useStorageItem } from '@/lib/queries';
import { parseRepo } from '@/lib/repo';
import { backupSchema, GROUP_LABEL, type Backup, type Group, type Idea, type Project } from '@/lib/schema';
import { matches } from '@/lib/search';
import {
  addIdea,
  addProject,
  editIdea,
  editProject,
  ideasItem,
  importBackup,
  isNewCommit,
  markSeen,
  moveProject,
  projectsItem,
  removeIdea,
  removeProject,
  statusesItem,
  update,
} from '@/lib/store';
import { isDark, setTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

type Tab = Group | 'ideas';
type Editor = { kind: 'new'; group: Group } | { kind: 'edit'; project: Project } | { kind: 'convert'; idea: Idea };
type Deleting = { name: string; run: () => Promise<void> };

const GROUPS = Object.keys(GROUP_LABEL) as Group[];
const TABS: Tab[] = [...GROUPS, 'ideas'];

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const summary = (projects: Project[], ideas: Idea[]) =>
  `${plural(projects.length, 'project')} and ${plural(ideas.length, 'idea')}`;

function exportBackup(projects: Project[], ideas: Idea[]) {
  const backup: Backup = { version: 1, exportedAt: new Date().toISOString(), projects, ideas };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `projectshelf-${backup.exportedAt.slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function readBackup(file: File) {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const result = backupSchema.safeParse(json);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  throw new Error(`This file is not a valid export (${z.core.toDotPath(issue.path)}: ${issue.message}).`);
}

export default function App() {
  const client = useQueryClient();
  const projects = useStorageItem(projectsItem);
  const ideas = useStorageItem(ideasItem);
  const statuses = useStorageItem(statusesItem);

  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t === localStorage.getItem('tab')) ?? 'personal');
  const [query, setQuery] = useState('');
  const [dark, setDark] = useState(isDark);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [importing, setImporting] = useState<Backup | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Every write goes through here, so errors always show up in one place.
  const save = useMutation({ mutationFn: (job: () => Promise<unknown>) => job() });
  const refresh = useMutation({ mutationFn: () => browser.runtime.sendMessage({ type: 'sync' }) });
  const error = save.error ?? refresh.error;

  if (!projects || !ideas || !statuses) return null;

  const statusOf = (project: Project) => {
    const repo = parseRepo(project.repoUrl);
    return repo ? statuses[repo.key] : undefined;
  };
  const seen = (project: Project) => {
    const status = statusOf(project);
    const repo = parseRepo(project.repoUrl);
    if (repo && status && isNewCommit(status)) save.mutate(() => markSeen(repo.key));
  };
  const move = (id: string, overId: string) => {
    const reorder = (list: Project[]) => moveProject(list, id, overId);
    // Reorder on screen right away. Waiting for the write would make the card snap back for a moment.
    client.setQueryData([projectsItem.key], reorder(projects));
    save.mutate(() => update(projectsItem, reorder), {
      onError: () => client.invalidateQueries({ queryKey: [projectsItem.key] }),
    });
  };
  const changeTab = (next: Tab) => {
    localStorage.setItem('tab', next);
    setTab(next);
  };

  if (editor) {
    const close = () => setEditor(null);
    return (
      <div className="flex flex-col h-screen">
        <ProjectForm
          title={editor.kind === 'edit' ? 'Edit project' : editor.kind === 'convert' ? 'Convert to project' : 'Add project'}
          initial={
            editor.kind === 'edit'
              ? editor.project
              : editor.kind === 'convert'
                ? { name: editor.idea.title, note: editor.idea.note }
                : { group: editor.group }
          }
          saving={save.isPending}
          onCancel={() => {
            save.reset();
            close();
          }}
          onSubmit={(input) =>
            save.mutate(
              async () => {
                if (editor.kind === 'edit') return editProject(editor.project.id, () => input);
                await addProject(input);
                if (editor.kind === 'convert') await removeIdea(editor.idea.id);
              },
              {
                onSuccess: () => {
                  changeTab(input.group);
                  close();
                },
              },
            )
          }
        />
        {save.error && (
          <p role="alert" className="px-3 pb-3 text-destructive text-sm">
            Could not save: {save.error.message}
          </p>
        )}
      </div>
    );
  }

  const shownIdeas = ideas.filter((idea) => matches(query, idea.title, idea.note));
  const shownProjects = projects.filter((p) =>
    matches(query, p.name, p.note, p.repoUrl, p.prodUrl, p.stagingUrl, ...p.todos.map((todo) => todo.text)),
  );
  const inGroup = (group: Group) => shownProjects.filter((p) => p.group === group);
  const count: Record<Tab, number> = {
    personal: inGroup('personal').length,
    company: inGroup('company').length,
    ideas: shownIdeas.length,
  };
  const label = (t: Tab) => (t === 'ideas' ? 'Ideas' : GROUP_LABEL[t]);
  const elsewhere = TABS.filter((t) => t !== tab && count[t] > 0);

  const noResults = (
    <div className="space-y-2 py-6 text-muted-foreground text-sm text-center">
      <p>No matches for “{query.trim()}” in this tab.</p>
      {elsewhere.map((t) => (
        <Button key={t} variant="outline" size="sm" className="mx-1" onClick={() => changeTab(t)}>
          Show {count[t]} in {label(t)}
        </Button>
      ))}
    </div>
  );

  return (
    <Tabs value={tab} onValueChange={(value) => changeTab(value as Tab)} className="gap-0 h-screen">
      <header className="space-y-2 p-3 border-b shrink-0">
        <div className="flex items-center gap-1">
          <h1 className="flex-1 font-semibold text-sm">ProjectShelf</h1>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh repo status"
            title="Refresh repo status"
            disabled={refresh.isPending}
            onClick={() => refresh.mutate()}
          >
            <RefreshCw aria-hidden className={cn(refresh.isPending && 'animate-spin')} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Menu">
                <EllipsisVertical aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => exportBackup(projects, ideas)}>
                <Download aria-hidden /> Export JSON
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
                <Upload aria-hidden /> Import JSON
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void browser.runtime.openOptionsPage()}>
                <KeyRound aria-hidden /> Token settings
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setTheme(!dark);
                  setDark(!dark);
                }}
              >
                {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
                {dark ? 'Light mode' : 'Dark mode'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = ''; // so picking the same file again still fires
              if (file) save.mutate(async () => setImporting(await readBackup(file)));
            }}
          />
        </div>

        <div className="relative">
          <Search aria-hidden className="top-1/2 left-2.5 absolute size-4 text-muted-foreground -translate-y-1/2" />
          <Input
            aria-label="Search projects and ideas"
            placeholder="Search names, links, notes"
            className="px-8"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Clear search"
              className="top-1/2 right-1.5 absolute -translate-y-1/2"
              onClick={() => setQuery('')}
            >
              <X aria-hidden />
            </Button>
          )}
        </div>

        <TabsList className="w-full">
          {TABS.map((t) => {
            const own = t === 'ideas' ? [] : projects.filter((p) => p.group === t).map(statusOf);
            const failed = own.some((s) => s?.pipeline === 'failed');
            const fresh = own.some((s) => s && isNewCommit(s));
            return (
              <TabsTrigger key={t} value={t} className="gap-1 px-1 min-w-0 text-xs">
                {label(t)}
                <span className="tabular-nums opacity-60">{count[t]}</span>
                {(failed || fresh) && (
                  <span
                    role="img"
                    aria-label={failed ? 'Pipeline failed' : 'New commits'}
                    className={cn('rounded-full size-1.5', failed ? 'bg-destructive' : 'bg-info')}
                  />
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-2 px-3 py-2 border-b text-destructive text-sm">
          <p className="flex-1 min-w-0 wrap-anywhere">{error.message}</p>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Dismiss"
            onClick={() => {
              save.reset();
              refresh.reset();
            }}
          >
            <X aria-hidden />
          </Button>
        </div>
      )}

      {GROUPS.map((group) => (
        <TabsContent key={group} value={group} className="space-y-3 p-3 min-h-0 overflow-y-auto">
          <Button variant="outline" className="w-full" onClick={() => setEditor({ kind: 'new', group })}>
            <Plus aria-hidden /> Add project
          </Button>
          <SortableProjects projects={inGroup(group)} onMove={move}>
            {inGroup(group).map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                status={statusOf(project)}
                // There is no order to change while filtering or with a single card.
                sortable={!query.trim() && count[group] > 1}
                onEdit={() => setEditor({ kind: 'edit', project })}
                onDelete={() => setDeleting({ name: project.name, run: () => removeProject(project.id) })}
                onSeen={() => seen(project)}
                onTodosChange={(change) =>
                  save.mutate(() => editProject(project.id, (p) => ({ todos: change(p.todos) })))
                }
              />
            ))}
          </SortableProjects>
          {!count[group] &&
            (query.trim() ? (
              noResults
            ) : (
              <p className="py-6 text-muted-foreground text-sm text-center">
                No projects yet. Add your first one to open its repo and deployments in one click.
              </p>
            ))}
        </TabsContent>
      ))}

      <TabsContent value="ideas" className="space-y-3 p-3 min-h-0 overflow-y-auto">
        <IdeaForm onSubmit={(input, done) => save.mutate(() => addIdea(input), { onSuccess: done })} />
        {shownIdeas.map((idea) => (
          <IdeaCard
            key={idea.id}
            idea={idea}
            onEdit={(input, done) => save.mutate(() => editIdea(idea.id, input), { onSuccess: done })}
            onDelete={() => setDeleting({ name: idea.title, run: () => removeIdea(idea.id) })}
            onConvert={() => setEditor({ kind: 'convert', idea })}
          />
        ))}
        {!count.ideas && query.trim() && noResults}
      </TabsContent>

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base wrap-anywhere">Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => deleting && save.mutate(deleting.run)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!importing} onOpenChange={(open) => !open && setImporting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">
              Import {importing && summary(importing.projects, importing.ideas)}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Merge keeps your current data and lets the file win on duplicates. Replace deletes
              everything you have now ({summary(projects, ideas)}).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => importing && save.mutate(() => importBackup(importing, 'replace'))}
            >
              Replace all
            </AlertDialogAction>
            <AlertDialogAction onClick={() => importing && save.mutate(() => importBackup(importing, 'merge'))}>
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Tabs>
  );
}
