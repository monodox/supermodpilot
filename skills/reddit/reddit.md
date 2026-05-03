# Reddit Platform Skill

## Overview

This skill provides context for working with Reddit's platform, APIs, and community structures within the SuperModPilot project.

## Reddit API

- SuperModPilot uses the Reddit API via `@devvit/web/server` with moderator-scoped permissions.
- Available through the `reddit` import: `import { reddit } from '@devvit/web/server'`

### Key API Methods

**Posts:**
- `reddit.getPostById(postId)` — Fetch a post by ID
- `reddit.getNewPosts({ subredditName, limit })` — Fetch recent posts
- `post.remove()` — Remove a post (moderator action)
- `post.lock()` — Lock a post

**Comments:**
- `reddit.getCommentById(commentId)` — Fetch a comment by ID
- `reddit.getNewComments({ subredditName, limit })` — Fetch recent comments
- `comment.remove()` — Remove a comment
- `comment.lock()` — Lock a comment
- `comment.replies.all()` — Get all replies to a comment
- `comment.distinguishedBy` — Check if a comment is distinguished (by a mod)
- `comment.removed` — Check if already removed
- `comment.locked` — Check if already locked
- `comment.body` — The comment text content

### Context Object

The `context` object from `@devvit/web/server` provides:
- `context.postId` — Current post ID (when action is on a post)
- `context.commentId` — Current comment ID (when action is on a comment)
- `context.subredditName` — Current subreddit name

## Reddit Content Types

- **Posts** — Have `title`, `body`, and `id`
- **Comments** — Have `body`, `id`, and nested `replies`
- **Subreddits** — Communities where the app is installed

## Moderation Concepts

- **Remove** — Hides content from the subreddit (reversible by mods)
- **Lock** — Prevents new replies on a post or comment
- **Distinguish** — Marks a comment as an official moderator response
- **Mod Queue** — Reddit's built-in queue for items needing review

## Permissions

SuperModPilot operates with `moderator` scope, which allows:
- Reading all posts and comments in the subreddit
- Removing and locking content
- Accessing mod-only metadata (distinguished status, removal status)

## Subreddit URLs

- Post: `https://www.reddit.com/r/{subreddit}/comments/{postId}`
- Comment: `https://www.reddit.com/r/{subreddit}/comments/{postId}/comment/{commentId}`
- Mod Queue: `https://www.reddit.com/r/{subreddit}/about/modqueue`
- Mod Log: `https://www.reddit.com/r/{subreddit}/about/log`

## Best Practices

- Always check `comment.removed` / `comment.locked` before taking action to avoid redundant API calls
- Use `comment.replies.all()` to traverse full comment trees
- Cache scan results in Redis to avoid re-scanning the same content
- Respect rate limits — batch operations where possible
- Use `context` to determine the current post/comment rather than passing IDs manually
