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
  extractMentionedModels,
  KNOWN_SERVICES,
} from './fetch-status.js';

function claudeConfigDir() {
  return process.env.CLAUDE_CONFIG_DIR || join(process.env.HOME || process.env.USERPROFILE, '.claude');
}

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

// Compares a session model name ("Sonnet 5") against a model name pulled
// from an incident title ("Claude Sonnet 5") by stripping the "Claude"
// prefix and all punctuation/spacing, then requiring an exact match. An
// exact match (rather than substring containment) matters here: "Opus 4"
// and "Opus 4.5" normalize to "opus4" and "opus45" — if we used `.includes`,
// "opus4" would wrongly match inside "opus45" and flag the wrong version.
function normalizeModelName(name) {
  return name.toLowerCase().replace(/claude/g, '').replace(/[^a-z0-9]/g, '');
}

// Only incidents that actually affect the Claude API component are about
// model-serving quality (errors, latency, availability). Other incidents
// can still mention a model by name — e.g. a Claude Code billing prompt
// bug — without that model's responses being degraded in any way, so those
// are excluded to avoid flagging an unrelated model as having issues.
function findIncidentAffectingModel(incidents, modelName) {
  if (!modelName) {
    return null;
  }
  const normalizedModel = normalizeModelName(modelName);
  return incidents.find(
    (incident) =>
      incident.components?.some((component) => component.name.startsWith('Claude API')) &&
      extractMentionedModels(incident.name).some(
        (mentioned) => normalizeModelName(mentioned) === normalizedModel
      )
  );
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
