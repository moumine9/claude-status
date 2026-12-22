---
description: Configure claude-status as your statusline and choose which Claude services to watch
allowed-tools: Bash, Read, Edit, AskUserQuestion
---

**Note**: Placeholders like `{PLUGIN_DIR}` and `{NODE_PATH}` below should be substituted with actual detected values.

## Step 1: Detect Platform, Shell, and Node

Use the environment context values (`Platform:` and `Shell:`), not ad-hoc detection.

| Platform | Shell | Command Format |
|----------|-------|----------------|
| `darwin` | any | bash |
| `linux` | any | bash |
| `win32` | `bash` (Git Bash, MSYS2) | bash — never mix in PowerShell syntax |
| `win32` | `powershell`, `pwsh`, or `cmd` | PowerShell |

**macOS/Linux/Git Bash**:

1. Find the installed plugin directory (latest version):
   ```bash
   ls -d "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/plugins/cache/claude-status/claude-status/*/ 2>/dev/null | sort -V | tail -1
   ```
   If empty, tell the user to run `/plugin install claude-status` first and stop.

2. Find Node:
   ```bash
   command -v node
   ```
   If empty, tell the user Node.js (>=22) isn't on PATH for this shell. Suggest `winget install OpenJS.NodeJS.LTS` on Windows, or https://nodejs.org/ otherwise. Ask them to restart their shell and re-run `/claude-status:setup` afterward.

**Windows + PowerShell/cmd**:

1. Find the installed plugin directory:
   ```powershell
   $claudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
   (Get-ChildItem (Join-Path $claudeDir "plugins\cache\claude-status\claude-status") -Directory -ErrorAction SilentlyContinue | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1).FullName
   ```
   If empty, tell the user to run `/plugin install claude-status` first and stop.

2. Find Node:
   ```powershell
   (Get-Command node -ErrorAction SilentlyContinue).Source
   ```
   If empty, same guidance as above.

## Step 2: Ask which services to watch

This is the important part — use `AskUserQuestion` with `multiSelect: true`:

- header: "Watch"
- question: "Which Claude services would you like to keep an eye on in your statusline?"
- options:
  - "Claude API" — api.anthropic.com, the service your Claude Code sessions run on
  - "Claude Code" — the Claude Code product itself
  - "Claude Console" — platform.claude.com
  - "Claude Cowork"
  - "Claude for Gov"

Map the user's picks to the exact component names the status API uses:

| Option picked | Config value to write |
|----------------|------------------------|
| Claude API | `Claude API (api.anthropic.com)` |
| Claude Code | `Claude Code` |
| Claude Console | `Claude Console (platform.claude.com)` |
| Claude Cowork | `Claude Cowork` |
| Claude for Gov | `Claude for Government` |

If the user picks nothing (selects "Other" and declines), default to watching all five.

## Step 3: Write the config file

Write (creating directories as needed) `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/claude-status/config.json` (or the equivalent path under `$env:CLAUDE_CONFIG_DIR`/`~/.claude` on PowerShell):

```json
{
  "watchedServices": ["Claude API (api.anthropic.com)", "Claude Code"]
}
```
(substituting the user's actual picks from Step 2).

## Step 4: Apply the statusline

Read the settings file and merge in the statusLine config, preserving all existing settings:
- **bash (macOS/Linux/Git Bash)**: `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json`
- **PowerShell/cmd**: `settings.json` inside `$env:CLAUDE_CONFIG_DIR` when set, otherwise `Join-Path $HOME ".claude"`

If the file doesn't exist, create it. If it contains invalid JSON, report the error and do not overwrite. If a write fails with "File has been unexpectedly modified", re-read and retry once.

**bash command**:
```
node "{PLUGIN_DIR}src/statusline.js"
```

**PowerShell command**:
```
node "{PLUGIN_DIR}\src\statusline.js"
```

```json
{
  "statusLine": {
    "type": "command",
    "command": "{GENERATED_COMMAND}"
  }
}
```

## Step 5: Confirm and verify

Tell the user:

> ✅ Config written. **Restart Claude Code now** — quit and run `claude` again. The statusline will show the services you picked, and you can run `/claude-status:status` anytime for the full table.

If they report the statusline isn't showing after restart:
1. Re-check `settings.json` has the correct `statusLine.command`.
2. Run the generated command manually and check for errors: `{GENERATED_COMMAND} 2>&1`.
3. Confirm `node --version` is >= 22 (the version `package.json` declares; the script also relies on the built-in `fetch` API).
