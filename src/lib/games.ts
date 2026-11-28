// Game registry and content loading. Each game engine lives in src/components/games/;
// each person's game content lives in site/games/<slug>.json and is validated here.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'astro/zod';
import { SITE_DIR, site } from './config';

const testSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
  minutes: z.number().int().positive(),
  result: z.string().min(1),
  key: z.boolean().default(false),
});

const caseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    device: z.string().min(1),
    category: z.string().min(1),
    intake: z.string().min(1),
    clock: z.number().int().positive(),
    tests: z.array(testSchema).min(2),
    diagnoses: z
      .array(z.object({ label: z.string().min(1), correct: z.boolean().default(false) }))
      .min(2),
    debrief: z.string().min(1),
    lesson: z.string().min(1),
  })
  .superRefine((c, ctx) => {
    const correct = c.diagnoses.filter((d) => d.correct).length;
    if (correct !== 1) ctx.addIssue({ code: 'custom', message: `needs exactly one correct diagnosis (has ${correct})` });
    if (!c.tests.some((t) => t.key)) ctx.addIssue({ code: 'custom', message: 'needs at least one test with "key": true' });
    const ids = new Set<string>();
    for (const t of c.tests) {
      if (ids.has(t.id)) ctx.addIssue({ code: 'custom', message: `duplicate test id "${t.id}"` });
      ids.add(t.id);
    }
    const keyMinutes = c.tests.filter((t) => t.key).reduce((s, t) => s + t.minutes, 0);
    if (keyMinutes > c.clock) ctx.addIssue({ code: 'custom', message: `key tests need ${keyMinutes} min but the clock is ${c.clock}` });
  });

export const benchTriageSchema = z.object({
  title: z.string().min(1),
  tagline: z.string().min(1),
  intro: z.string().min(1),
  casesPerShift: z.number().int().positive().default(5),
  cases: z.array(caseSchema).min(1),
});
export type BenchTriage = z.infer<typeof benchTriageSchema>;

function loadGame<T>(slug: string, schema: z.ZodType<T>): T | null {
  const path = join(SITE_DIR, 'games', `${slug}.json`);
  if (!existsSync(path)) return null;
  const result = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`[game content] ${path} has problems:\n${lines.join('\n')}`);
  }
  return result.data;
}

const messageSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(['email', 'sms', 'popup', 'qr']),
  from: z.string().min(1),
  address: z.string().optional(),
  subject: z.string().optional(),
  body: z.string().min(1),
  links: z.array(z.object({ text: z.string().min(1), href: z.string().min(1) })).default([]),
  attachment: z.string().optional(),
  answer: z.enum(['phish', 'legit']),
  flags: z.array(z.string().min(1)).min(1),
  explain: z.string().min(1),
});

export const phishTankSchema = z
  .object({
    title: z.string().min(1),
    tagline: z.string().min(1),
    intro: z.string().min(1),
    perRound: z.number().int().positive().default(10),
    seconds: z.number().int().min(5).max(120).default(25),
    messages: z.array(messageSchema).min(2),
  })
  .superRefine((g, ctx) => {
    const ids = new Set<string>();
    for (const m of g.messages) {
      if (ids.has(m.id)) ctx.addIssue({ code: 'custom', message: `duplicate message id "${m.id}"` });
      ids.add(m.id);
    }
    const legit = g.messages.filter((m) => m.answer === 'legit').length;
    if (legit === 0 || legit === g.messages.length) {
      ctx.addIssue({ code: 'custom', message: 'needs both phish and legit messages, or the game is a coin with one side' });
    }
  });
export type PhishTank = z.infer<typeof phishTankSchema>;

export const benchTriage = site.modules.games ? loadGame('bench-triage', benchTriageSchema) : null;
export const phishTank = site.modules.games ? loadGame('phish-tank', phishTankSchema) : null;

/** Games that have content for this person, in display order. */
export const games = [
  benchTriage && { slug: 'bench-triage', title: benchTriage.title, blurb: benchTriage.tagline },
  phishTank && { slug: 'phish-tank', title: phishTank.title, blurb: phishTank.tagline },
].filter(Boolean) as { slug: string; title: string; blurb: string }[];
