import type { Provider, Repo } from './repo';

export type Pipeline = 'success' | 'failed' | 'running' | 'canceled' | 'none';
export type Commit = { sha: string; title: string; author: string; date: string; url: string };
export type RepoSnapshot = { commit: Commit | null; pipeline: Pipeline; pipelineUrl: string };

const LABEL: Record<Provider, string> = { github: 'GitHub', gitlab: 'GitLab' };

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function get(provider: Provider, path: string, token: string) {
  const url =
    provider === 'github' ? `https://api.github.com${path}` : `https://gitlab.com/api/v4${path}`;
  const headers: Record<string, string> =
    provider === 'github'
      ? { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
      : {};
  if (token && provider === 'github') headers.Authorization = `Bearer ${token}`;
  if (token && provider === 'gitlab') headers['PRIVATE-TOKEN'] = token;

  const response = await fetch(url, {
    headers,
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new ApiError(0, `Could not connect to ${LABEL[provider]}.`);
  });
  if (response.ok) return response.json();

  const { status } = response;
  const limited = status === 429 || response.headers.get('x-ratelimit-remaining') === '0';
  if (limited) {
    throw new ApiError(
      429,
      token
        ? `${LABEL[provider]} rate limit reached. Will retry later.`
        : `${LABEL[provider]} limit for requests without a token reached. Add one in Token settings.`,
    );
  }
  if (status === 401) throw new ApiError(status, `The ${LABEL[provider]} token is invalid or has expired.`);
  if (status === 403) throw new ApiError(status, `The ${LABEL[provider]} token is missing read permissions.`);
  if (status === 404) {
    throw new ApiError(
      status,
      token
        ? 'Repo not found, or the token has no access to it.'
        : 'Repo not found. Private repos need a token in Token settings.',
    );
  }
  throw new ApiError(status, `${LABEL[provider]} returned error ${status}.`);
}

// --- GitHub ---

type Run = { status: string; conclusion: string | null };
type CheckRun = Run & { app: { slug: string } | null; check_suite: { id: number } | null };
type WorkflowRun = Run & { event: string; workflow_id: number; check_suite_id: number };

/**
 * The ✅/❌ next to a commit on GitHub only counts Actions runs triggered by a push or pull request.
 * Scheduled, manual (workflow_dispatch) and Dependabot (dynamic) runs are ignored.
 */
const COUNTED_EVENTS = new Set(['push', 'pull_request', 'pull_request_target', 'merge_group']);

export function runState({ status, conclusion }: Run): Pipeline {
  if (status !== 'completed') return 'running';
  if (conclusion === 'success' || conclusion === 'neutral' || conclusion === 'skipped') return 'success';
  // GitHub marks runs left unfinished for too long as "stale", meaning there is no result.
  if (conclusion === 'stale' || !conclusion) return 'running';
  return 'failed';
}

/** Collapses many results into one: any failure wins, then anything still running. */
export function combine(states: Pipeline[]): Pipeline {
  for (const state of ['failed', 'running', 'success'] as const) {
    if (states.includes(state)) return state;
  }
  return 'none';
}

async function githubList<T>(path: string, field: string, token: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await get('github', `${path}per_page=100&page=${page}`, token);
    items.push(...data[field]);
    if (!data[field].length || items.length >= data.total_count) break;
  }
  return items;
}

export function githubRuns(checks: CheckRun[] | null, workflows: WorkflowRun[]): Run[] {
  const counted = workflows.filter((run) => COUNTED_EVENTS.has(run.event));
  if (checks) {
    const suites = new Set(counted.map((run) => run.check_suite_id));
    return checks.filter(
      (check) => check.app?.slug !== 'github-actions' || suites.has(check.check_suite?.id ?? 0),
    );
  }
  // Without check runs, fall back to workflow results. The API returns the newest run first.
  const latest = new Map<string, WorkflowRun>();
  for (const run of counted) {
    const key = `${run.workflow_id}:${run.event}`;
    if (!latest.has(key)) latest.set(key, run);
  }
  return [...latest.values()];
}

async function fetchGithub(path: string, token: string): Promise<RepoSnapshot> {
  const commits = await get('github', `/repos/${path}/commits?per_page=1`, token).catch((cause) => {
    if (cause instanceof ApiError && cause.status === 409) return []; // empty repo
    throw cause;
  });
  const head = commits[0];
  if (!head) return { commit: null, pipeline: 'none', pipelineUrl: '' };

  const [checks, workflows, combined] = await Promise.all([
    githubList<CheckRun>(`/repos/${path}/commits/${head.sha}/check-runs?`, 'check_runs', token).catch(
      (cause) => {
        // Fine-grained tokens have no "Checks" permission.
        if (token && cause instanceof ApiError && [403, 404].includes(cause.status)) return null;
        throw cause;
      },
    ),
    githubList<WorkflowRun>(`/repos/${path}/actions/runs?head_sha=${head.sha}&`, 'workflow_runs', token).catch(
      (cause) => {
        // The commit was readable, so a 404 here means the repo does not use Actions.
        if (cause instanceof ApiError && cause.status === 404) return [];
        throw cause;
      },
    ),
    get('github', `/repos/${path}/commits/${head.sha}/status`, token),
  ]);

  const states = githubRuns(checks, workflows).map(runState);
  // GitHub reports "pending" even when there are no statuses, so check total_count.
  if (combined.total_count > 0) {
    states.push(
      combined.state === 'success' ? 'success' : combined.state === 'pending' ? 'running' : 'failed',
    );
  }

  return {
    commit: {
      sha: head.sha,
      title: head.commit.message.split('\n')[0],
      author: head.commit.author?.name ?? head.author?.login ?? '',
      date: head.commit.committer?.date ?? head.commit.author?.date ?? '',
      url: head.html_url,
    },
    pipeline: combine(states),
    pipelineUrl: `${head.html_url}/checks`,
  };
}

// --- GitLab ---

export function gitlabState(status: string | undefined): Pipeline {
  if (!status) return 'none';
  if (status === 'success' || status === 'failed') return status;
  if (status === 'canceled' || status === 'skipped') return 'canceled';
  return 'running'; // created, pending, running, manual, scheduled...
}

async function fetchGitlab(path: string, token: string): Promise<RepoSnapshot> {
  const head = await get(
    'gitlab',
    `/projects/${encodeURIComponent(path)}/repository/commits/HEAD`,
    token,
  );
  return {
    commit: {
      sha: head.id,
      title: head.title,
      author: head.author_name,
      date: head.committed_date,
      url: head.web_url,
    },
    pipeline: gitlabState(head.last_pipeline?.status),
    pipelineUrl: head.last_pipeline?.web_url ?? '',
  };
}

export function fetchRepo(repo: Repo, token: string) {
  return repo.provider === 'github' ? fetchGithub(repo.path, token) : fetchGitlab(repo.path, token);
}

/** Checks that a token works and returns its account name. */
export async function verifyToken(provider: Provider, token: string): Promise<string> {
  const user = await get(provider, '/user', token);
  return provider === 'github' ? user.login : user.username;
}
