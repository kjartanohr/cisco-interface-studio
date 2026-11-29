# AGENTS.md — Repository Guidelines & Automatic Skill Index

This repository powers **Cisco Switch Interface Studio**, a zero-dependency client-side web application for parsing Cisco `show running-config` / `show tech` files, visually configuring switch interfaces, auditing port security, and generating paste-ready CLI in real time.

When working in this repository (whether building workshop features, fixing bugs, or preparing a Pull Request), **automatically load and follow the relevant skills in `.github/skills/`**:

## Repository Skills (`.github/skills/`)

| Skill | Path | When to Use |
| --- | --- | --- |
| **`engineering-working-style`** | [`.github/skills/engineering-working-style/SKILL.md`](./.github/skills/engineering-working-style/SKILL.md) | Always: direct technical communication, inspect-before-edit workflow, dual Browser/Node IIFE module standard, XSS escaping, and Dark/Light theme rules. |
| **`cisco-cli-and-security`** | [`.github/skills/cisco-cli-and-security/SKILL.md`](./.github/skills/cisco-cli-and-security/SKILL.md) | Parsing or generating Cisco IOS/IOS-XE, SMB (SG300/CBS), or NX-OS CLI; incremental trunk safety; zero-false-delta invariant; and strict RFC 5737 / RFC 7042 anonymization. |
| **`local-web-preview`** | [`.github/skills/local-web-preview/SKILL.md`](./.github/skills/local-web-preview/SKILL.md) | Starting a loopback-only (`127.0.0.1`) HTTP server and opening the local browser so the user can interactively test changes. |
| **`test-and-quality-gate`** | [`.github/skills/test-and-quality-gate/SKILL.md`](./.github/skills/test-and-quality-gate/SKILL.md) | Running syntax checks (`node --check`), `node tests/parser-test.js`, adding unit tests, and verifying Dark/Light UI modes. |
| **`git-and-pr-workflow`** | [`.github/skills/git-and-pr-workflow/SKILL.md`](./.github/skills/git-and-pr-workflow/SKILL.md) | Setting up personal fork + `upstream`, creating `feat/<slug>` branches, isolating new features in separate `.js` files to avoid merge conflicts, rebasing, and opening PRs. |
| **`work-review-gap-audit`** | [`.github/skills/work-review-gap-audit/SKILL.md`](./.github/skills/work-review-gap-audit/SKILL.md) | Pre-PR self-review: checking null telemetry handling (`port.telemetry?.linkState`), empty input state, XSS safety, and verifying every claim with evidence. |
| **`skill-validator`** | [`.github/skills/skill-validator/SKILL.md`](./.github/skills/skill-validator/SKILL.md) | Creating or modifying any `SKILL.md` file under `.github/skills/`. |

## Non-Negotiable Project Invariants

1. **100% Static & Zero Runtime Dependencies**: No `npm install` runtime packages or bundlers. Everything runs directly in the browser (GitHub Pages, `http://127.0.0.1`, and `file://`) using classic `<script src="...">` tags and IIFE modules (`window.<Name>` + CommonJS `module.exports` for `node` tests).
2. **Conflict-Resistant Modularity**: Isolate substantial new features in their own `.js` file (and `tests/<feature>-test.js`) with minimal, surgical wiring in `index.html`, `app.js`, and `style.css`. Never auto-format entire existing files.
3. **Public Repo Security**: Never include real customer configs, passwords, private keys, SNMP communities, emails, real device/person names, or internal production IPs. Use synthetic names and RFC 5737 (`192.0.2.0/24`, `198.51.100.0/24`) / RFC 7042 (`00:00:5e:00:53:xx`) addresses. Escape all parsed config strings with `escapeHtml(...)`.
4. **Verify Before Done**: Run `node tests/parser-test.js` (plus your feature tests and `node --check`) and verify in the live local browser before proposing a commit or Pull Request.

For the complete step-by-step AI workshop guide, read [`PROMPT.md`](./PROMPT.md). For the detailed feature implementation, PR upload, CI, and merge guide, read [`CONTRIBUTING.md`](./CONTRIBUTING.md) alongside [`TEST_PLAN.md`](./TEST_PLAN.md). For the structured task backlog (`TASK-001`–`TASK-020`), suggested module filenames, and measurable acceptance criteria, read [`TASKS.md`](./TASKS.md).
