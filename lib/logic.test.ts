import { describe, expect, it } from 'vitest';
import { combine, githubRuns, gitlabState, runState, type RepoSnapshot } from './git-status';
import { parseRepo } from './repo';
import { backupSchema, normalizeUrl, projectInputSchema, type Project } from './schema';
import { mergeById, moveProject } from './store';
import { nextStatus } from './sync';
import { matches } from './search';

describe('repo links', () => {
  it.each([
    ['https://github.com/wxt-dev/wxt', 'github:wxt-dev/wxt'],
    ['https://github.com/Wxt-Dev/wxt.git', 'github:wxt-dev/wxt'],
    ['https://github.com/wxt-dev/wxt/tree/main/docs?x=1', 'github:wxt-dev/wxt'],
    ['https://gitlab.com/a/b/c/-/pipelines', 'gitlab:a/b/c'],
    ['https://gitlab.com/a/b.git', 'gitlab:a/b'],
  ])('%s', (url, key) => expect(parseRepo(url)?.key).toBe(key));

  it.each(['', 'https://github.com/wxt-dev', 'https://bitbucket.org/a/b', 'https://github.com.evil.io/a/b'])(
    'ignores "%s"',
    (url) => expect(parseRepo(url)).toBeNull(),
  );

  it.each([
    ['github.com/a/b', 'https://github.com/a/b'],
    ['git@github.com:a/b.git', 'https://github.com/a/b'],
    ['git@gitlab.com:a/b/c.git', 'https://gitlab.com/a/b/c'],
    ['localhost:3000/x', 'http://localhost:3000/x'],
    [' https://a.vn ', 'https://a.vn'],
  ])('normalizes %s', (input, output) => expect(normalizeUrl(input)).toBe(output));

  it.each(['javascript:alert(1)', 'javascript://a.vn/%0aalert(1)', 'file:///c:/x', 'has spaces'])(
    'rejects %s',
    (prodUrl) =>
      expect(projectInputSchema.safeParse({ name: 'x', group: 'personal', prodUrl }).success).toBe(false),
  );
});

describe('pipeline status', () => {
  it('GitHub', () => {
    expect(runState({ status: 'in_progress', conclusion: null })).toBe('running');
    expect(runState({ status: 'completed', conclusion: 'skipped' })).toBe('success');
    expect(runState({ status: 'completed', conclusion: 'cancelled' })).toBe('failed');
    expect(combine(['success', 'running', 'failed'])).toBe('failed');
    expect(combine(['success', 'running'])).toBe('running');
    expect(combine([])).toBe('none');
  });
  it('GitHub ignores Dependabot, scheduled and manual runs like the web UI', () => {
    const ok = { status: 'completed', conclusion: 'success' };
    const bad = { status: 'completed', conclusion: 'failure' };
    const workflows = [
      { ...ok, event: 'push', workflow_id: 1, check_suite_id: 1 },
      { ...bad, event: 'push', workflow_id: 1, check_suite_id: 5 }, // older run of the same workflow
      { ...bad, event: 'dynamic', workflow_id: 2, check_suite_id: 2 },
      { ...bad, event: 'schedule', workflow_id: 3, check_suite_id: 3 },
      { ...bad, event: 'workflow_dispatch', workflow_id: 4, check_suite_id: 4 },
    ];
    const check = (id: number, slug = 'github-actions') => ({ app: { slug }, check_suite: { id } });
    const checks = [{ ...ok, ...check(1) }, { ...bad, ...check(2) }, { ...bad, ...check(3) }];

    expect(githubRuns(checks, workflows)).toHaveLength(1);
    expect(githubRuns(null, workflows).map(runState)).toEqual(['success']);
    // Checks from external apps (Vercel, Netlify...) always count.
    expect(githubRuns([{ ...bad, ...check(9, 'netlify') }], workflows).map(runState)).toEqual(['failed']);
  });
  it('GitLab', () => {
    expect(gitlabState(undefined)).toBe('none');
    expect(gitlabState('manual')).toBe('running');
    expect(gitlabState('canceled')).toBe('canceled');
  });
});

describe('new commits', () => {
  const snapshot = (sha: string): RepoSnapshot => ({
    commit: { sha, title: '', author: '', date: '', url: '' },
    pipeline: 'failed',
    pipelineUrl: '',
  });
  it('treats the first commit as seen and keeps that mark afterwards', () => {
    const first = nextStatus(undefined, snapshot('a'));
    expect(first.seenSha).toBe('a');
    expect(nextStatus(first, snapshot('b')).seenSha).toBe('a');
  });
  it('keeps the previous result on network errors', () => {
    const failed = nextStatus(nextStatus(undefined, snapshot('a')), new Error('offline'));
    expect(failed).toMatchObject({ pipeline: 'failed', error: 'offline', commit: { sha: 'a' } });
  });
});

describe('data', () => {
  it('merges by id', () => {
    const merged = mergeById([{ id: '1', v: 1 }, { id: '2', v: 1 }], [{ id: '2', v: 2 }, { id: '3', v: 2 }]);
    expect(merged).toEqual([{ id: '1', v: 1 }, { id: '2', v: 2 }, { id: '3', v: 2 }]);
  });
  it('reorders within a group without disturbing the other', () => {
    const list = ['a1', 'b1', 'a2', 'b2', 'a3'].map((id) => ({ id }) as Project);
    const group = (id: string, over: string, name: string) =>
      moveProject(list, id, over).map((p) => p.id).filter((x) => x.startsWith(name)).join();
    expect(group('a1', 'a3', 'a')).toBe('a2,a3,a1');
    expect(group('a3', 'a1', 'a')).toBe('a3,a1,a2');
    expect(group('a1', 'a2', 'a')).toBe('a2,a1,a3');
    expect(group('a1', 'a3', 'b')).toBe('b1,b2');
    expect(moveProject(list, 'a1', 'missing')).toBe(list);
  });
  it('rejects malformed files', () => {
    expect(backupSchema.safeParse({ projects: [] }).success).toBe(false);
  });
  it('searches without diacritics', () => {
    expect(matches('duong di', 'Đường đi học')).toBe(true);
    expect(matches('học đường', 'Đường đi học')).toBe(true);
    expect(matches('xyz', 'Đường đi học')).toBe(false);
  });
});
