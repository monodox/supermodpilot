/**
 * SuperModPilot Client — Moderator-facing UI interactions.
 *
 * Uses Devvit's client-side effects API to provide interactive feedback.
 * These functions should only be called in response to user-initiated actions.
 *
 * @see https://developers.reddit.com/docs/capabilities/client/overview
 */

import { showToast, showForm, navigateTo } from '@devvit/web/client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ScanResultData = {
  flagged: boolean;
  score: number;
  reasons: string[];
  explanation: string;
};

export type ModAction = 'approve' | 'remove' | 'lock';

export type MopOptions = {
  remove: boolean;
  lock: boolean;
  skipDistinguished: boolean;
};

// ---------------------------------------------------------------------------
// Toast notifications
// ---------------------------------------------------------------------------

/** Show a success toast after a moderation action. */
export function toastActionSuccess(action: ModAction): void {
  const labels: Record<ModAction, string> = {
    approve: 'Approved successfully.',
    remove: 'Removed successfully.',
    lock: 'Locked successfully.',
  };
  showToast(labels[action]);
}

/** Show a success toast after mopping comments. */
export function toastMopSuccess(): void {
  showToast('Comments mopped! Refresh the page to see the cleanup.');
}

/** Show an error toast with a contextual message. */
export function toastError(context: string): void {
  showToast(`${context} failed. Please try again later.`);
}

/** Show a validation warning toast. */
export function toastWarning(message: string): void {
  showToast(message);
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

/** Show the Mop Comments options form and return the user's selections. */
export async function showMopForm(): Promise<MopOptions | null> {
  const result = await showForm({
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
  });

  if (!result) return null;

  return {
    remove: result.remove as boolean,
    lock: result.lock as boolean,
    skipDistinguished: result.skipDistinguished as boolean,
  };
}

/** Show the scan results form and return the moderator's chosen action. */
export async function showScanResultForm(
  scanResult: ScanResultData,
  targetType: 'post' | 'comment'
): Promise<ModAction | null> {
  const status = scanResult.flagged ? '🚩 Flagged' : '✅ Clean';
  const reasons = scanResult.flagged ? scanResult.reasons.join(', ') : 'No issues detected';

  const result = await showForm({
    form: {
      title: `SuperModPilot Scan — ${status}`,
      acceptLabel: 'Take Action',
      cancelLabel: 'Dismiss',
      fields: [
        {
          name: 'summary',
          label: `Score: ${scanResult.score}/100 — ${reasons}`,
          type: 'string',
          defaultValue: scanResult.explanation,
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
          defaultValue: scanResult.flagged ? 'remove' : 'approve',
        },
      ],
    },
  });

  if (!result) return null;

  return result.action as ModAction;
}

/** Show a confirmation form before a destructive action. */
export async function showConfirmation(
  title: string,
  message: string
): Promise<boolean> {
  const result = await showForm({
    form: {
      title,
      acceptLabel: 'Confirm',
      cancelLabel: 'Cancel',
      fields: [
        {
          name: 'info',
          label: message,
          type: 'string',
          defaultValue: '',
          disabled: true,
        },
      ],
    },
  });

  return result !== null;
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

/** Navigate to a specific post in the subreddit. */
export function navigateToPost(subreddit: string, postId: string): void {
  navigateTo(`https://www.reddit.com/r/${subreddit}/comments/${postId}`);
}

/** Navigate to a specific comment in the subreddit. */
export function navigateToComment(
  subreddit: string,
  postId: string,
  commentId: string
): void {
  navigateTo(
    `https://www.reddit.com/r/${subreddit}/comments/${postId}/comment/${commentId}`
  );
}

/** Navigate to the subreddit's mod queue. */
export function navigateToModQueue(subreddit: string): void {
  navigateTo(`https://www.reddit.com/r/${subreddit}/about/modqueue`);
}

/** Navigate to the subreddit's mod log. */
export function navigateToModLog(subreddit: string): void {
  navigateTo(`https://www.reddit.com/r/${subreddit}/about/log`);
}

/** Navigate to an external URL (e.g., documentation, dashboards). */
export function navigateToExternal(url: string): void {
  navigateTo(url);
}
