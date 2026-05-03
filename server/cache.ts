/**
 * Cache helper for SuperModPilot.
 *
 * Wraps Redis to provide TTL-based caching for fetch requests and
 * computed results, reducing external API calls and improving performance.
 *
 * @see https://developers.reddit.com/docs/capabilities/server/cache-helper
 */

import { redis } from '@devvit/web/server';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const CACHE_PREFIX = 'supermodpilot:cache';

/** Default TTL for cached items (1 hour in seconds). */
const DEFAULT_TTL_SECONDS = 3600;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CachedItem<T> = {
  data: T;
  cachedAt: number;
  expiresAt: number;
};

// ---------------------------------------------------------------------------
// Core cache functions
// ---------------------------------------------------------------------------

/**
 * Get a cached value by key.
 * Returns null if the key doesn't exist or has expired.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(`${CACHE_PREFIX}:${key}`);
    if (!raw) return null;

    const item = JSON.parse(raw) as CachedItem<T>;

    // Check expiration
    if (Date.now() > item.expiresAt) {
      await redis.del(`${CACHE_PREFIX}:${key}`);
      return null;
    }

    return item.data;
  } catch {
    return null;
  }
}

/**
 * Store a value in the cache with a TTL.
 * @param key - Cache key
 * @param data - Value to cache
 * @param ttlSeconds - Time to live in seconds (default: 1 hour)
 */
export async function cacheSet<T>(
  key: string,
  data: T,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): Promise<void> {
  const now = Date.now();
  const item: CachedItem<T> = {
    data,
    cachedAt: now,
    expiresAt: now + ttlSeconds * 1000,
  };
  await redis.set(`${CACHE_PREFIX}:${key}`, JSON.stringify(item));
}

/** Delete a cached value. */
export async function cacheDel(key: string): Promise<void> {
  await redis.del(`${CACHE_PREFIX}:${key}`);
}

/**
 * Get a cached value or compute it if missing/expired.
 *
 * This is the primary cache helper — wraps a fetch or computation
 * with automatic caching.
 *
 * @param key - Cache key
 * @param fetcher - Async function that produces the value
 * @param ttlSeconds - Time to live in seconds (default: 1 hour)
 */
export async function cacheGetOrSet<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;

  const fresh = await fetcher();
  await cacheSet(key, fresh, ttlSeconds);
  return fresh;
}

/**
 * Cached HTTP fetch helper.
 *
 * Fetches a URL and caches the JSON response. Subsequent calls
 * with the same URL return the cached response until TTL expires.
 *
 * @param url - URL to fetch
 * @param options - Fetch options (method, headers, body)
 * @param ttlSeconds - Cache TTL in seconds (default: 1 hour)
 */
export async function cachedFetch<T>(
  url: string,
  options?: RequestInit,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): Promise<T> {
  // Build a cache key from URL + method + body hash
  const method = options?.method ?? 'GET';
  const bodyKey = options?.body ? simpleHash(String(options.body)) : '';
  const cacheKey = `fetch:${method}:${url}:${bodyKey}`;

  return cacheGetOrSet<T>(
    cacheKey,
    async () => {
      const response = await fetch(url, options);
      if (!response.ok) {
        throw new Error(`Fetch failed: ${response.status} ${response.statusText}`);
      }
      return response.json() as Promise<T>;
    },
    ttlSeconds
  );
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

/** Simple string hash for cache key generation. */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32-bit integer
  }
  return hash.toString(36);
}
