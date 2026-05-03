# Devvit Platform Skill

## Overview

This skill provides context for working with Devvit, Reddit's developer platform for building subreddit-installed applications.

## Architecture

Devvit apps have two layers:

- **Server** (`@devvit/web/server`) — Node.js backend for API calls, data processing, triggers, and scheduled tasks
- **Client** (`@devvit/web/client`) — Browser-side effects for toasts, forms, and navigation

## Configuration (devvit.json)

The `devvit.json` file is the app manifest. Key sections:

- `name` — App identifier (3-16 chars, lowercase, letters/numbers/hyphens)
- `server.entry` — Server bundle entry point
- `menu.items[]` — Context menu actions (label, description, forUserType, location, endpoint)
- `forms` — Map form names to submission endpoints
- `triggers` — Event handlers (onPostCreate, onCommentSubmit, onModAction)
- `scheduler.tasks` — Cron-based background jobs
- `permissions` — HTTP domains, Reddit API scope, Redis, media, payments, realtime

## Server Capabilities

### Imports

```typescript
import { reddit, context, redis } from '@devvit/web/server';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
```

### Menu Action Endpoints

Menu endpoints receive a `MenuItemRequest` and return a `UiResponse`:

```typescript
app.post('/internal/menu/my-action', async (c) => {
  const input = await c.req.json<MenuItemRequest>();
  return c.json<UiResponse>({ showToast: 'Done!' });
});
```

### UiResponse Options

- `showToast: string` — Display a toast notification
- `showForm: { name, form }` — Display an interactive form

### Form Fields

Supported field types:
- `string` — Text input
- `boolean` — Toggle/checkbox
- `number` — Numeric input
- `select` — Dropdown with options (`{ label, value }[]`)

Form properties: `title`, `acceptLabel`, `cancelLabel`, `fields[]`

### Triggers

Event-driven endpoints that fire automatically:
- `onPostCreate` — New post submitted
- `onCommentSubmit` — New comment submitted
- `onModAction` — Moderator action taken

### Scheduler

Cron-based background tasks defined in `devvit.json`:

```json
"scheduler": {
  "tasks": {
    "taskName": {
      "endpoint": "/internal/scheduler/task-name",
      "cron": "*/15 * * * *"
    }
  }
}
```

### Redis

Key-value storage scoped to the subreddit installation:
- `redis.get(key)` — Get a value
- `redis.set(key, value)` — Set a value
- `redis.del(key)` — Delete a value
- `redis.zAdd(key, { member, score })` — Add to sorted set
- `redis.zRange(key, start, end)` — Get range from sorted set

### HTTP Fetch

External API calls require domain allowlisting in `devvit.json`:

```json
"permissions": {
  "http": { "enable": true, "domains": ["api.example.com"] }
}
```

## Client Capabilities

### Imports

```typescript
import { showToast, showForm, navigateTo } from '@devvit/web/client';
```

### Effects

- `showToast(message)` — Temporary notification
- `showForm({ form })` — Interactive form (returns promise with results or null)
- `navigateTo(url)` — Redirect to a URL

Client effects should only be used in response to user-initiated actions.

## Menu Item Locations

- `comment` — Appears on comment context menus
- `post` — Appears on post context menus
- `subreddit` — Appears in subreddit-level menus

## User Types

- `moderator` — Only visible to subreddit moderators
- (default) — Visible to all users

## Publishing

- `npx devvit publish` — Submit for review (default: patch bump)
- `npx devvit publish --bump major|minor|patch` — Specify version bump
- `npx devvit publish --public` — List in the App Directory
- `npm run dev` — Start development server with hot reload

## Best Practices

- Server bundles must be CommonJS (not ES modules)
- Use Redis for all persistent state — it's free and subreddit-scoped
- Cache external API responses to reduce fetch calls
- Store secrets in Redis, not in environment variables or code
- Test across mobile and web before publishing
- Test from multiple account types (developer, moderator, regular user)
- Keep menu item descriptions concise and action-oriented
- Return meaningful toast messages after every user action
- Use form validation on the server side before processing
