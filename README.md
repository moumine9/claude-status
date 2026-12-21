# claude-status

A Claude Code plugin that shows the live status of Anthropic's Claude services
(pulled from [status.claude.com](https://status.claude.com)) right in your
statusline, plus an on-demand `/claude-status:status` command for the full
picture.

![claude-status preview](assets/preview.svg)

## Install

```
/plugin marketplace add <this-repo-url-or-local-path>
/plugin install claude-status
```

Then run `/claude-status:setup` once. It will:

1. Ask which Claude services you want to watch (Claude Console, Claude API,
   Claude Code, Claude Cowork, Claude for Gov).
2. Wire up your statusline to show them.

## Commands

- `/claude-status:setup` — one-time configuration; pick which services to
  watch and install the statusline.
- `/claude-status:status` — print the full status table for every Claude
  service, regardless of what your statusline is currently watching.

## How it works

`src/fetch-status.js` fetches `https://status.claude.com/api/v2/summary.json`
and the unresolved incidents, and caches the result for 90 seconds in
`plugins/claude-status/cache.json` under your Claude config directory
(`$CLAUDE_CONFIG_DIR`, or `~/.claude` when it is not set), next to the
plugin's `config.json`. The statusline (which Claude Code re-runs on every
prompt) therefore never hammers the API or blocks on a slow network call. If
the network is unreachable, the last cached result is reused instead of
showing nothing.

Requires Node.js 22+ (uses the built-in `fetch` API — no dependencies).

## Development

```bash
npm test
```

The tests use the built-in `node:test` runner and make no network calls.

## License

MIT
