import { browser } from 'wxt/browser';
import { fetchRepo, type RepoSnapshot } from './git-status';
import { parseRepo, type Repo } from './repo';
import type { Project } from './schema';
import {
  isNewCommit,
  projectsItem,
  statusesItem,
  tokensItem,
  update,
  type RepoStatus,
} from './store';

const PARALLEL = 5;
/** Without a token GitHub allows only 60 requests per hour, so check less often. */
const NO_TOKEN_INTERVAL = 30 * 60_000;
const EMPTY: RepoSnapshot = { commit: null, pipeline: 'none', pipelineUrl: '' };

export function reposOf(projects: Project[]) {
  const repos = new Map<string, Repo>();
  for (const project of projects) {
    const repo = parseRepo(project.repoUrl);
    if (repo) repos.set(repo.key, repo);
  }
  return repos;
}

/** On error, keep the previous result and only attach the message. */
export function nextStatus(prev: RepoStatus | undefined, result: RepoSnapshot | Error): RepoStatus {
  if (result instanceof Error) {
    return { ...(prev ?? { ...EMPTY, checkedAt: null, seenSha: null }), error: result.message };
  }
  return {
    ...result,
    checkedAt: Date.now(),
    error: null,
    // Treat a repo's first commit as seen, so new cards are not all flagged.
    seenSha: prev?.commit ? prev.seenSha : (result.commit?.sha ?? null),
  };
}

async function run(force: boolean) {
  const [projects, tokens, statuses] = await Promise.all([
    projectsItem.getValue(),
    tokensItem.getValue(),
    statusesItem.getValue(),
  ]);
  const all = reposOf(projects);
  const repos = [...all.values()].filter((repo) => {
    if (force || repo.provider !== 'github' || tokens.github) return true;
    return Date.now() - (statuses[repo.key]?.checkedAt ?? 0) >= NO_TOKEN_INTERVAL;
  });
  const results = new Map<string, RepoSnapshot | Error>();

  for (let i = 0; i < repos.length; i += PARALLEL) {
    await Promise.all(
      repos.slice(i, i + PARALLEL).map(async (repo) => {
        const result = await fetchRepo(repo, tokens[repo.provider]).catch((cause) =>
          cause instanceof Error ? cause : new Error('Could not read repo status.'),
        );
        results.set(repo.key, result);
      }),
    );
  }

  await update(statusesItem, (current) => {
    const next: typeof current = {};
    for (const key of all.keys()) {
      const result = results.get(key);
      const status = result ? nextStatus(current[key], result) : current[key];
      if (status) next[key] = status;
    }
    return next;
  });
}

let current: Promise<void> | null = null;
let queued: { force: boolean } | null = null;

/** Runs one sync at a time. Requests that arrive meanwhile trigger one more run afterwards. */
export function syncStatuses({ force = false } = {}) {
  queued = { force: force || !!queued?.force };
  current ??= (async () => {
    while (queued) {
      const { force } = queued;
      queued = null;
      await run(force);
    }
  })().finally(() => {
    current = null;
  });
  return current;
}

export async function updateBadge() {
  const statuses = Object.values(await statusesItem.getValue());
  const failed = statuses.filter((s) => s.pipeline === 'failed').length;
  const fresh = statuses.filter(isNewCommit).length;

  await browser.action.setBadgeBackgroundColor({ color: failed ? '#dc2626' : '#2563eb' });
  await browser.action.setBadgeTextColor({ color: '#ffffff' });
  await browser.action.setBadgeText({ text: failed ? String(failed) : fresh ? '•' : '' });
  const details = [failed && `${failed} failed`, fresh && `${fresh} with new commits`];
  await browser.action.setTitle({
    title: ['Open ProjectShelf', ...details.filter(Boolean)].join(' · '),
  });
}
