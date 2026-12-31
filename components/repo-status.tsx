import { CircleCheck, CircleDashed, CircleSlash, CircleX, LoaderCircle } from 'lucide-react';
import type { Pipeline } from '@/lib/git-status';
import { isNewCommit, type RepoStatus } from '@/lib/store';
import { cn } from '@/lib/utils';

const PIPELINE: Record<Pipeline, { label: string; icon: typeof CircleX; className: string }> = {
  success: { label: 'Pipeline passed', icon: CircleCheck, className: 'text-success' },
  failed: { label: 'Pipeline failed', icon: CircleX, className: 'text-destructive' },
  running: { label: 'Pipeline running or pending', icon: LoaderCircle, className: 'text-warning' },
  canceled: { label: 'Pipeline canceled or skipped', icon: CircleSlash, className: 'text-muted-foreground' },
  none: { label: 'No pipeline yet', icon: CircleDashed, className: 'text-muted-foreground' },
};

const UNITS = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
] as const;

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function timeAgo(date: string) {
  const seconds = (Date.parse(date) - Date.now()) / 1000;
  if (Number.isNaN(seconds)) return '';
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size);
  return unit ? relative.format(Math.round(seconds / unit[1]), unit[0]) : 'just now';
}

export function RepoStatusRow({
  status,
  onSeen,
}: {
  status: RepoStatus | undefined;
  onSeen: () => void;
}) {
  if (!status) return <p className="text-muted-foreground text-xs">Loading repo status…</p>;

  const { label, icon: Icon, className } = PIPELINE[status.pipeline];
  const icon = <Icon aria-hidden className={cn('size-4', className)} />;

  return (
    <div className="space-y-1 text-xs">
      {status.commit ? (
        <div className="flex items-center gap-2">
          {status.pipelineUrl ? (
            <a href={status.pipelineUrl} target="_blank" rel="noreferrer" title={label} aria-label={label}>
              {icon}
            </a>
          ) : (
            <span role="img" title={label} aria-label={label}>
              {icon}
            </span>
          )}
          <a
            href={status.commit.url}
            target="_blank"
            rel="noreferrer"
            onClick={onSeen}
            title={`${status.commit.title}\n${status.commit.author}`}
            className="flex-1 min-w-0 truncate hover:underline underline-offset-2"
          >
            {status.commit.title}
          </a>
          {isNewCommit(status) ? (
            <button
              type="button"
              onClick={onSeen}
              title="Click to mark as seen"
              className="px-1.5 rounded-sm font-medium text-info hover:underline shrink-0"
            >
              New commit
            </button>
          ) : (
            <time dateTime={status.commit.date} className="text-muted-foreground shrink-0">
              {timeAgo(status.commit.date)}
            </time>
          )}
        </div>
      ) : (
        !status.error && <p className="text-muted-foreground">This repo has no commits yet.</p>
      )}
      {status.error && <p className="text-destructive">{status.error}</p>}
    </div>
  );
}
