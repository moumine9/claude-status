// Entry point Claude Code's statusLine command runs on every prompt render.
// Prints one compact line summarizing only the services the user chose to
// watch during /claude-status:setup.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  getStatus,
  statusSymbol,
  incidentSymbol,
  colorByImpact,
  findIncidentAffectingModel,
  claudeConfigDir,
  KNOWN_SERVICES,
} from './fetch-status.js';

// Claude Code pipes a JSON blob describing the current session (including
// which model is active) into the statusLine command's stdin. There's no
// per-model status from status.claude.com — Anthropic doesn't publish that —
// but we can at least show which model this session is running against the
// Claude API's overall status.
async function getCurrentModelName() {
  if (process.stdin.isTTY) {
    return null;
  }

  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }

  try {
    const stdin = JSON.parse(chunks.join(''));
    return stdin.model?.display_name ?? stdin.model?.id ?? null;
  } catch {
    return null;
  }
}

async function getWatchedServices() {
  const configPath = join(claudeConfigDir(), 'plugins', 'claude-status', 'config.json');
  try {
    const raw = await readFile(configPath, 'utf8');
    const config = JSON.parse(raw);
    if (Array.isArray(config.watchedServices) && config.watchedServices.length > 0) {
      return config.watchedServices;
    }
  } catch {
    // No config yet (setup hasn't been run) — fall through to the default.
  }
  return KNOWN_SERVICES;
}

const watchedServices = await getWatchedServices();
const [result, modelName] = await Promise.all([getStatus(), getCurrentModelName()]);

if (!result) {
  console.log('Claude status: unavailable');
  process.exit(0);
}

const watchedComponents = result.components.filter((component) =>
  watchedServices.includes(component.name)
);

const modelIncident = findIncidentAffectingModel(result.incidents, modelName);

const parts = watchedComponents.map((component) => {
  const shortName = component.name.replace(/\s*\(.+\)$/, '');
  const symbol = statusSymbol(component.status);
  return `${shortName} ${symbol}`;
});

// Shown regardless of which services the user chose to watch — this is
// about the model actually running the current session, not a component.
if (modelName) {
  if (modelIncident) {
    // The circle emoji already carries the severity color, but the model
    // name itself is plain text, so it still gets an ANSI color to match.
    const coloredModelName = colorByImpact(modelIncident.impact, modelName);
    parts.push(`${coloredModelName} ${incidentSymbol(modelIncident.impact)}`);
  } else {
    parts.push(`${modelName} ${statusSymbol('operational')}`);
  }
}

// Claude's brand color (the terracotta/orange used in its logo and UI).
const CLAUDE_ORANGE = '\x1b[38;2;218;119;86m';
const ANSI_RESET = '\x1b[0m';

const suffix = result.stale ? ' (stale)' : '';
console.log(`${CLAUDE_ORANGE}Claude:${ANSI_RESET} ${parts.join(' · ')}${suffix}`);
