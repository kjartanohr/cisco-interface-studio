---
name: git-and-pr-workflow
description: "Fork-based Git branching, conflict-resistant modular architecture for multi-contributor workshops, upstream rebasing, and Pull Request creation."
---

# Git & Pull Request Workflow

## 1. Fork & Remote Topology

In a multi-contributor workshop, contributors push to their own GitHub fork (`origin`) and open Pull Requests against the upstream repository (`upstream`):

- `origin` -> Contributor's personal fork (`https://github.com/<username>/cisco-interface-studio.git`)
- `upstream` -> Main workshop repository (`https://github.com/kjartanohr/cisco-interface-studio.git`)

Verify remotes before starting:
```bash
git remote -v
```
If cloned directly from `upstream` without a personal fork yet, run:
```bash
gh repo fork --remote
```

## 2. Check Active Pull Requests First

Before selecting or starting a feature, check open/merged PRs so you avoid duplicating work already in flight:

```bash
gh pr list --repo kjartanohr/cisco-interface-studio --state all --limit 30
```

## 3. Feature Branch Naming

Always branch from an up-to-date `upstream/main` — never commit directly on `main`:

```bash
git fetch upstream main
git checkout -B feat/<short-kebab-slug> upstream/main
```

Examples: `feat/vlan-matrix`, `feat/poe-budget-calculator`, `feat/lldp-topology-map`, `feat/ansible-export`.

## 4. Designing Changes to Avoid Merge Conflicts

When many contributors submit PRs in parallel, large edits to `app.js`, `index.html`, or `style.css` cause merge conflicts. Prevent conflicts by design:

1. **Create Dedicated Feature Files**: Place self-contained feature logic in a new file (for example `poe-budget.js` or `topology-map.js`) exposed via `window.<FeatureModule>` + CommonJS `module.exports`.
2. **Keep Core Hooks Minimal**: Add only small, surgical integration hooks in `index.html` (e.g., one `<script src="...">` tag and one button/tab) and `app.js`.
3. **Append Styles Cleanly**: Group new CSS rules in a clearly commented section at the end of `style.css` (or a dedicated stylesheet) without reformatting existing rules.
4. **Separate Test Files**: Place new unit tests in `tests/<feature-slug>-test.js` so multiple PRs do not collide on the same lines of `tests/parser-test.js`.
5. **No Whole-File Auto-Formatting**: Never run formatters that rewrite untouched lines or change CRLF/LF endings across entire files.

## 5. Pre-PR Rebase & Verification

Right before pushing and opening a PR:

```bash
git fetch upstream main
git rebase upstream/main
node tests/parser-test.js
```
*(Also run your feature's test file and `git diff --check`.)*

## 6. Pushing & Opening the Pull Request

Ask/confirm with the user when ready to publish, then push to `origin` and open the PR:

```bash
git push -u origin HEAD
gh pr create \
  --repo kjartanohr/cisco-interface-studio \
  --base main \
  --title "feat: <concise feature title>" \
  --body "## Summary
- What this feature adds for network engineers

## How to Test
1. Open the app and select ...
2. Click ...

## Verification
- [x] \`node tests/parser-test.js\` and feature unit tests pass
- [x] Verified in local browser (SG300 + C9300 presets, Dark + Light theme)
- [x] Zero real IPs, hostnames, or secrets included"
```
