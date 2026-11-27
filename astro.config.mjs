// Engine config. Per-person settings live in site/site.json, not here.
import { defineConfig } from 'astro/config';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const siteDir = resolve(process.env.SITE_DIR ?? 'site');
const { deploy } = JSON.parse(readFileSync(join(siteDir, 'site.json'), 'utf8'));

export default defineConfig({
  site: deploy.site,
  base: deploy.base || '/',
  publicDir: join(siteDir, 'public'),
  trailingSlash: 'always',
});
