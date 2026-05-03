# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| 0.2.x   | ✅        |
| 0.1.x   | ✅        |
| < 0.1   | ❌        |

## Reporting a Vulnerability

If you discover a security vulnerability in SuperModPilot, please report it responsibly.

**Do not open a public issue.** Instead:

1. Email **security@supermodpilot.dev** with a description of the vulnerability.
2. Include steps to reproduce the issue if possible.
3. Allow up to 72 hours for an initial response.

We will work with you to understand the scope and impact, develop a fix, and coordinate disclosure.

## Security Practices

- **API keys** are never committed to the repository. Use environment variables.
- **HTTP permissions** are scoped to specific domains (`api.openai.com`) in `devvit.json`.
- **Reddit API access** is scoped to moderator-level actions only.
- **Redis data** is scoped to the subreddit where SuperModPilot is installed.
- **No user data** is sent to external services beyond the content text sent to the OpenAI Moderation API for analysis.

## Dependencies

We recommend running `npm audit` regularly to check for known vulnerabilities in dependencies.
