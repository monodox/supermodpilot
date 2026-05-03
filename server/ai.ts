/**
 * AI content analysis module for SuperModPilot.
 *
 * Uses the OpenAI Moderation API for toxicity/harm detection and
 * local heuristics for spam and low-quality content signals.
 *
 * The OpenAI Moderation endpoint is free to use and does not require
 * a paid plan. Set your API key via the OPENAI_API_KEY app setting.
 *
 * @see https://platform.openai.com/docs/guides/moderation
 */

import { getSettings } from './settings.js';
import { getSecret } from './settings.js';
import { cachedFetch } from './cache.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ScanResult = {
  /** Whether the content was flagged for moderation. */
  flagged: boolean;
  /** Confidence score from 0 (clean) to 100 (severe violation). */
  score: number;
  /** Short reason labels (e.g., "spam", "toxicity", "self-harm"). */
  reasons: string[];
  /** Human-readable explanation of why the content was flagged. */
  explanation: string;
};

/** Shape of the OpenAI Moderation API response. */
type ModerationResponse = {
  results: Array<{
    flagged: boolean;
    categories: Record<string, boolean>;
    category_scores: Record<string, number>;
  }>;
};

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Minimum category score to consider a flag (0-1 scale). */
const CATEGORY_THRESHOLD = 0.4;

/** Human-friendly labels for OpenAI moderation categories. */
const CATEGORY_LABELS: Record<string, string> = {
  sexual: 'sexual content',
  hate: 'hate speech',
  harassment: 'harassment',
  'self-harm': 'self-harm',
  'sexual/minors': 'sexual content involving minors',
  'hate/threatening': 'threatening hate speech',
  'violence/graphic': 'graphic violence',
  violence: 'violence',
  'harassment/threatening': 'threatening harassment',
  'self-harm/intent': 'self-harm intent',
  'self-harm/instructions': 'self-harm instructions',
};

// ---------------------------------------------------------------------------
// Main analysis function
// ---------------------------------------------------------------------------

/**
 * Analyze text content for policy violations.
 *
 * Combines OpenAI Moderation API results with local heuristic checks
 * for spam and low-quality content that the moderation API doesn't cover.
 */
export async function analyzeContent(text: string): Promise<ScanResult> {
  const reasons: string[] = [];
  let aiScore = 0;

  // Load settings and API key from secrets storage
  const settings = await getSettings();
  const apiKey = await getSecret('OPENAI_API_KEY') ?? process.env.OPENAI_API_KEY;

  if (apiKey) {
    try {
      const moderationResult = await callModerationAPI(text, apiKey);
      const { flaggedCategories, maxScore } = parseModerationResult(
        moderationResult,
        settings.categoryThreshold
      );

      reasons.push(...flaggedCategories);
      aiScore = Math.round(maxScore * 100);
    } catch (err) {
      console.error('[SuperModPilot] OpenAI Moderation API error:', err);
    }
  } else {
    console.warn('[SuperModPilot] No API key configured — using heuristics only.');
  }

  // --- Local heuristic checks (spam, caps, repetition) ---
  const heuristicResult = runHeuristics(text);
  reasons.push(...heuristicResult.reasons);

  // Combine scores: take the higher of AI score or heuristic score
  const score = Math.min(100, Math.max(aiScore, heuristicResult.score));
  const flagged = score >= 25;

  // Deduplicate reasons
  const uniqueReasons = [...new Set(reasons)];

  const explanation = flagged
    ? `This content was flagged for: ${uniqueReasons.join(', ')}. Confidence score: ${score}/100.`
    : 'No issues detected. Content appears clean.';

  return { flagged, score, reasons: uniqueReasons, explanation };
}

// ---------------------------------------------------------------------------
// OpenAI Moderation API
// ---------------------------------------------------------------------------

async function callModerationAPI(text: string, apiKey: string): Promise<ModerationResponse> {
  const response = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ input: text }),
  });

  if (!response.ok) {
    throw new Error(`Moderation API returned ${response.status}: ${response.statusText}`);
  }

  return response.json() as Promise<ModerationResponse>;
}

function parseModerationResult(
  data: ModerationResponse,
  threshold: number = CATEGORY_THRESHOLD
): {
  flaggedCategories: string[];
  maxScore: number;
} {
  const result = data.results[0];
  if (!result) return { flaggedCategories: [], maxScore: 0 };

  const flaggedCategories: string[] = [];
  let maxScore = 0;

  for (const [category, score] of Object.entries(result.category_scores)) {
    if (score > maxScore) maxScore = score;

    if (score >= threshold) {
      flaggedCategories.push(CATEGORY_LABELS[category] ?? category);
    }
  }

  return { flaggedCategories, maxScore };
}

// ---------------------------------------------------------------------------
// Local heuristics (spam, caps, repetition)
// ---------------------------------------------------------------------------

function runHeuristics(text: string): { reasons: string[]; score: number } {
  const reasons: string[] = [];
  const lowerText = text.toLowerCase();

  // Spam signals
  const spamPatterns = [
    /buy now/i,
    /click here/i,
    /free money/i,
    /act now/i,
    /limited time/i,
    /\$\$\$/,
    /bit\.ly/i,
    /t\.co/i,
    /check my profile/i,
    /subscribe to/i,
    /upvote and share/i,
  ];
  const spamHits = spamPatterns.filter((p) => p.test(text)).length;
  if (spamHits > 0) reasons.push('spam');

  // Excessive caps (shouting)
  const letterCount = text.replace(/[^A-Za-z]/g, '').length;
  const upperCount = text.replace(/[^A-Z]/g, '').length;
  const capsRatio = letterCount > 0 ? upperCount / letterCount : 0;
  if (capsRatio > 0.7 && text.length > 20) reasons.push('excessive-caps');

  // Repetitive content
  const words = lowerText.split(/\s+/).filter(Boolean);
  const uniqueWords = new Set(words);
  if (words.length > 10 && uniqueWords.size / words.length < 0.3) {
    reasons.push('repetitive-content');
  }

  const score = Math.min(100, spamHits * 25 + (capsRatio > 0.7 ? 15 : 0));
  return { reasons, score };
}
