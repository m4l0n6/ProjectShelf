export type Provider = 'github' | 'gitlab';
export type Repo = { provider: Provider; path: string; key: string };

/** Detects provider and path from a repo URL. Returns null for hosts other than github.com and gitlab.com. */
export function parseRepo(url: string): Repo | null {
  if (!URL.canParse(url)) return null;
  const { hostname, pathname } = new URL(url);
  const host = hostname.toLowerCase().replace(/^www\./, '');

  let provider: Provider;
  let parts: string[];
  if (host === 'github.com') {
    provider = 'github';
    parts = pathname.split('/').filter(Boolean).slice(0, 2);
  } else if (host === 'gitlab.com') {
    provider = 'gitlab';
    // GitLab allows nested groups. Anything after "/-/" is a page inside the repo.
    parts = pathname.replace(/\/-\/.*/, '').split('/').filter(Boolean);
  } else {
    return null;
  }
  if (parts.length < 2) return null;

  const path = parts.join('/').replace(/\.git$/i, '');
  return { provider, path, key: `${provider}:${path.toLowerCase()}` };
}
