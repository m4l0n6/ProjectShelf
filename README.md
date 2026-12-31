# ProjectShelf

A browser side panel that keeps your projects, links, notes and repo status in one place. There is no backend: everything lives in the browser's `storage.local`.

![ProjectShelf demo: opening the side panel, spotting a failed pipeline, reordering and searching projects, and turning an idea into a project](docs/demo.gif)

[Watch in higher quality (MP4)](docs/demo.mp4). The demo uses sample data.

## Features

- Projects grouped into Personal and Company, with one-click Repo, Prod and Staging links
- Notes, todos, progress, search and drag-and-drop ordering
- Quick idea capture, with one click to turn an idea into a project
- Latest commit and pipeline status from GitHub and GitLab, refreshed in the background
- JSON export and import

## Install

Requires Node.js and pnpm.

```bash
pnpm install
pnpm build
```

Open `brave://extensions` (or `chrome://extensions`), turn on **Developer mode**, click **Load unpacked** and select `.output/chrome-mv3`. After each rebuild, click the reload button on the extension card.

Your data belongs to that specific install. Export it to JSON before removing the extension or moving the folder.

## Development

| Command | Description |
| --- | --- |
| `pnpm dev` | Start a development browser with its own separate data |
| `pnpm test` | Run the unit tests |
| `pnpm compile` | Type-check |
| `pnpm build` | Build for production |

To use a browser other than the default for `pnpm dev`, create `web-ext.config.ts` (ignored by git):

```ts
import { defineWebExtConfig } from 'wxt';

export default defineWebExtConfig({
  binaries: { chrome: '/path/to/brave' },
});
```

## Read-only tokens

Open the ⋮ menu → **Token settings**.

- **GitHub**: a fine-grained token with `Contents`, `Actions` and `Commit statuses` set to Read-only.
- **GitLab**: a personal access token with the `read_api` scope.

Tokens are stored in the browser and never included in exported files.

## Reordering projects

Drag the handle in the top-left corner of a card. With the keyboard, focus the handle, press Space, move with the arrow keys and press Space again to drop. The handle is hidden while searching.

## How repo status works

- The extension reads the latest commit on the default branch every 5 minutes, or every 30 minutes for GitHub repos when no token is set.
- **GitHub**: only Actions runs triggered by a push or pull request count, plus checks and statuses from external services. Scheduled, manual (`workflow_dispatch`) and Dependabot runs are ignored, matching the ✅/❌ next to commits on the web.
- Fine-grained tokens cannot read checks from external apps, so services that only report through the Checks API will not show up.
- **GitLab**: the status of the commit's latest pipeline. Only gitlab.com is supported.
- A red badge shows how many repos have a failed pipeline. A blue dot means there are new commits. Open the commit or the repo, or click "New commit", to mark it as seen.

## Project structure

- `entrypoints/`: `sidepanel`, `options` and `background`
- `components/`: UI components
- `lib/schema.ts`: data types and input validation (Zod)
- `lib/store.ts`: reads and writes to `storage.local`
- `lib/git-status.ts`: GitHub and GitLab API calls
- `lib/sync.ts`: status updates and the toolbar badge

## License

[MIT](LICENSE). The bundled Inrond font is licensed separately under the [SIL Open Font License 1.1](public/fonts/inrond/OFL.txt).
