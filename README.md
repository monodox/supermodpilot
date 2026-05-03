# SuperModPilot

SuperModPilot is an AI copilot for Reddit moderators. It automatically detects spam, toxic content, and rule violations, explains why something is flagged, and lets moderators take actions like approve, remove, or warn in one click — making moderation faster, easier, and more consistent.

## Features

- **AI-Powered Detection** — Scans posts and comments using the OpenAI Moderation API for toxicity, hate speech, harassment, violence, and self-harm, combined with local heuristics for spam, excessive caps, and repetitive content.
- **Real-Time Scanning** — Automatically analyzes new posts and comments the moment they're created via event triggers.
- **Scheduled Sweeps** — A background job runs every 15 minutes to catch anything the real-time triggers missed.
- **Auto-Actions** — High-confidence violations (score ≥ 80) are removed automatically. Medium-confidence flags (score 40–79) are queued for moderator review.
- **Explainable Flags** — Every flagged item includes a confidence score, category labels, and a human-readable explanation.
- **On-Demand Scanning** — Moderators can manually scan any post or comment from the right-click menu.
- **One-Click Actions** — Approve, remove, or lock directly from the scan results form.
- **Comment Tree Moderation** — Remove or lock entire comment threads with a single action using the Mop Comments tool.
- **Moderator-Only Access** — All tools and actions are scoped to subreddit moderators.
- **Redis Caching** — Scan results are cached to avoid duplicate work across triggers, sweeps, and manual scans.

## Installation (for Moderators)

1. Visit the [SuperModPilot listing](https://developers.reddit.com/apps) in the Reddit App Directory.
2. Click **Install** and select the subreddit you want to moderate.
3. SuperModPilot requires **moderator permissions** — only users with mod access in the subreddit can use it.
4. Once installed, right-click any comment to see the **Mop comments** option in the context menu.

No configuration is needed after installation. SuperModPilot works out of the box with heuristic-based detection. For full AI-powered scanning, the app owner sets an OpenAI API key (see Configuration below).

## Getting Started (for Developers)

### Prerequisites

- Node.js v22.2.0 or later
- A Reddit account connected to [Reddit Developers](https://developers.reddit.com)
- A test subreddit for development

### Setup

1. Clone the repository and install dependencies:

   ```bash
   npm install
   ```

2. Start the development server:

   ```bash
   npm run dev
   ```

   If you haven't set a test subreddit, one will be created for you. You'll receive a link to test SuperModPilot in your test subreddit.

3. Create a post and add comments in your test subreddit to try out the moderation tools.

### Publishing

To publish a new version:

```bash
npx devvit publish --bump patch
```

To list publicly in the App Directory:

```bash
npx devvit publish --public
```

Version bump options: `major`, `minor`, or `patch` (default).

## Project Structure

```
├── devvit.json          # App config: menu items, forms, triggers, scheduler, permissions
├── package.json         # Project metadata and scripts
├── .env.example         # Environment variable template (copy to .env.local)
├── .gitignore
├── LICENSE              # MIT License
├── README.md
├── CHANGELOG.md         # Version history
├── CONTRIBUTING.md      # Contributor guide
├── CODE_OF_CONDUCT.md   # Community standards
├── SECURITY.md          # Security policy and vulnerability reporting
├── ROADMAP.md           # Planned features
├── client/
│   └── index.ts         # Client-side effects: toasts, forms, navigation
├── public/
│   ├── index.html       # Dashboard web view entry point
│   ├── styles.css       # Dashboard styling (dark theme, responsive)
│   └── app.js           # Dashboard frontend logic
└── server/
    ├── index.ts         # Server endpoints: menu actions, forms, triggers, scheduler
    ├── ai.ts            # AI content analysis module (OpenAI + heuristics)
    ├── settings.ts      # Settings and secrets management (per-subreddit config)
    └── cache.ts         # Cache helper for fetch requests and computed results
```

## How It Works

SuperModPilot uses three layers of detection that work together:

### 1. Real-Time Triggers

When a new post or comment is created, SuperModPilot automatically scans it:

- `onPostCreate` → analyzes the post title and body
- `onCommentSubmit` → analyzes the comment body

Results are cached in Redis. If the content is flagged, the auto-action system kicks in.

### 2. Scheduled Sweeps

Every 15 minutes, a background job fetches the 25 most recent posts and 25 most recent comments. It skips anything already scanned (via Redis cache) and processes the rest. This catches content that the real-time triggers may have missed.

### 3. Manual Scanning

Moderators can right-click any post or comment and select **SuperModPilot: Scan post** or **SuperModPilot: Scan comment**. This runs the AI analysis on demand and shows results in a form with one-click actions.

### Client-Side Effects

SuperModPilot uses Devvit's [client-side effects](https://developers.reddit.com/docs/capabilities/client/overview) to provide interactive feedback:

- **Toasts** (`showToast`) — Temporary notifications confirming actions like "Comments mopped!" or "Removed successfully."
- **Forms** (`showForm`) — Interactive forms for mop options and scan results with approve/remove/lock actions. Menu endpoints return form definitions that Devvit renders natively.
- **Navigation** (`navigateTo`) — Links moderators to flagged content, mod queue, or external dashboards.

These effects are triggered via [menu responses](https://developers.reddit.com/docs/capabilities/client/menu-actions) — the server processes the request and returns a `UiResponse` with the appropriate client effect.

### Auto-Action Thresholds

| Score | Action |
|---|---|
| 80–100 | Auto-removed immediately |
| 40–79 | Queued in Redis for moderator review |
| 0–39 | Logged only, no action taken |

These thresholds are configurable per-subreddit via the **SuperModPilot: Settings** menu.

### AI Detection

SuperModPilot combines two detection methods (defined in `server/ai.ts`):

- **OpenAI Moderation API** (free) — Detects toxicity, hate speech, harassment, violence, self-harm, and sexual content. Categories are flagged when their score exceeds 0.4 (configurable via `CATEGORY_THRESHOLD`).
- **Local Heuristics** — Catches spam patterns, excessive caps, and repetitive content that the moderation API doesn't cover.

The final score is the higher of the two. If the OpenAI API is unavailable or no key is set, SuperModPilot falls back to heuristics only.

## Configuration

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENAI_API_KEY` | No | OpenAI API key for the Moderation API. Without it, SuperModPilot uses heuristics only. The moderation endpoint is free. |

### devvit.json

- **Menu items** — `Mop comments`, `SuperModPilot: Scan post`, `SuperModPilot: Scan comment`, `SuperModPilot: Settings`
- **Forms** — `mopForm` (mop options), `scanResultForm` (scan results + actions), `settingsForm` (configuration)
- **Triggers** — `onPostCreate`, `onCommentSubmit` (real-time scanning, can be toggled off)
- **Scheduler** — `modQueueSweep` runs every 15 minutes (can be toggled off)
- **Permissions** — Reddit API (moderator scope), HTTP (`api.openai.com`), Redis

### Settings Management

Moderators can configure SuperModPilot per-subreddit via the **SuperModPilot: Settings** menu item:

- Auto-remove and auto-report thresholds
- Enable/disable real-time triggers
- Enable/disable scheduled sweeps
- API key (stored securely in subreddit-scoped Redis)

Settings are stored in Redis and persist across app restarts. Use the reset endpoint to restore defaults.

### Secrets Storage

API keys are stored using Devvit's subreddit-scoped Redis, keeping them isolated per installation. Keys are never logged, returned in responses, or exposed in code. Moderators can set their own API key through the settings form.

### Cache Helper

The `server/cache.ts` module provides TTL-based caching for external API calls:

- `cacheGetOrSet()` — Fetch-through cache with automatic TTL
- `cachedFetch()` — Cached HTTP requests with key generation
- Default TTL: 1 hour (configurable per call)

### Tuning Thresholds

All thresholds are configurable per-subreddit via the **SuperModPilot: Settings** menu or directly in Redis:

- `autoRemoveThreshold` (default: 80) — Score at or above this triggers auto-removal.
- `autoReportThreshold` (default: 40) — Score at or above this queues the item for review.
- `categoryThreshold` (default: 0.4) — Minimum OpenAI category score to flag a category.

## Built With

- [Devvit](https://developers.reddit.com) — Reddit's developer platform for building subreddit-installed apps
- [Reddit API](https://www.reddit.com/dev/api/) — For programmatic moderation actions
- [OpenAI Moderation API](https://platform.openai.com/docs/guides/moderation) — Free content moderation endpoint
- [Redis](https://redis.io/) — Scan result caching and mod queue storage (provided by Devvit)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup instructions, development workflow, and guidelines.

Please read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

## Further Reading

- [Devvit Quickstart: Mod Tool](https://developers.reddit.com/docs/quickstart/quickstart-mod-tool)
- [Client-Side Effects Overview](https://developers.reddit.com/docs/capabilities/client/overview)
- [Menu Actions](https://developers.reddit.com/docs/capabilities/client/menu-actions)
- [Devvit Forms](https://developers.reddit.com/docs/capabilities/client/forms)
- [Toasts](https://developers.reddit.com/docs/capabilities/client/toasts)
- [Navigation](https://developers.reddit.com/docs/capabilities/client/navigation)
- [Realtime](https://developers.reddit.com/docs/capabilities/realtime/overview)
- [Reddit Developer Funds](https://developers.reddit.com/docs/earn-money/reddit_developer_funds)

## Changelog

### v0.2.0

- Mod queue sweep scheduler (every 15 minutes)
- Auto-action system: auto-remove (score ≥ 80), queue for review (score 40–79)
- Redis-backed internal mod queue (`supermodpilot:modqueue`)
- Triggers now apply auto-actions on flagged content

### v0.1.0

- OpenAI Moderation API integration for toxicity, hate speech, harassment, violence, self-harm detection
- Local heuristic detection for spam, excessive caps, repetitive content
- On-demand scan menu items for posts and comments
- Scan result form with one-click approve/remove/lock actions
- Real-time triggers for `onPostCreate` and `onCommentSubmit`
- Redis caching for scan results
- HTTP permissions for `api.openai.com`

### v0.0.1

- Initial release
- Mop Comments tool: remove and/or lock entire comment trees from a single menu action
- Form-based options for remove, lock, and skip distinguished comments
- Moderator-scoped permissions

## License

This project is open source under the [MIT License](LICENSE).

Usage of this app on Reddit is also subject to Reddit's [Developer Terms](https://www.redditinc.com/policies/developer-terms).
