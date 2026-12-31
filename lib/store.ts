import { storage, type WxtStorageItem } from 'wxt/utils/storage';
import type { RepoSnapshot } from './git-status';
import type { Provider } from './repo';
import type { Backup, Idea, Project, ProjectInput } from './schema';

export type RepoStatus = RepoSnapshot & {
  checkedAt: number | null;
  /** Last commit the user has seen. If it differs from the current one, there is a new commit. */
  seenSha: string | null;
  error: string | null;
};

export const projectsItem = storage.defineItem<Project[]>('local:projects', { fallback: [] });
export const ideasItem = storage.defineItem<Idea[]>('local:ideas', { fallback: [] });
export const tokensItem = storage.defineItem<Record<Provider, string>>('local:tokens', {
  fallback: { github: '', gitlab: '' },
});
/** Keyed by Repo.key, so projects sharing a repo only cost one API check. */
export const statusesItem = storage.defineItem<Record<string, RepoStatus>>('local:statuses', {
  fallback: {},
});

export const isNewCommit = (status: RepoStatus) =>
  !!status.commit && status.commit.sha !== status.seenSha;

/** Reads and writes under a shared lock so the side panel and background never overwrite each other. */
export async function update<T>(
  item: WxtStorageItem<T, Record<string, unknown>>,
  change: (value: T) => T,
) {
  await navigator.locks.request(item.key, async () => {
    await item.setValue(change(await item.getValue()));
  });
}

export function addProject(input: ProjectInput) {
  const now = Date.now();
  const project: Project = { ...input, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
  return update(projectsItem, (list) => [project, ...list]);
}

export function editProject(id: string, change: (project: Project) => Partial<ProjectInput>) {
  return update(projectsItem, (list) =>
    list.map((p) => (p.id === id ? { ...p, ...change(p), updatedAt: Date.now() } : p)),
  );
}

export const removeProject = (id: string) =>
  update(projectsItem, (list) => list.filter((p) => p.id !== id));

/** Moves a project to another one's position. List order is display order. */
export function moveProject(list: Project[], id: string, overId: string) {
  const from = list.findIndex((p) => p.id === id);
  const to = list.findIndex((p) => p.id === overId);
  if (from < 0 || to < 0) return list;
  const next = list.filter((p) => p.id !== id);
  next.splice(to, 0, list[from]!);
  return next;
}

export function addIdea(input: Pick<Idea, 'title' | 'note'>) {
  const idea: Idea = { ...input, id: crypto.randomUUID(), createdAt: Date.now() };
  return update(ideasItem, (list) => [idea, ...list]);
}

export const editIdea = (id: string, input: Pick<Idea, 'title' | 'note'>) =>
  update(ideasItem, (list) => list.map((i) => (i.id === id ? { ...i, ...input } : i)));

export const removeIdea = (id: string) =>
  update(ideasItem, (list) => list.filter((i) => i.id !== id));

export const markSeen = (repoKey: string) =>
  update(statusesItem, (all) => {
    const status = all[repoKey];
    if (!status?.commit) return all;
    return { ...all, [repoKey]: { ...status, seenSha: status.commit.sha } };
  });

/** Merges by id: incoming items win, items that only exist locally are kept. */
export function mergeById<T extends { id: string }>(current: T[], incoming: T[]) {
  const merged = new Map(current.map((x) => [x.id, x]));
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()];
}

export async function importBackup(backup: Backup, mode: 'merge' | 'replace') {
  await update(projectsItem, (list) => mergeById(mode === 'merge' ? list : [], backup.projects));
  await update(ideasItem, (list) => mergeById(mode === 'merge' ? list : [], backup.ideas));
}
