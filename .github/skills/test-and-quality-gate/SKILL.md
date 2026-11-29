---
name: test-and-quality-gate
description: "Four-stage deterministic quality gate covering JS syntax validation, zero-dependency Node unit tests, browser UI verification, and secret scanning."
---

# Test & Quality Gate

Every new feature or bugfix must pass all 4 stages before creating a Pull Request.

```text
[Stage 1: JS Syntax Check] -> [Stage 2: Unit & Regression Tests] -> [Stage 3: Live UI Check] -> [Stage 4: Sanitization & Diff Check]
```

## Stage 1 — Syntax Validation

Run `node --check` on every modified or newly created `.js` file to catch syntax errors immediately:

```bash
node --check presets.js
node --check cisco-parser.js
node --check app.js
```
*(Include any new `<feature>.js` files you added.)*

## Stage 2 — Automated Unit & Regression Tests

1. Run the core regression suite:
   ```bash
   node tests/parser-test.js
   ```
2. **Add Focused Tests for Your Feature**:
   - Use Node's built-in `node:assert/strict` (zero external test libraries).
   - Prefer adding a dedicated test file `tests/<feature-name>-test.js` (to avoid merge conflicts in `tests/parser-test.js`) and run both, or append cleanly at the bottom of `tests/parser-test.js`.
   - Test real behavior and edge cases (empty input, Cisco SMB vs IOS-XE dialect differences, VLAN range boundaries `1..4094`, zero false delta on untouched configs).

## Stage 3 — Live Browser & Theme Verification

Verify in the local browser (`http://127.0.0.1:8088`) that:

- Both **Demo: Cisco SG300-28 (`show tech`)** and **Demo: Catalyst C9300-24P (`IOS-XE`)** presets load without console errors.
- Interactive controls update the right-hand CLI output pane in real time.
- Both **🌙 Dark Mode** and **☀️ Light Mode** render with legible contrast and clean layout.
- Opening `index.html` directly without a bundler continues to work (classic `<script src="...">` loading order respected).

## Stage 4 — Sanitization & Git Diff Hygiene

Before committing:

1. Check for whitespace errors or leftover merge conflict markers:
   ```bash
   git diff --check
   ```
2. Verify no temporary files, editor swap files, or real network configs/IPs/credentials are staged:
   ```bash
   git status --short
   ```
