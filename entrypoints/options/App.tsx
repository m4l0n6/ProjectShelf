import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { verifyToken } from '@/lib/git-status';
import { useStorageItem } from '@/lib/queries';
import type { Provider } from '@/lib/repo';
import { tokensItem, update } from '@/lib/store';

const PROVIDERS: { id: Provider; name: string; createUrl: string; steps: string }[] = [
  {
    id: 'github',
    name: 'GitHub',
    createUrl: 'https://github.com/settings/personal-access-tokens/new',
    steps:
      'Create a fine-grained token, select the repos to track, then set Contents, Actions and Commit statuses to Read-only.',
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    createUrl: 'https://gitlab.com/-/user_settings/personal_access_tokens',
    steps: 'Create a personal access token with only the read_api scope.',
  },
];

function TokenForm({ provider, saved }: { provider: (typeof PROVIDERS)[number]; saved: string }) {
  const [draft, setDraft] = useState('');
  const setToken = (token: string) =>
    update(tokensItem, (all) => ({ ...all, [provider.id]: token }));

  const save = useMutation({
    mutationFn: async (token: string) => {
      const account = await verifyToken(provider.id, token);
      await setToken(token);
      return account;
    },
    onSuccess: () => setDraft(''),
  });
  const remove = useMutation({ mutationFn: () => setToken(''), onSuccess: () => save.reset() });
  const error = save.error ?? remove.error;

  return (
    <section className="space-y-3 py-6 border-t">
      <h2 className="font-semibold text-base">{provider.name}</h2>
      <p className="text-muted-foreground text-sm">
        {provider.steps}{' '}
        <a
          href={provider.createUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-foreground underline underline-offset-4"
        >
          Create a token <ExternalLink aria-hidden className="size-3" />
        </a>
      </p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) save.mutate(draft.trim());
        }}
      >
        <Label htmlFor={provider.id}>{saved ? 'Replace token' : 'Token'}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={provider.id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            className="flex-1 min-w-48"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" disabled={!draft.trim() || save.isPending}>
            {save.isPending ? 'Checking…' : 'Save token'}
          </Button>
          {saved && (
            <Button type="button" variant="outline" onClick={() => remove.mutate()}>
              Remove token
            </Button>
          )}
        </div>
      </form>
      <p role="status" className={error ? 'text-destructive text-sm' : 'text-sm'}>
        {error
          ? error.message
          : save.data
            ? `Token saved for ${save.data}.`
            : saved
              ? `Using the token ending in ${saved.slice(-4)}.`
              : 'No token yet.'}
      </p>
    </section>
  );
}

export default function App() {
  const tokens = useStorageItem(tokensItem);

  return (
    <main className="mx-auto px-4 py-10 max-w-xl">
      <h1 className="font-semibold text-xl">Token settings</h1>
      <p className="mt-2 mb-6 text-muted-foreground text-sm">
        Public repos work without a token, but GitHub repos are then checked every 30 minutes
        instead of every 5.
        Tokens are stored in this browser, sent only to GitHub or GitLab, and never included in
        exported files.
      </p>
      {tokens &&
        PROVIDERS.map((provider) => (
          <TokenForm key={provider.id} provider={provider} saved={tokens[provider.id]} />
        ))}
    </main>
  );
}
