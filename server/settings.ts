/**
 * Settings and secrets management for SuperModPilot.
 *
 * Uses Devvit's secrets storage so moderators can configure API keys
 * and thresholds per-subreddit without exposing them in code.
 *
 * @see https://developers.reddit.com/docs/capabilities/server/settings-and-secrets
 */

import { redis } from '@devvit/web/server';

// ---------------------------------------------------------------------------
// Redis key prefixes for settings
// ---------------------------------------------------------------------------

const SETTINGS_PREFIX = 'supermodpilot:settings';
const SECRETS_PREFIX = 'supermodpilot:secrets';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SuperModPilotSettings = {
  /** Score at or above which content is auto-removed. */
  autoRemoveThreshold: number;
  /** Score at or above which content is queued for review. */
  autoReportThreshold: number;
  /** Minimum OpenAI category score to flag (0-1). */
  categoryThreshold: number;
  /** Whether real-time triggers are enabled. */
  triggersEnabled: boolean;
  /** Whether the scheduled sweep is enabled. */
  sweepEnabled: boolean;
  /** Sweep interval in minutes. */
  sweepIntervalMinutes: number;
  /** Max items per sweep batch. */
  sweepBatchSize: number;
};

const DEFAULT_SETTINGS: SuperModPilotSettings = {
  autoRemoveThreshold: 80,
  autoReportThreshold: 40,
  categoryThreshold: 0.4,
  triggersEnabled: true,
  sweepEnabled: true,
  sweepIntervalMinutes: 15,
  sweepBatchSize: 25,
};

// ---------------------------------------------------------------------------
// Settings (non-sensitive configuration)
// ---------------------------------------------------------------------------

/** Get all SuperModPilot settings, falling back to defaults for missing values. */
export async function getSettings(): Promise<SuperModPilotSettings> {
  try {
    const raw = await redis.get(`${SETTINGS_PREFIX}:config`);
    if (!raw) return { ...DEFAULT_SETTINGS };

    const stored = JSON.parse(raw) as Partial<SuperModPilotSettings>;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch (err) {
    console.error('[SuperModPilot] Failed to load settings:', err);
    return { ...DEFAULT_SETTINGS };
  }
}

/** Update one or more SuperModPilot settings. */
export async function updateSettings(
  updates: Partial<SuperModPilotSettings>
): Promise<SuperModPilotSettings> {
  const current = await getSettings();
  const merged = { ...current, ...updates };
  await redis.set(`${SETTINGS_PREFIX}:config`, JSON.stringify(merged));
  return merged;
}

/** Reset all settings to defaults. */
export async function resetSettings(): Promise<SuperModPilotSettings> {
  await redis.set(`${SETTINGS_PREFIX}:config`, JSON.stringify(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS };
}

// ---------------------------------------------------------------------------
// Secrets (sensitive values like API keys)
// ---------------------------------------------------------------------------

/**
 * Store a secret value securely in Redis.
 * Moderators use this to provide their own API keys.
 *
 * Note: Values are stored in the subreddit-scoped Redis instance,
 * which is only accessible to the app within that subreddit.
 */
export async function setSecret(key: string, value: string): Promise<void> {
  await redis.set(`${SECRETS_PREFIX}:${key}`, value);
}

/** Retrieve a secret value. Returns null if not set. */
export async function getSecret(key: string): Promise<string | null> {
  const value = await redis.get(`${SECRETS_PREFIX}:${key}`);
  return value ?? null;
}

/** Delete a stored secret. */
export async function deleteSecret(key: string): Promise<void> {
  await redis.del(`${SECRETS_PREFIX}:${key}`);
}

/** Check if a secret exists without retrieving its value. */
export async function hasSecret(key: string): Promise<boolean> {
  const val = await redis.get(`${SECRETS_PREFIX}:${key}`);
  return val !== null && val !== '';
}
