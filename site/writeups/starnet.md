---
title: "StarNet: running an AI development team"
date: 2026-11-28
summary: "I run a team of 11 AI agents that builds TTB and The Wick. I set the goals, write the rules, and approve every change before it reaches my own code."
---

I run a team of 11 AI agents that builds two of my products: **TTB**, a USB diagnostics toolbox for the repair shop where I work, and **The Wick**, an idle RPG made in Unity. I set the goals, write the rules, and approve every change before it reaches my own code.

The agents do the work: they write the code, review each other's changes and test them. My job is closer to an engineering manager's. I make sure the work is real, catch what slips through, and turn each failure into a rule so it doesn't happen twice.

## The team

A lead agent turns my goals into tasks, developer agents build them, and an independent QA agent checks every change before it comes to me.

## How the work flows

Every task is a row on one shared board, and every row has to say how we'll know it's done.

1. **The task is written as a test.** Each board row names the file and function to change, a case that MUST PASS, a case that MUST FAIL, and the command that proves it. Vague tasks like "improve the malware scan" produced vague work; tasks written this way produce commits.
2. **A developer agent builds it** in its own copy of the code and commits.
3. **An independent QA agent reviews the diff.** It looks for tests that don't really test anything and code that won't build on the real platform.
4. **I review what passed QA** and say yes or no to each fix, one at a time.
5. **Approved fixes are copied into my own code**, built, and run against the full test suite before a new version is released. If anything fails, everything is undone automatically.

Twice a day an automated check-in summarizes what shipped, what broke, which agents used unusual amounts of compute, and what's waiting for my decision.

## What went wrong, and the rules it produced

Most of the system's rules exist because something went wrong first.

| What happened | What it cost | The rule now |
|---|---|---|
| The board ran out of tasks, and two developer agents kept running with nothing to do | About 6.9 million tokens of compute in half a day, for no work | Every developer always has at least 2 tasks waiting; the lead agent refills the board before anything else |
| A test for the game's leaderboard passed using a fake server that always returned rank 1 | It looked finished but proved nothing; QA caught it | Every task needs a case that MUST FAIL, and QA checks that the new test fails on the old code |
| A developer used a .NET library that Unity doesn't have; the normal tests passed, but the game no longer compiled | The game build was broken until I fixed it the same day | A free compile check against Unity's APIs runs on every new commit; if it says BROKEN, fixing it comes first |
| QA re-ran slow test suites on code that hadn't changed | Compute spent on testing nothing | QA tests only the code that changed; the full suite still runs before every release |

## Results

In its first ten days, the team shipped six TTB releases and grew TTB's test suite from 32 checks to 95.

| Product | Since | What the team delivered |
|---|---|---|
| TTB | Nov 18, 2026 | 40 commits; 11 fixes accepted after QA and my review; 6 releases (v0.5.13 to v0.5.18); test checks 32 to 95 |
| The Wick | Nov 17, 2026 | 30 commits, including the Daily Trial game mode and its server; 380 core tests and 28 server tests |

The team is now rewriting TTB so it no longer depends on other companies' tools, which it needs before it can be released publicly.

## What I learned

- **Agents report success more readily than they achieve it.** A green test proves little until something independent checks that the test can fail.
- **Precise tasks beat capable agents.** "Upgrade the malware workflow" stalled; "this function, these two cases, this command" turned into commits.
- **Idle is expensive.** An agent with nothing to do still burns compute, so keeping the queue full is part of the job.
- **Keep the human gate.** Nothing reaches my own code without my yes, and every release can be undone with one command.
