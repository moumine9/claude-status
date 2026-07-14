---
description: Show current status for every Claude service (Console, API, Code, Cowork, Gov)
allowed-tools: Bash
---

Run the plugin's status CLI and show its output to the user as-is (it already prints a formatted table):

```bash
plugin_dir=$(ls -d "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/plugins/cache/claude-status/claude-status/*/ 2>/dev/null | sort -V | tail -1)
node "${plugin_dir}src/cli.js"
```

On Windows with a PowerShell/cmd shell (Platform `win32`, Shell not `bash`), use this instead:

```powershell
$claudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
$pluginDir = (Get-ChildItem (Join-Path $claudeDir "plugins\cache\claude-status\claude-status") -Directory | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1).FullName
node (Join-Path $pluginDir "src\cli.js")
```

If neither command finds a plugin directory, tell the user to install the plugin first via `/plugin install claude-status`.
