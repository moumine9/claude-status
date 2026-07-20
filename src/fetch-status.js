// Fetches and caches component status from status.claude.com (Atlassian Statuspage).
// Caching keeps the network call off the statusline hot path, which Claude Code
// re-runs on every prompt render.

import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STATUS_API_URL = 'https://status.claude.com/api/v2/summary.json';
const UNRESOLVED_INCIDENTS_API_URL = 'https://status.claude.com/api/v2/incidents/unresolved.json';
const CACHE_PATH = join(tmpdir(), 'claude-status-cache.json');
const CACHE_TTL_MS = 90 * 1000;
const FETCH_TIMEOUT_MS = 3000;

// Anthropic's status page has no structured per-model field — an incident
// affecting only one model still lists the same broad components (Claude
// API, Claude Code, ...) as any other incident. The model name only shows
// up in the incident's title, e.g. "Elevated errors on Claude Haiku 4.5".
// This regex pulls those mentions out so we can surface them anyway.
const MODEL_NAME_PATTERN = /(?:Claude\s+)?\b(?:Opus|Sonnet|Haiku|Fable)\b\s*[\d.]*/gi;

export function extractMentionedModels(incidentName) {
  return [...incidentName.matchAll(MODEL_NAME_PATTERN)].map((match) => match[0].trim());
}

// The five services /claude-status:setup offers, and the default watch list
// when no config has been written yet. Matches the exact component names
// returned by the Statuspage API.
export const KNOWN_SERVICES = [
  'Claude Console (platform.claude.com)',
  'Claude API (api.anthropic.com)',
  'Claude Code',
  'Claude Cowork',
  'Claude for Government',
];

async function readCache() {
  try {
    const raw = await readFile(CACHE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeCache(components, incidents) {
  const cache = { fetchedAt: Date.now(), components, incidents };
  try {
    await writeFile(CACHE_PATH, JSON.stringify(cache), 'utf8');
  } catch {
    // Cache is a best-effort optimization; a failed write shouldn't break the caller.
  }
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${url} responded with ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchLiveStatus() {
  const [summary, unresolved] = await Promise.all([
    fetchJson(STATUS_API_URL),
    fetchJson(UNRESOLVED_INCIDENTS_API_URL),
  ]);
  return { components: summary.components ?? [], incidents: unresolved.incidents ?? [] };
}

// Returns { components, incidents, fetchedAt, stale }:
// - components: array of { name, status, description } from the Statuspage API
// - incidents: array of currently unresolved incidents, each with a `name`
//   (title) that may mention a specific model — see extractMentionedModels()
// Returns null if no data (live or cached) is available at all.
export async function getStatus() {
  const cached = await readCache();
  const cacheAge = cached ? Date.now() - cached.fetchedAt : Infinity;

  if (cached && cacheAge < CACHE_TTL_MS) {
    return { components: cached.components, incidents: cached.incidents ?? [], fetchedAt: cached.fetchedAt, stale: false };
  }

  try {
    const { components, incidents } = await fetchLiveStatus();
    await writeCache(components, incidents);
    return { components, incidents, fetchedAt: Date.now(), stale: false };
  } catch {
    if (cached) {
      return { components: cached.components, incidents: cached.incidents ?? [], fetchedAt: cached.fetchedAt, stale: true };
    }
    return null;
  }
}

// Colored circle emoji are rendered natively (with color) by essentially
// every modern terminal and font, so they carry severity without needing
// ANSI escape codes on top. Anywhere else we still show plain text (e.g. an
// unrecognized status we can't map to a circle), that continues to use the
// ANSI helpers below.
export function statusSymbol(status) {
  switch (status) {
    case 'operational':
      return '🟢';
    case 'degraded_performance':
    case 'partial_outage':
      return '🟡';
    case 'major_outage':
      return '🔴';
    default:
      return '⚪';
  }
}

// Incidents use a separate vocabulary from component status ("none",
// "minor", "major", "critical" instead of "operational", ...), so they get
// their own symbol mapping rather than reusing statusSymbol.
export function incidentSymbol(impact) {
  switch (impact) {
    case 'none':
      return '🟢';
    case 'minor':
      return '🟡';
    case 'major':
    case 'critical':
      return '🔴';
    default:
      return '⚪';
  }
}

const ANSI_GREEN = '\x1b[32m';
const ANSI_YELLOW = '\x1b[33m';
const ANSI_RED = '\x1b[31m';
const ANSI_RESET = '\x1b[0m';

export function colorByImpact(impact, text) {
  switch (impact) {
    case 'none':
      return `${ANSI_GREEN}${text}${ANSI_RESET}`;
    case 'minor':
      return `${ANSI_YELLOW}${text}${ANSI_RESET}`;
    case 'major':
    case 'critical':
      return `${ANSI_RED}${text}${ANSI_RESET}`;
    default:
      return text;
  }
}
