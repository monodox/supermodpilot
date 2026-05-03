// @ts-nocheck
import { reddit, context, redis } from '@devvit/web/server';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import { analyzeContent, type ScanResult } from './ai.js';
import {
  getSettings,
  updateSettings,
  resetSettings,
  setSecret,
  hasSecret,
  deleteSecret,
  type SuperModPilotSettings,
} from './settings.js';

const app = new Hono();

// Menu action endpoint — shows the mop form
app.post('/internal/menu/mop-comments', async (c) => {
  const _input = await c.req.json<MenuItemRequest>();

  return c.json<UiResponse>({
    showForm: {
      name: 'mopForm',
      form: {
        title: 'Mop Comments',
        acceptLabel: 'Mop',
        cancelLabel: 'Cancel',
        fields: [
          { name: 'remove', label: 'Remove comments', type: 'boolean', defaultValue: true },
          { name: 'lock', label: 'Lock comments', type: 'boolean', defaultValue: false },
          {
            name: 'skipDistinguished',
            label: 'Skip distinguished comments',
            type: 'boolean',
            defaultValue: false,
          },
        ],
      },
    },
  });
});

// Form submission endpoint — processes the mop action
type MopFormRequest = {
  remove: boolean;
  lock: boolean;
  skipDistinguished: boolean;
};

app.post('/internal/form/mop-submit', async (c) => {
  const { remove, lock, skipDistinguished } = await c.req.json<MopFormRequest>();
  const { commentId } = context;

  if (!remove && !lock) {
    return c.json<UiResponse>({ showToast: 'You must select either lock or remove.' });
  }

  if (!commentId) {
    return c.json<UiResponse>({ showToast: 'This action must be run on a comment.' });
  }

  try {
    const rootComment = await reddit.getCommentById(commentId);

    for await (const comment of walkReplies(rootComment, skipDistinguished)) {
      if (remove && !comment.removed) await comment.remove();
      if (lock && !comment.locked) await comment.lock();
    }

    return c.json<UiResponse>({
      showToast: 'Comments mopped! Refresh the page to see the cleanup.',
    });
  } catch (err) {
    console.error(err);
    return c.json<UiResponse>({ showToast: 'Mop failed! Please try again later.' });
  }
});

// Recursively walk comment replies
async function* walkReplies(
  comment: Awaited<ReturnType<typeof reddit.getCommentById>>,
  skipDistinguished: boolean,
): AsyncGenerator<typeof comment> {
  if (skipDistinguished && comment.distinguishedBy) return;

  yield comment;

  const replies = await comment.replies.all();
  for (const reply of replies) {
    yield* walkReplies(reply, skipDistinguished);
  }
}

// ---------------------------------------------------------------------------
// AI Scan — Manual menu actions
// ---------------------------------------------------------------------------

// Scan a post on demand
app.post('/internal/menu/scan-post', async (c) => {
  const _input = await c.req.json<MenuItemRequest>();
  const { postId } = context;

  if (!postId) {
    return c.json<UiResponse>({ showToast: 'This action must be run on a post.' });
  }

  try {
    const post = await reddit.getPostById(postId);
    const result = await analyzeContent(post.title + '\n' + (post.body ?? ''));

    await redis.set(`scan:post:${postId}`, JSON.stringify(result));

    return c.json<UiResponse>({
      showForm: {
        name: 'scanResultForm',
        form: buildScanResultForm(result, 'post'),
      },
    });
  } catch (err) {
    console.error('Scan post failed:', err);
    return c.json<UiResponse>({ showToast: 'Scan failed. Please try again later.' });
  }
});

// Scan a comment on demand
app.post('/internal/menu/scan-comment', async (c) => {
  const _input = await c.req.json<MenuItemRequest>();
  const { commentId } = context;

  if (!commentId) {
    return c.json<UiResponse>({ showToast: 'This action must be run on a comment.' });
  }

  try {
    const comment = await reddit.getCommentById(commentId);
    const result = await analyzeContent(comment.body);

    await redis.set(`scan:comment:${commentId}`, JSON.stringify(result));

    return c.json<UiResponse>({
      showForm: {
        name: 'scanResultForm',
        form: buildScanResultForm(result, 'comment'),
      },
    });
  } catch (err) {
    console.error('Scan comment failed:', err);
    return c.json<UiResponse>({ showToast: 'Scan failed. Please try again later.' });
  }
});

// Handle moderator action from scan result form
type ScanActionRequest = {
  action: string;
};

app.post('/internal/form/scan-action', async (c) => {
  const { action } = await c.req.json<ScanActionRequest>();
  const { postId, commentId } = context;

  try {
    if (commentId) {
      const comment = await reddit.getCommentById(commentId);
      if (action === 'remove') await comment.remove();
      if (action === 'lock') await comment.lock();
      // 'approve' leaves the comment as-is
    } else if (postId) {
      const post = await reddit.getPostById(postId);
      if (action === 'remove') await post.remove();
      if (action === 'lock') await post.lock();
    }

    const label = action === 'approve' ? 'Approved' : action === 'remove' ? 'Removed' : 'Locked';
    return c.json<UiResponse>({ showToast: `${label} successfully.` });
  } catch (err) {
    console.error('Scan action failed:', err);
    return c.json<UiResponse>({ showToast: 'Action failed. Please try again later.' });
  }
});

// ---------------------------------------------------------------------------
// Triggers — Auto-scan new content
// ---------------------------------------------------------------------------

app.post('/internal/triggers/post-create', async (c) => {
  const { postId } = context;
  if (!postId) return c.json({ ok: true });

  const settings = await getSettings();
  if (!settings.triggersEnabled) return c.json({ ok: true, skipped: 'triggers disabled' });

  try {
    const post = await reddit.getPostById(postId);
    const result = await analyzeContent(post.title + '\n' + (post.body ?? ''));

    await redis.set(`scan:post:${postId}`, JSON.stringify(result));

    if (result.flagged) {
      console.log(
        `[SuperModPilot] Post ${postId} flagged: ${result.reasons.join(', ')} (score: ${result.score})`
      );
      await handleAutoAction(result, { postId });
    }
  } catch (err) {
    console.error('Trigger post-create failed:', err);
  }

  return c.json({ ok: true });
});

app.post('/internal/triggers/comment-submit', async (c) => {
  const { commentId } = context;
  if (!commentId) return c.json({ ok: true });

  const settings = await getSettings();
  if (!settings.triggersEnabled) return c.json({ ok: true, skipped: 'triggers disabled' });

  try {
    const comment = await reddit.getCommentById(commentId);
    const result = await analyzeContent(comment.body);

    await redis.set(`scan:comment:${commentId}`, JSON.stringify(result));

    if (result.flagged) {
      console.log(
        `[SuperModPilot] Comment ${commentId} flagged: ${result.reasons.join(', ')} (score: ${result.score})`
      );
      await handleAutoAction(result, { commentId });
    }
  } catch (err) {
    console.error('Trigger comment-submit failed:', err);
  }

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Scheduler — Periodic mod queue sweep
// ---------------------------------------------------------------------------

/** Redis key that tracks the timestamp of the last completed sweep. */
const LAST_SWEEP_KEY = 'supermodpilot:lastSweepTs';

app.post('/internal/scheduler/mod-queue-sweep', async (c) => {
  const sweepStart = Date.now();
  const settings = await getSettings();

  if (!settings.sweepEnabled) {
    console.log('[SuperModPilot] Sweep disabled — skipping.');
    return c.json({ ok: true, skipped: 'sweep disabled' });
  }

  console.log('[SuperModPilot] Running scheduled mod queue sweep...');

  try {
    const { subredditName } = context;
    if (!subredditName) {
      console.warn('[SuperModPilot] No subreddit in context — skipping sweep.');
      return c.json({ ok: true, scanned: 0 });
    }

    // Fetch recent posts
    const posts = await reddit.getNewPosts({ subredditName, limit: settings.sweepBatchSize });
    let scanned = 0;
    let flagged = 0;

    for (const post of posts) {
      const cacheKey = `scan:post:${post.id}`;
      const cached = await redis.get(cacheKey);
      if (cached) continue; // Already scanned by trigger or manual action

      const result = await analyzeContent(post.title + '\n' + (post.body ?? ''));
      await redis.set(cacheKey, JSON.stringify(result));
      scanned++;

      if (result.flagged) {
        flagged++;
        console.log(
          `[SuperModPilot][sweep] Post ${post.id} flagged: ${result.reasons.join(', ')} (score: ${result.score})`
        );
        await handleAutoAction(result, { postId: post.id });
      }
    }

    // Fetch recent comments
    const comments = await reddit.getComments({ subredditName, limit: settings.sweepBatchSize });

    for (const comment of comments) {
      const cacheKey = `scan:comment:${comment.id}`;
      const cached = await redis.get(cacheKey);
      if (cached) continue;

      const result = await analyzeContent(comment.body);
      await redis.set(cacheKey, JSON.stringify(result));
      scanned++;

      if (result.flagged) {
        flagged++;
        console.log(
          `[SuperModPilot][sweep] Comment ${comment.id} flagged: ${result.reasons.join(', ')} (score: ${result.score})`
        );
        await handleAutoAction(result, { commentId: comment.id });
      }
    }

    await redis.set(LAST_SWEEP_KEY, String(sweepStart));

    const duration = Date.now() - sweepStart;
    console.log(
      `[SuperModPilot] Sweep complete: ${scanned} scanned, ${flagged} flagged (${duration}ms)`
    );

    return c.json({ ok: true, scanned, flagged, durationMs: duration });
  } catch (err) {
    console.error('[SuperModPilot] Mod queue sweep failed:', err);
    return c.json({ ok: false, error: String(err) });
  }
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Auto-action thresholds are now loaded from settings storage.
 * Defaults: autoRemoveThreshold = 80, autoReportThreshold = 40
 */

/** Redis sorted set that tracks items pending moderator review. */
const MOD_QUEUE_KEY = 'supermodpilot:modqueue';

async function handleAutoAction(
  result: ScanResult,
  target: { postId?: string; commentId?: string }
): Promise<void> {
  const id = target.commentId ?? target.postId;
  const type = target.commentId ? 'comment' : 'post';
  const settings = await getSettings();

  if (result.score >= settings.autoRemoveThreshold) {
    // High confidence — auto-remove
    try {
      if (target.commentId) {
        const comment = await reddit.getCommentById(target.commentId);
        await comment.remove();
      } else if (target.postId) {
        const post = await reddit.getPostById(target.postId);
        await post.remove();
      }
      console.log(`[SuperModPilot] Auto-removed ${type} ${id} (score: ${result.score})`);
    } catch (err) {
      console.error(`[SuperModPilot] Auto-remove failed for ${type} ${id}:`, err);
    }
  } else if (result.score >= settings.autoReportThreshold) {
    // Medium confidence — add to internal mod queue for review
    const entry = JSON.stringify({
      type,
      id,
      score: result.score,
      reasons: result.reasons,
      timestamp: Date.now(),
    });
    await redis.zAdd(MOD_QUEUE_KEY, { member: entry, score: result.score });
    console.log(`[SuperModPilot] Queued ${type} ${id} for review (score: ${result.score})`);
  }
  // Below AUTO_REPORT_THRESHOLD — logged by caller, no action taken
}

function buildScanResultForm(result: ScanResult, targetType: 'post' | 'comment') {
  const status = result.flagged ? '🚩 Flagged' : '✅ Clean';
  const reasons = result.flagged ? result.reasons.join(', ') : 'No issues detected';

  return {
    title: `SuperModPilot Scan — ${status}`,
    acceptLabel: 'Take Action',
    cancelLabel: 'Dismiss',
    fields: [
      {
        name: 'summary',
        label: `Score: ${result.score}/100 — ${reasons}`,
        type: 'string',
        defaultValue: result.explanation,
        disabled: true,
      },
      {
        name: 'action',
        label: `Action for this ${targetType}`,
        type: 'select',
        options: [
          { label: 'Approve', value: 'approve' },
          { label: 'Remove', value: 'remove' },
          { label: 'Lock', value: 'lock' },
        ],
        defaultValue: result.flagged ? 'remove' : 'approve',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Settings & Secrets Management
// ---------------------------------------------------------------------------

// Menu action to configure SuperModPilot settings
app.post('/internal/menu/supermod-settings', async (c) => {
  const _input = await c.req.json<MenuItemRequest>();
  const settings = await getSettings();
  const hasApiKey = await hasSecret('OPENAI_API_KEY');

  return c.json<UiResponse>({
    showForm: {
      name: 'settingsForm',
      form: {
        title: 'SuperModPilot Settings',
        acceptLabel: 'Save',
        cancelLabel: 'Cancel',
        fields: [
          {
            name: 'apiKeyStatus',
            label: `API Key: ${hasApiKey ? '✅ Configured' : '❌ Not set'}`,
            type: 'string',
            defaultValue: '',
            disabled: true,
          },
          {
            name: 'apiKey',
            label: 'OpenAI API Key (leave blank to keep current)',
            type: 'string',
            defaultValue: '',
          },
          {
            name: 'autoRemoveThreshold',
            label: 'Auto-remove threshold (0-100)',
            type: 'number',
            defaultValue: settings.autoRemoveThreshold,
          },
          {
            name: 'autoReportThreshold',
            label: 'Auto-report threshold (0-100)',
            type: 'number',
            defaultValue: settings.autoReportThreshold,
          },
          {
            name: 'triggersEnabled',
            label: 'Enable real-time triggers',
            type: 'boolean',
            defaultValue: settings.triggersEnabled,
          },
          {
            name: 'sweepEnabled',
            label: 'Enable scheduled sweeps',
            type: 'boolean',
            defaultValue: settings.sweepEnabled,
          },
        ],
      },
    },
  });
});

// Handle settings form submission
type SettingsFormRequest = {
  apiKey?: string;
  autoRemoveThreshold: number;
  autoReportThreshold: number;
  triggersEnabled: boolean;
  sweepEnabled: boolean;
};

app.post('/internal/form/settings-submit', async (c) => {
  const data = await c.req.json<SettingsFormRequest>();

  try {
    // Store API key in secrets if provided
    if (data.apiKey && data.apiKey.trim().length > 0) {
      await setSecret('OPENAI_API_KEY', data.apiKey.trim());
    }

    // Update settings (exclude apiKey — it goes to secrets)
    await updateSettings({
      autoRemoveThreshold: data.autoRemoveThreshold,
      autoReportThreshold: data.autoReportThreshold,
      triggersEnabled: data.triggersEnabled,
      sweepEnabled: data.sweepEnabled,
    });

    return c.json<UiResponse>({ showToast: 'Settings saved successfully.' });
  } catch (err) {
    console.error('[SuperModPilot] Settings save failed:', err);
    return c.json<UiResponse>({ showToast: 'Failed to save settings. Please try again.' });
  }
});

// API endpoint to clear the stored API key
app.post('/internal/api/clear-api-key', async (c) => {
  try {
    await deleteSecret('OPENAI_API_KEY');
    return c.json({ ok: true, message: 'API key cleared.' });
  } catch (err) {
    console.error('[SuperModPilot] Failed to clear API key:', err);
    return c.json({ ok: false, error: String(err) });
  }
});

// API endpoint to reset all settings to defaults
app.post('/internal/api/reset-settings', async (c) => {
  try {
    const defaults = await resetSettings();
    return c.json({ ok: true, settings: defaults });
  } catch (err) {
    console.error('[SuperModPilot] Failed to reset settings:', err);
    return c.json({ ok: false, error: String(err) });
  }
});

// ---------------------------------------------------------------------------
// Dashboard API endpoints
// ---------------------------------------------------------------------------

// Get mod queue items (sorted by score, highest first)
app.get('/api/dashboard/queue', async (c) => {
  try {
    const items = await redis.zRange('supermodpilot:modqueue', 0, 50, { by: 'rank', reverse: true });
    const parsed = items.map((item) => {
      try { return JSON.parse(item.member); } catch { return null; }
    }).filter(Boolean);
    return c.json({ ok: true, items: parsed });
  } catch (err) {
    console.error('[SuperModPilot] Dashboard queue fetch failed:', err);
    return c.json({ ok: false, items: [] });
  }
});

// Get recent scan results
app.get('/api/dashboard/recent-scans', async (c) => {
  try {
    const keys = await redis.zRange('supermodpilot:scanlog', 0, 50, { by: 'rank', reverse: true });
    const scans = [];
    for (const key of keys) {
      try {
        const data = JSON.parse(key.member);
        scans.push(data);
      } catch { /* skip malformed */ }
    }
    return c.json({ ok: true, scans });
  } catch (err) {
    return c.json({ ok: true, scans: [] });
  }
});

// Get dashboard stats
app.get('/api/dashboard/stats', async (c) => {
  try {
    const settings = await getSettings();
    const hasKey = await hasSecret('OPENAI_API_KEY');
    const lastSweep = await redis.get('supermodpilot:lastSweepTs');
    const queueItems = await redis.zRange('supermodpilot:modqueue', 0, -1, { by: 'rank' });

    return c.json({
      ok: true,
      stats: {
        queueSize: queueItems.length,
        lastSweepTs: lastSweep ? Number(lastSweep) : null,
        apiKeyConfigured: hasKey,
        settings,
      },
    });
  } catch (err) {
    console.error('[SuperModPilot] Dashboard stats failed:', err);
    return c.json({ ok: false, stats: null });
  }
});

// Take action on a queued item
app.post('/api/dashboard/action', async (c) => {
  const { type, id, action } = await c.req.json<{ type: string; id: string; action: string }>();

  try {
    if (type === 'comment') {
      const comment = await reddit.getCommentById(id);
      if (action === 'remove') await comment.remove();
      if (action === 'lock') await comment.lock();
    } else if (type === 'post') {
      const post = await reddit.getPostById(id);
      if (action === 'remove') await post.remove();
      if (action === 'lock') await post.lock();
    }

    // Remove from queue after action
    const queueItems = await redis.zRange('supermodpilot:modqueue', 0, -1, { by: 'rank' });
    for (const item of queueItems) {
      try {
        const parsed = JSON.parse(item.member);
        if (parsed.id === id) {
          await redis.zRem('supermodpilot:modqueue', [item.member]);
          break;
        }
      } catch { /* skip */ }
    }

    const label = action === 'approve' ? 'Approved' : action === 'remove' ? 'Removed' : 'Locked';
    return c.json({ ok: true, message: `${label} successfully.` });
  } catch (err) {
    console.error('[SuperModPilot] Dashboard action failed:', err);
    return c.json({ ok: false, error: String(err) });
  }
});

// Dismiss a queued item without taking action
app.post('/api/dashboard/dismiss', async (c) => {
  const { id } = await c.req.json<{ id: string }>();

  try {
    const queueItems = await redis.zRange('supermodpilot:modqueue', 0, -1, { by: 'rank' });
    for (const item of queueItems) {
      try {
        const parsed = JSON.parse(item.member);
        if (parsed.id === id) {
          await redis.zRem('supermodpilot:modqueue', [item.member]);
          break;
        }
      } catch { /* skip */ }
    }
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ ok: false, error: String(err) });
  }
});

export default app;
