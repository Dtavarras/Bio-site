# Personal site engine

One codebase, one content folder per person. The engine (`src/`) never holds anyone's details; everything about a
person lives in `site/`. The build checks that folder against a schema and stops with a plain message if anything is
wrong, so a typo never ships a broken page.

```
site/                 <- the only folder you edit per person
  site.json           name, bio, links, experience, colours, modules, deploy address
  projects.json       project cards
  public/             photo and any other files served as-is
src/                  <- the engine: layouts, components, pages, modules
.github/workflows/    build + deploy to GitHub Pages
```

## Set up a new person (about 30 minutes)

1. Create their repo from this one (GitHub: **Use this template**, or copy the files without `site/`).
2. Replace `site/site.json` and `site/projects.json` with theirs. Put their photo in `site/public/`.
3. Set `deploy`:
   - Pages project site (`https://<user>.github.io/<repo>/`): `"site": "https://<user>.github.io"`, `"base": "/<repo>"`
   - User site (`<user>.github.io` repo) or custom domain: `"base": ""`
4. Pick `theme.accent` (light mode) and `theme.accentDark` (dark mode). Check contrast on both.
5. Turn modules on or off in `modules`.
6. Test locally: `npm install`, `npm run fetch-alerts` (only if `alerts` is on), then `npm run dev` and open the address it prints.
7. In their repo: **Settings → Pages → Source: GitHub Actions**. Push to `main`. The workflow builds and deploys.

Preview someone else's folder without swapping files: `SITE_DIR=clients/jane npm run dev`.

## Fields

`site.json`: see `src/lib/config.ts` (`siteSchema`) for every field, which ones are optional, and the rules.
Required: `meta`, `deploy`, `profile` (name, tagline, about), `theme.accent`. `profile.photo` is optional.
The email in `contact.email` is never written into the page as plain text; it is assembled when the visitor clicks.
Visitor counts (optional): sign up free at goatcounter.com, then add `"analytics": { "goatcounter": "<code>" }`; the counts show on <code>.goatcounter.com. No cookies, so no cookie banner is needed.

`projects.json`: a list of `{ slug, title, summary, details?, tags?, status?, featured?, links? }`.
`featured: true` puts a project first. Leave `links` empty for private projects. Optional `icon` (usb, crown, gear,
globe, network, star, code, cube, wrench, shield, gamepad) and `color` (hex) style its card.

**Write-ups:** for a project with a longer story, add `site/writeups/<name>.md` (front matter: `title`, `date`,
`summary`; body in Markdown, tables allowed) and set `"writeup": "<name>"` on the project. It gets its own page at
`/projects/<name>/`, and the project card links to it.

## Modules

| Module | Status |
|---|---|
| `hologram` | done: voxel 3D portrait in the hero. Make the data with `tools/hologram/make_hologram.py` (see the script header) |
| `games` | done: Bench Triage (`site/games/bench-triage.json`) and Phish Tank (`site/games/phish-tank.json`). Each game appears only if its file exists. Adds a Games page, nav link and home card |
| `alerts` | done: plain-English security alerts from CISA's KEV catalog, split into home and business, refreshed daily by the deploy workflow |

## Writing Bench Triage cases

Each case in `site/games/bench-triage.json` is one device on the bench. The build rejects a case that breaks a rule.

```json
{
  "id": "short-slug",
  "device": "iPhone 14 Pro Max",
  "category": "Phone",
  "intake": "What the customer says is wrong.",
  "clock": 40,
  "tests": [
    { "id": "meter", "label": "What the tech does", "minutes": 3, "key": true, "result": "What they find." }
  ],
  "diagnoses": [ { "label": "The real cause", "correct": true }, { "label": "A believable wrong answer" } ],
  "debrief": "What actually happened.",
  "lesson": "The one-line habit that solves the next one faster."
}
```

Rules: exactly one correct diagnosis; at least one `key` test (the test that proves the cause);
the key tests must fit inside `clock`. Make wrong answers believable and put a tempting slow test
(a parts swap) in the list, because the game is about choosing the cheapest test that proves the cause.
Never use customer names, computer names or serial numbers.

Scoring: correct call 100 points, plus up to 50 for bench time left, but only if a key test was run.
A correct call made without a key test is a lucky guess: 60 points, no time bonus.

For another trade (mechanic, nurse, HVAC), the same file format works: the device is the car or patient,
the tests are their checks.

## Writing Phish Tank messages

Each message in `site/games/phish-tank.json`:

```json
{
  "id": "short-slug",
  "kind": "email",
  "from": "Display name",
  "address": "sender@domain.com",
  "subject": "Subject line",
  "body": "Paragraphs separated by a blank line (\\n\\n).",
  "links": [{ "text": "What the link says", "href": "Where it really goes" }],
  "attachment": "file.htm",
  "answer": "phish",
  "flags": ["What to notice"],
  "explain": "Why, and what to do instead."
}
```

`kind` is `email`, `sms`, `popup` or `qr`. `address`, `subject`, `links` and `attachment` are optional.
The set needs both phish and legit messages; aim for about one legit in three, and make some legit ones
look suspicious at first glance. Use made-up brands only. Links are shown, never opened.

## Security alerts

`npm run fetch-alerts` downloads CISA's Known Exploited Vulnerabilities catalog to `.cache/kev.json`
(cisa.gov first, then CISA's GitHub mirror; keeps the old copy if both fail). The build turns it into
plain-English alerts with rules in `src/lib/alerts.ts`: no AI and no API key, and the same input always
gives the same output.

- Home devices (Windows, Office, Apple, browsers, Android, routers, home servers, common apps) get exact
  update steps. Everything else goes to the "IT & business" tab with the vendor-advisory instruction.
- Settings in `site.json` under `alerts`: `homeDays` (default 365), `workDays` (default 60), `max` per tab (default 40).
- To cover a new product, add a rule to `RULES`; for a new kind of flaw, add an entry to `IMPACTS`.
  After a rule change, read every headline against CISA's description before publishing.
- The deploy workflow runs daily at 11:23 UTC. GitHub pauses scheduled workflows in a public repo after
  60 days with no commits, so push something (or run the workflow by hand) at least every two months.
