// CLI entry point used by /claude-status:status to print the full table of
// every known Claude service and its current status.

import { getStatus, statusSymbol, incidentSymbol, colorByImpact, extractMentionedModels } from './fetch-status.js';

const result = await getStatus();

if (!result) {
  console.log('Claude status is unavailable right now (no network, and no cached data).');
  process.exit(0);
}

const { components, incidents, fetchedAt, stale } = result;
const asOf = new Date(fetchedAt).toLocaleString();

console.log(`Claude service status${stale ? ' (stale cache — network unreachable)' : ''} as of ${asOf}:\n`);

for (const component of components) {
  const symbol = statusSymbol(component.status);
  const label = component.status.replace(/_/g, ' ');
  console.log(`  ${symbol}  ${component.name} — ${label}`);
}

if (incidents.length > 0) {
  console.log('\nActive incidents:\n');
  for (const incident of incidents) {
    const symbol = incidentSymbol(incident.impact);
    const models = extractMentionedModels(incident.name);
    // The affected models are plain text, so they still get an ANSI color
    // matching severity — the circle emoji above already carries its own.
    const modelNote = models.length > 0 ? ` [affects: ${colorByImpact(incident.impact, models.join(', '))}]` : '';
    console.log(`  ${symbol}  ${incident.name} (${incident.status})${modelNote}`);
  }
}
