// Downloads CISA's Known Exploited Vulnerabilities catalog to .cache/kev.json.
// Tries cisa.gov first, then CISA's official GitHub mirror. Keeps the old copy if both fail.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const SOURCES = [
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json',
];
const OUT = process.env.KEV_FILE ?? '.cache/kev.json';

for (const url of SOURCES) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { 'User-Agent': 'personal-site-build' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data.vulnerabilities) || data.vulnerabilities.length < 100) throw new Error('unexpected shape');
    mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
    writeFileSync(OUT, text);
    console.log(`[alerts] catalog ${data.catalogVersion}: ${data.vulnerabilities.length} entries from ${new URL(url).host}`);
    process.exit(0);
  } catch (e) {
    console.warn(`[alerts] ${new URL(url).host} failed: ${e.message}`);
  }
}
if (existsSync(OUT)) {
  console.warn(`[alerts] all sources failed; keeping the existing ${OUT}`);
  process.exit(0);
}
console.error('[alerts] all sources failed and there is no cached copy');
process.exit(1);
