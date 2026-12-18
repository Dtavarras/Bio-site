// Loads and validates the per-person content folder (default: ./site).
// Every page reads content through here, so a bad config fails the build
// with a readable message instead of shipping a broken page.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { z } from 'astro/zod';

export const SITE_DIR = resolve(process.env.SITE_DIR ?? 'site');

export const PROJECT_ICONS = ['usb', 'crown', 'gear', 'globe', 'network', 'star', 'code', 'cube', 'wrench', 'shield', 'gamepad'] as const;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a 6-digit hex colour like #2563eb');
const link = z.object({ label: z.string().min(1), url: z.string().url() });

export const siteSchema = z.object({
  meta: z.object({
    title: z.string().min(1),
    description: z.string().min(1).max(300),
  }),
  deploy: z.object({
    site: z.string().url(),
    base: z.string().regex(/^\/[^\s]*$|^$/, 'must start with / (use "" or "/" for a root domain)'),
  }),
  profile: z.object({
    name: z.string().min(1),
    tagline: z.string().min(1),
    about: z.string().min(1),
    photo: z.string().min(1).optional(),
    photoAlt: z.string().min(1).optional(),
  }),
  contact: z.object({
    email: z.string().email().optional(),
    links: z.array(link).default([]),
  }),
  skills: z.array(z.string()).default([]),
  experience: z
    .array(
      z.object({
        role: z.string(),
        org: z.string(),
        where: z.string().optional(),
        dates: z.string(),
        summary: z.string(),
      }),
    )
    .default([]),
  education: z
    .array(z.object({ school: z.string(), program: z.string(), status: z.string() }))
    .default([]),
  certifications: z.array(z.string()).default([]),
  theme: z.object({
    accent: hex,
    accentDark: hex.optional(),
    accent2: hex.default('#8b3dff'),
    accent2Dark: hex.default('#b06bff'),
  }),
  brand: z
    .object({
      subtitle: z.string().optional(), // small line under the name in the header
      motto: z.string().optional(), // right side of the footer bar
    })
    .default({}),
  hologram: z
    .object({
      color: z.string().default('hologram/color.png'),
      depth: z.string().default('hologram/depth.png'),
      tint: hex.default('#5ee7ff'),
      depthScale: z.number().min(0).max(2).default(0.6),
    })
    .default({}),
  alerts: z
    .object({
      homeDays: z.number().int().positive().default(365),
      workDays: z.number().int().positive().default(60),
      max: z.number().int().positive().default(40),
    })
    .default({}),
  modules: z
    .object({
      hologram: z.boolean().default(false),
      games: z.boolean().default(false),
      alerts: z.boolean().default(false),
    })
    .default({}),
  // Visitor counts. goatcounter = the code chosen at goatcounter.com sign-up (the "name" in name.goatcounter.com).
  // Leave the block out and no counter is added to the page.
  analytics: z
    .object({
      goatcounter: z.string().regex(/^[a-z0-9-]+$/, 'just the code, e.g. "jane" for jane.goatcounter.com'),
    })
    .optional(),
});

export const projectSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'lowercase letters, digits and dashes only'),
  title: z.string().min(1),
  summary: z.string().min(1),
  details: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  status: z.string().optional(),
  featured: z.boolean().default(false),
  links: z.array(link).default([]),
  icon: z.enum(PROJECT_ICONS).default('cube'),
  writeup: z.string().regex(/^[a-z0-9-]+$/).optional(), // site/writeups/<writeup>.md

  color: hex.optional(),
});

export type Site = z.infer<typeof siteSchema>;
export type Project = z.infer<typeof projectSchema>;

function load<T>(file: string, schema: z.ZodType<T>): T {
  const path = join(SITE_DIR, file);
  if (!existsSync(path)) throw new Error(`[site config] missing ${path}`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`[site config] ${path} is not valid JSON: ${(e as Error).message}`);
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`[site config] ${path} has problems:\n${lines.join('\n')}`);
  }
  return result.data;
}

export const site: Site = load('site.json', siteSchema);
export const projects: Project[] = load('projects.json', z.array(projectSchema));

const slugs = new Set<string>();
for (const p of projects) {
  if (slugs.has(p.slug)) throw new Error(`[site config] duplicate project slug "${p.slug}"`);
  slugs.add(p.slug);
}
for (const p of projects) {
  if (p.writeup && !existsSync(join(SITE_DIR, 'writeups', `${p.writeup}.md`))) {
    throw new Error(`[site config] project "${p.slug}" points to writeups/${p.writeup}.md, which doesn't exist`);
  }
}
if (site.profile.photo && !existsSync(join(SITE_DIR, 'public', site.profile.photo))) {
  throw new Error(`[site config] profile.photo "${site.profile.photo}" not found in ${join(SITE_DIR, 'public')}`);
}

if (site.modules.hologram) {
  for (const f of [site.hologram.color, site.hologram.depth]) {
    if (!existsSync(join(SITE_DIR, 'public', f))) {
      throw new Error(`[site config] hologram file "${f}" not found in ${join(SITE_DIR, 'public')} (run tools/hologram/make_hologram.py)`);
    }
  }
}

/** Join a site-relative path onto the deploy base, e.g. url('projects/') -> /Bio-site/projects/ */
export function url(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return `${base}/${path.replace(/^\/+/, '')}`;
}
