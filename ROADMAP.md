# Roadmap

SuperModPilot's planned features and improvements, roughly in priority order.

## In Progress

- [ ] Moderator dashboard — web view showing flagged items, scan history, and queue status
- [ ] Per-subreddit configuration — allow moderators to customize thresholds and enabled categories

## Planned

### Detection Improvements

- [ ] Google Perspective API integration as an alternative/complement to OpenAI
- [ ] Custom keyword and regex rule engine for subreddit-specific rules
- [ ] Link/URL reputation checking for known spam domains
- [ ] Account age and karma-based risk scoring
- [ ] Image and media content scanning
- [ ] Multi-language content support

### Moderation Actions

- [ ] User warnings with templated messages
- [ ] Temporary mute/ban actions from scan results
- [ ] Bulk actions on queued items
- [ ] Undo/rollback for auto-removed content
- [ ] Mod log integration for audit trails

### Moderator Experience

- [ ] Daily/weekly moderation summary reports
- [ ] Notification system for high-severity flags
- [ ] False positive feedback loop to improve detection accuracy
- [ ] Moderator action analytics (response times, action distribution)

### Infrastructure

- [ ] Rate limiting for API calls to stay within quotas
- [ ] Scan result expiration (TTL) in Redis to manage storage
- [ ] Batch processing for high-volume subreddits
- [ ] Health check endpoint for monitoring

### Community

- [ ] Public documentation site
- [ ] Example configurations for common subreddit types
- [ ] Plugin system for community-contributed detection rules

## Completed

- [x] OpenAI Moderation API integration (v0.1.0)
- [x] Local heuristic detection — spam, caps, repetition (v0.1.0)
- [x] Real-time triggers for posts and comments (v0.1.0)
- [x] On-demand scanning via menu actions (v0.1.0)
- [x] Scheduled mod queue sweep (v0.2.0)
- [x] Auto-action system with configurable thresholds (v0.2.0)
- [x] Mop Comments tool (v0.0.1)

## Contributing

Have an idea? Open an issue or check [CONTRIBUTING.md](CONTRIBUTING.md) to get involved.
