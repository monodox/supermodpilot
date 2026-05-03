# Changelog

All notable changes to SuperModPilot will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-05-02

### Added

- Mod queue sweep scheduler running every 15 minutes
- Auto-action system with configurable thresholds
  - Score ≥ 80: auto-remove
  - Score 40–79: queue for moderator review
  - Score < 40: log only
- Redis-backed internal mod queue (`supermodpilot:modqueue` sorted set)
- Triggers now apply auto-actions on flagged content

### Changed

- `onPostCreate` and `onCommentSubmit` triggers now call `handleAutoAction`

## [0.1.0] - 2026-05-02

### Added

- OpenAI Moderation API integration for content analysis
  - Detects toxicity, hate speech, harassment, violence, self-harm, sexual content
  - Configurable category threshold (default: 0.4)
- Local heuristic detection for spam, excessive caps, repetitive content
- `server/ai.ts` module with `analyzeContent()` function
- On-demand scan menu items: "SuperModPilot: Scan post" and "SuperModPilot: Scan comment"
- Scan result form with one-click approve/remove/lock actions
- Real-time event triggers: `onPostCreate`, `onCommentSubmit`
- Redis caching for scan results
- HTTP permissions for `api.openai.com`

## [0.0.1] - 2026-05-02

### Added

- Initial project setup
- Mop Comments tool: remove and/or lock entire comment trees
- Form-based options for remove, lock, and skip distinguished comments
- Moderator-scoped Reddit API permissions
- `devvit.json` configuration
- Basic project structure with `server/index.ts`
