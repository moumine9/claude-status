import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  cachePath,
  extractMentionedModels,
  findIncidentAffectingModel,
  getStatus,
  incidentSymbol,
  normalizeModelName,
  statusSymbol,
} from '../src/fetch-status.js';

const apiIncident = (name, impact = 'minor') => ({
  name,
  impact,
  components: [{ name: 'Claude API (api.anthropic.com)' }],
});

test('extractMentionedModels pulls model names out of an incident title', () => {
  assert.deepEqual(extractMentionedModels('Elevated errors on Claude Haiku 4.5'), ['Claude Haiku 4.5']);
  assert.deepEqual(extractMentionedModels('Errors on Opus 4 and Sonnet 4.5'), ['Opus 4', 'Sonnet 4.5']);
  assert.deepEqual(extractMentionedModels('Login issues on claude.ai'), []);
});

test('normalizeModelName drops the Claude prefix, case and punctuation', () => {
  assert.equal(normalizeModelName('Claude Sonnet 4.5'), 'sonnet45');
  assert.equal(normalizeModelName('Sonnet 4.5'), 'sonnet45');
});

test('findIncidentAffectingModel matches the exact model version only', () => {
  const incidents = [apiIncident('Elevated errors on Claude Opus 4.5')];
  assert.equal(findIncidentAffectingModel(incidents, 'Opus 4'), undefined);
  assert.equal(findIncidentAffectingModel(incidents, 'Opus 4.5'), incidents[0]);
  assert.equal(findIncidentAffectingModel(incidents, null), null);
});

test('findIncidentAffectingModel ignores incidents that do not touch the Claude API', () => {
  const incidents = [{ name: 'Billing prompt bug for Opus 4.5', impact: 'minor', components: [{ name: 'Claude Code' }] }];
  assert.equal(findIncidentAffectingModel(incidents, 'Opus 4.5'), undefined);
});

test('statusSymbol and incidentSymbol map known values and fall back to white', () => {
  assert.equal(statusSymbol('operational'), '🟢');
  assert.equal(statusSymbol('partial_outage'), '🟡');
  assert.equal(statusSymbol('major_outage'), '🔴');
  assert.equal(statusSymbol('something_new'), '⚪');
  assert.equal(incidentSymbol('critical'), '🔴');
  assert.equal(incidentSymbol(undefined), '⚪');
});

test('the cache lives in the per-user Claude config directory and a fresh one is served without a fetch', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'claude-status-test-'));
  const previous = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = dir;
  t.after(async () => {
    if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  });

  assert.equal(cachePath(), join(dir, 'plugins', 'claude-status', 'cache.json'));

  const components = [{ name: 'Claude Code', status: 'operational' }];
  await mkdir(join(dir, 'plugins', 'claude-status'), { recursive: true });
  await writeFile(cachePath(), JSON.stringify({ fetchedAt: Date.now(), components, incidents: [] }));

  const result = await getStatus();
  assert.deepEqual(result.components, components);
  assert.equal(result.stale, false);
});
