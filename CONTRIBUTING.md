# Contributing to SuperModPilot

Thanks for your interest in contributing to SuperModPilot! Here's how to get started.

## Getting Started

1. Fork the repository
2. Clone your fork:
   ```bash
   git clone https://github.com/your-username/supermodpilot.git
   cd supermodpilot
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Copy the environment file:
   ```bash
   cp .env.example .env.local
   ```
5. Add your `OPENAI_API_KEY` to `.env.local` (optional — heuristics work without it)
6. Start the dev server:
   ```bash
   npm run dev
   ```

## Development Workflow

1. Create a branch for your feature or fix:
   ```bash
   git checkout -b feature/your-feature-name
   ```
2. Make your changes
3. Test in your test subreddit using `npm run dev`
4. Commit with a clear message:
   ```bash
   git commit -m "feat: add new detection category for link spam"
   ```
5. Push and open a pull request

## Commit Messages

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` — New feature
- `fix:` — Bug fix
- `docs:` — Documentation changes
- `refactor:` — Code refactoring
- `chore:` — Maintenance tasks

## Code Guidelines

- Write TypeScript with explicit types
- Keep functions small and focused
- Add comments for non-obvious logic
- Follow the existing code style
- Update `CHANGELOG.md` for user-facing changes

## Adding Detection Rules

To add new heuristic detection patterns:

1. Open `server/ai.ts`
2. Add patterns to the `runHeuristics()` function
3. Test with sample content in your test subreddit

To integrate a new AI service:

1. Add the domain to `devvit.json` → `permissions.http.domains`
2. Create a new function in `server/ai.ts`
3. Combine its results in `analyzeContent()`

## Reporting Issues

- Use GitHub Issues for bugs and feature requests
- Include steps to reproduce for bugs
- For security issues, see [SECURITY.md](SECURITY.md)

## Code of Conduct

By participating, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).
