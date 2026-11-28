# Tavarras Davis — personal site

[![Deploy site](https://github.com/Dtavarras/Bio-site/actions/workflows/deploy.yml/badge.svg)](https://github.com/Dtavarras/Bio-site/actions/workflows/deploy.yml)

**Live: [dtavarras.github.io/Bio-site](https://dtavarras.github.io/Bio-site/)**

Electronics repair technician and cybersecurity student (WGU; CompTIA A+, Network+, Security+, Project+, ITIL).
This is my portfolio. It's also a small site engine I can reuse to build sites for other people.

![Home page](docs/screenshots/home.webp)

## What's on it

- **Hologram portrait.** A 3D voxel bust made from a single photo. An AI depth model estimates the face's shape offline, and three.js renders it with scanlines, glitches and drift that follows the mouse. It falls back to a flat image without WebGL and respects "reduce motion."
- **Bench Triage.** A diagnosis game built from real repair jobs. Run tests against a bench-time budget, make the call, and see what actually fixed it. Scoring rewards the cheapest test that proves the cause.
- **Phish Tank.** Legit or scam, on a timer. Tap a link to see where it really goes. About a third of the messages are legit but look suspicious, so players learn to check instead of clicking "Phish" on everything.
- **Security alerts in plain English.** Every flaw on CISA's Known Exploited Vulnerabilities list, translated into what it means and the exact menu path to fix it. Split into home and business tabs and rebuilt daily.
- **[StarNet](https://dtavarras.github.io/Bio-site/projects/starnet/).** How I run a team of 11 AI agents that builds my other projects, and the rules each failure produced.

| Bench Triage | Security alerts | Phone |
|---|---|---|
| ![Bench Triage](docs/screenshots/bench-triage.webp) | ![Security alerts](docs/screenshots/alerts.webp) | ![Phone layout](docs/screenshots/phone.webp) |

## How it's built

- **[Astro](https://astro.build), static output, hosted on GitHub Pages.** A GitHub Actions workflow builds and deploys on every push to `main`, and once a day to pull fresh alert data.
- **Engine and content are separate.** Everything about me lives in `site/` (JSON, Markdown, images). `src/` holds no personal details. The build checks the content against a schema and fails with a plain message, for example `theme.accent: must be a 6-digit hex colour`, instead of shipping a broken page.
- **The alerts translator is rule-based.** It uses no AI API and no API key, and the same input always gives the same output. Every headline was checked against CISA's original description before release.
- **Privacy.** The email address is never in the HTML as plain text. Only a 120×120 voxel version of the portrait is in the repo, not the photo.

## Run it locally

```bash
npm install
npm run fetch-alerts   # downloads CISA's catalog to .cache/ (needed for the Alerts page)
npm run dev            # then open the address it prints
```

Node 22.23 or later.

## Reuse it for someone else

Swap the `site/` folder and push. [`TEMPLATE.md`](TEMPLATE.md) walks through it in about 30 minutes, and covers how to
write game cases, write-ups and hologram data for a new person.

```
site/          content: site.json, projects.json, games/, writeups/, public/ (images)
src/           engine: layouts, components, pages, content checks
scripts/       fetch-alerts.mjs (CISA catalog download)
tools/         hologram/make_hologram.py (photo → voxel hologram data, runs offline)
.github/       deploy workflow
```

## Data and credits

- Security alerts: [CISA Known Exploited Vulnerabilities catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) (US government, public domain). The plain-English wording is mine, not CISA's.
- Depth model for the hologram: MiDaS v2.1 small, from [isl-org/MiDaS](https://github.com/isl-org/MiDaS).
- 3D rendering: [three.js](https://threejs.org). Fonts: Inter, Orbitron and Rajdhani via Google Fonts.
- Game brands in Phish Tank are made up. Bench Triage cases come from real jobs, with customer details removed.
