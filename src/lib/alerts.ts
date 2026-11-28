// Turns CISA's Known Exploited Vulnerabilities (KEV) catalog into plain-English alerts.
// Rule-based on purpose: no AI, no API key, same input always gives the same output.
// Data: .cache/kev.json, written by `npm run fetch-alerts` (the deploy workflow runs it daily).
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'astro/zod';
import { site } from './config';

const kevSchema = z.object({
  catalogVersion: z.string(),
  dateReleased: z.string(),
  vulnerabilities: z.array(
    z
      .object({
        cveID: z.string(),
        vendorProject: z.string(),
        product: z.string(),
        vulnerabilityName: z.string(),
        dateAdded: z.string(),
        shortDescription: z.string(),
        requiredAction: z.string(),
        dueDate: z.string(),
        knownRansomwareCampaignUse: z.string().optional(),
        notes: z.string().optional(),
      })
      .passthrough(),
  ),
});
type Kev = z.infer<typeof kevSchema>['vulnerabilities'][number];

export type Group = 'Windows' | 'Office' | 'Apple' | 'Browsers' | 'Android' | 'Routers' | 'Home servers' | 'Apps' | 'Business';

/** Chip colour per group (readable on both the light and dark themes). */
export const GROUP_COLOR: Record<Group, string> = {
  Windows: '#38bdf8',
  Office: '#22c55e',
  Apple: '#f59e0b',
  Browsers: '#a855f7',
  Android: '#10b981',
  Routers: '#14b8a6',
  'Home servers': '#4d8dff',
  Apps: '#ec4899',
  Business: '#94a3b8',
};

export interface Alert {
  cve: string;
  dateAdded: string;
  audience: 'home' | 'work';
  group: Group;
  who: string; // friendly product name
  headline: string;
  means: string;
  action: string;
  ransomware: boolean;
  endOfLife: boolean;
  remote: boolean;
  tech: { vendor: string; product: string; name: string; description: string; required: string; due: string };
}

// ---------- what it lets attackers do ----------
type Impact = { id: string; test: RegExp; verb: string; means: string };
const IMPACTS: Impact[] = [
  { id: 'rce', test: /remote code execution|execut(e|ion of) arbitrary (code|commands)|arbitrary code execution|code execution|command injection|os command|code injection|deserialization|unsafe reflection/i,
    verb: 'run their own code on it', means: 'An attacker can make it run their programs: install malware, steal data, or use it to reach other devices.' },
  { id: 'auth', test: /authentication bypass|bypass(es)? authentication|missing authentication|improper authentication|weak authentication|single-factor authentication|without (valid )?(credentials|authentication)|hard-coded (credentials|password)/i,
    verb: 'get in without a password', means: 'An attacker can get in as if they were a legitimate user or admin, without knowing the password.' },
  { id: 'access', test: /improper access control|incorrect authorization|improper authorization|unauthorized changes|bypass permission/i,
    verb: 'do things that should need permission', means: 'An attacker can change settings or reach data without the permission that should be required.' },
  { id: 'spoof', test: /spoof/i,
    verb: 'make something malicious look safe', means: 'An attacker can make a fake file, link or message look legitimate, so you trust it.' },
  { id: 'priv', test: /privilege escalation|escalate privileges|elevation of privilege|gain (system|root|elevated|administrator|admin) (privileges|access)|incorrect permission assignment|link following/i,
    verb: 'turn a small foothold into full control', means: 'Malware or an attacker that already has a small foothold, such as one bad download, can take full control of the device.' },
  { id: 'memory', test: /use-after-free|out-of-bounds|buffer overflow|heap|type confusion|memory corruption|integer overflow|null pointer/i,
    verb: 'take it over with a booby-trapped file or page', means: 'A specially crafted web page, file or message can crash it or let an attacker take it over.' },
  { id: 'files', test: /path traversal|directory traversal|external control of file name|arbitrary file (read|write|upload)|unrestricted upload|files or directories accessible/i,
    verb: 'read or plant files it should protect', means: 'An attacker can read files they shouldn\'t see, or plant files that lead to a full takeover.' },
  { id: 'sqli', test: /sql injection|data query logic/i,
    verb: 'steal or change its data', means: 'An attacker can read or change the data in its database, often including passwords.' },
  { id: 'ssrf', test: /server-side request forgery|xml injection|xml external/i,
    verb: 'use it to reach systems behind it', means: 'An attacker can make it send requests for them, reaching internal systems that aren\'t exposed to the internet.' },
  { id: 'xss', test: /cross-site scripting|encoded uri schemes|escaping of output/i,
    verb: 'hijack visitors\' sessions', means: 'An attacker can run code in the browser of anyone who views a booby-trapped page, which can steal their session.' },
  { id: 'bypass', test: /security feature bypass|protection mechanism failure|missing user interaction|mark of the web/i,
    verb: 'slip past a built-in safety check', means: 'A built-in protection, such as a warning before opening a risky file, can be skipped. Attackers pair this with other tricks.' },
  { id: 'leak', test: /information disclosure|exposure of sensitive|sensitive information/i,
    verb: 'pull out information for their next step', means: 'It leaks information, such as memory contents or settings, that attackers use to make another attack work.' },
  { id: 'dos', test: /denial[- ]of[- ]service/i,
    verb: 'knock it offline', means: 'An attacker can crash it or make it stop responding.' },
];
const FALLBACK: Impact = { id: 'other', test: /./, verb: '', means: 'Attackers are using this flaw in real attacks right now.' };

const byId = (id: string) => IMPACTS.find((i) => i.id === id)!;
// Outcomes that must win even when the text also names another bug class.
const OVERRIDES: [RegExp, string][] = [
  [/pointer authentication|bypass (a|the) security feature/i, 'bypass'],
  [/spoof/i, 'spoof'],
  [/(elevat|escalat)\w*\s+(of\s+)?privilege|privileges?\s+escalation/i, 'priv'],
];

function impactOf(v: Kev): Impact {
  for (const [re, id] of OVERRIDES) if (re.test(v.shortDescription)) return byId(id);
  // The description usually states the outcome; the name states the bug class. Outcome wins.
  return IMPACTS.find((i) => i.test.test(v.shortDescription)) ?? IMPACTS.find((i) => i.test.test(v.vulnerabilityName)) ?? FALLBACK;
}

// ---------- who it affects and what to do ----------
const STEPS = {
  windows: 'Settings → Windows Update → Check for updates. Install everything, then restart. (Windows 10: Settings → Update & Security → Windows Update.)',
  office: 'Open Word or Excel → File → Account → Update Options → Update Now.',
  apple: 'iPhone or iPad: Settings → General → Software Update. Mac: System Settings → General → Software Update.',
  chrome: 'Chrome: ⋮ menu → Help → About Google Chrome, then Relaunch. Edge: … menu → Help and feedback → About Microsoft Edge. Brave, Opera and other Chromium browsers update the same way from their About page.',
  firefox: 'Firefox: ☰ menu → Help → About Firefox, then restart it.',
  android: 'Settings → System → Software updates (Pixel), or Settings → Software update (Samsung). Also check Settings → Security → Google Play system update.',
  router: 'Update the firmware from the router\'s app or its admin page (often 192.168.0.1 or 192.168.1.1). Turn off remote management if you don\'t use it.',
  nas: 'Install updates from its built-in update center. If it\'s reachable from the internet, turn that off until it\'s updated.',
  winrar: 'WinRAR doesn\'t update itself. Download the newest version from the official site (rarlab.com) and install it over the old one.',
  reader: 'Acrobat or Reader: Menu → Help → Check for updates.',
  app: 'Update it from inside the app, or download the latest version from the maker\'s official site. Remove it if you don\'t use it.',
};

type Rule = { test: (v: Kev) => boolean; group: Group; who: (v: Kev) => string; action: string };
const has = (re: RegExp) => (v: Kev) => re.test(`${v.vendorProject} | ${v.product}`);
const BUSINESS_ONLY = /exchange|sharepoint|sql server|configuration manager|federation services|dynamics|internet information services|\biis\b/i;
const RULES: Rule[] = [
  { test: has(/^microsoft \|.*(office|outlook|word|excel|powerpoint|visual basic for applications)/i), group: 'Office', who: () => 'Microsoft Office', action: STEPS.office },
  { test: has(/^microsoft \|.*(edge)/i), group: 'Browsers', who: () => 'Microsoft Edge', action: STEPS.chrome },
  { test: has(/^microsoft \|.*(windows|defender|directx|win32k|winsock|internet explorer|mshtml|smb|microsoft$)/i), group: 'Windows', who: () => 'Windows PCs', action: STEPS.windows },
  { test: has(/^apple \|.*(ios|ipados)/i), group: 'Apple', who: () => 'iPhone and iPad', action: STEPS.apple },
  { test: has(/^apple \|.*macos/i), group: 'Apple', who: () => 'Macs', action: STEPS.apple },
  { test: has(/^apple \|/i), group: 'Apple', who: () => 'iPhone, iPad and Mac', action: STEPS.apple },
  { test: has(/^google \|.*(chrom|v8|skia|dawn|angle)/i), group: 'Browsers', who: () => 'Chrome, Edge and other Chromium browsers', action: STEPS.chrome },
  { test: has(/^mozilla \|/i), group: 'Browsers', who: () => 'Firefox', action: STEPS.firefox },
  { test: has(/^(android \||google \|.*(pixel|android)|qualcomm \||arm \|.*mali|samsung \|.*mobile)/i), group: 'Android', who: (v) => (/qualcomm/i.test(v.vendorProject) ? 'Android phones with Qualcomm chips' : 'Android phones'), action: STEPS.android },
  { test: has(/^(d-link|tp-link|netgear|linksys|tenda|totolink|draytek|zyxel|ubiquiti|asus \|.*rout|asus \|.*rt-)/i), group: 'Routers', who: (v) => `${v.vendorProject} ${v.product}`, action: STEPS.router },
  { test: has(/^(synology|qnap|western digital|plex)/i), group: 'Home servers', who: (v) => `${v.vendorProject} ${v.product}`, action: STEPS.nas },
  { test: has(/^rarlab \|/i), group: 'Apps', who: () => 'WinRAR', action: STEPS.winrar },
  { test: has(/^adobe \|.*(acrobat|reader)/i), group: 'Apps', who: () => 'Adobe Acrobat and Reader', action: STEPS.reader },
  { test: has(/^(7-zip|zoom|whatsapp|asus \|.*live update|winzip|vlc|videolan)/i), group: 'Apps', who: (v) => `${v.vendorProject} ${v.product}`, action: STEPS.app },
];

function headlineFor(who: string, group: Group | undefined, impact: Impact, remote: boolean): string {
  if (group === 'Browsers' && (impact.id === 'rce' || impact.id === 'memory')) return `${who}: a booby-trapped web page can take over the browser`;
  if (impact.id === 'other') return `${who}: a flaw under active attack`;
  const where = remote && !['priv', 'memory', 'leak'].includes(impact.id) ? ' remotely' : '';
  return `${who}: attackers can ${impact.verb}${where}`;
}

function toAlert(v: Kev): Alert {
  const rule = BUSINESS_ONLY.test(`${v.product} ${v.vulnerabilityName}`) ? undefined : RULES.find((r) => r.test(v));
  const impact = impactOf(v);
  const text = `${v.shortDescription} ${v.vulnerabilityName}`;
  const remote = /remote attacker|remote, unauthenticated|unauthenticated,? remote|remotely|over (a|the) network/i.test(text) &&
    !/lan-based|adjacent|access to the (local )?network|locally|local attacker|on the network to authenticate/i.test(text);
  // Explicit end-of-life wording only: CISA's boilerplate says "discontinue use ... if mitigations are unavailable" on nearly every entry.
  const endOfLife = /end-of-life|end of life|\bEoL\b|no longer (supported|maintained)/i.test(`${v.requiredAction} ${v.notes ?? ''} ${v.shortDescription}`);
  const who = rule ? rule.who(v) : `${v.vendorProject} ${v.product}`;
  let action = rule ? rule.action : 'Patch it following the vendor\'s advisory (linked in the details). If no fix exists yet, apply the vendor\'s workaround or take it off the internet.';
  if (endOfLife) action = 'This product may no longer get fixes. Replace it, or at least take it off the internet. ' + action;
  return {
    cve: v.cveID,
    dateAdded: v.dateAdded,
    audience: rule ? 'home' : 'work',
    group: rule ? rule.group : 'Business',
    who,
    headline: headlineFor(who, rule?.group, impact, remote),
    means: rule?.group === 'Browsers' && (impact.id === 'rce' || impact.id === 'memory')
      ? 'Just visiting a malicious or hacked website can let an attacker run code in your browser. No download or click on a file needed.'
      : impact.means,
    action,
    ransomware: v.knownRansomwareCampaignUse === 'Known',
    endOfLife,
    remote,
    tech: { vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, description: v.shortDescription, required: v.requiredAction, due: v.dueDate },
  };
}

// ---------- load ----------
const KEV_FILE = resolve(process.env.KEV_FILE ?? '.cache/kev.json');
const daysBefore = (iso: string, days: number) => new Date(Date.parse(iso) - days * 86_400_000).toISOString().slice(0, 10);

function load() {
  if (!site.modules.alerts) return null;
  if (!existsSync(KEV_FILE)) {
    throw new Error(`[alerts] ${KEV_FILE} not found. Run "npm run fetch-alerts" first (the deploy workflow does this automatically).`);
  }
  const parsed = kevSchema.safeParse(JSON.parse(readFileSync(KEV_FILE, 'utf8')));
  if (!parsed.success) throw new Error(`[alerts] ${KEV_FILE} doesn't look like the KEV catalog: ${parsed.error.issues[0]?.message}`);
  const kev = parsed.data;
  const released = kev.dateReleased.slice(0, 10);
  const cfg = site.alerts;
  const all = kev.vulnerabilities.map(toAlert).sort((a, b) => b.dateAdded.localeCompare(a.dateAdded) || b.cve.localeCompare(a.cve));
  const home = all.filter((a) => a.audience === 'home' && a.dateAdded >= daysBefore(released, cfg.homeDays)).slice(0, cfg.max);
  const work = all.filter((a) => a.audience === 'work' && a.dateAdded >= daysBefore(released, cfg.workDays)).slice(0, cfg.max);
  return { catalogVersion: kev.catalogVersion, released, total: kev.vulnerabilities.length, home, work, cfg };
}

export const alerts = load();
