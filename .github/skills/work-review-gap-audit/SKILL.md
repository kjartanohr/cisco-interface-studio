---
name: work-review-gap-audit
description: "Independent pre-PR self-review and evidence audit to catch regressions, XSS risks, Cisco CLI edge cases, and unverified claims before submission."
---

# Pre-PR Work Review & Gap Audit

## Core Principles

- Do not trust assumptions or memory — verify every requirement against current file contents and actual command/test output.
- Distinguish clearly between:
  - `VERIFIED`: Proven by an executed test or live browser check.
  - `OBSERVED`: Inspected in static code/config without runtime execution.
  - `UNVERIFIED`: Not yet tested (must be stated explicitly or tested before claiming success).
- Retract or qualify any claim stronger than the collected evidence.

## Pre-Submission Audit Checklist

Run through these checks before declaring a feature ready for Pull Request:

1. **Zero Regression on Existing Functionality**:
   - Does `node tests/parser-test.js` pass with exit code `0`?
   - Does an untouched preset still produce **zero** false delta CLI lines?
2. **Cisco Dialect & Edge-Case Coverage**:
   - Does the feature handle both Cisco SMB (`gigabitethernet1`, `vlan 105`, `Port-channel5`) and Cisco IOS-XE (`GigabitEthernet1/0/1`, `TenGigabitEthernet1/1/1`, `Vlan99`)?
   - What happens when `show tech` operational telemetry (`port.telemetry`) is `null` (e.g., when a user pastes a plain `show running-config` or a single `interface` stanza)? Ensure optional chaining (`port.telemetry?.linkState`) prevents `TypeError` crashes!
   - What happens when the user clears the input textarea (`0` interfaces)? Ensure empty-state UI renders gracefully.
3. **Security & Sanitization Check**:
   - Are all user/config strings escaped with `escapeHtml(...)` before DOM insertion?
   - Are all test fixtures and presets free of real hostnames, emails, MACs, passwords, and non-documentation IP addresses?
4. **UI & Theme Consistency**:
   - Does the UI remain usable on standard laptop widths (`1280px–1440px`) as well as projector Light Mode (`☀️ Lys modus`)?
5. **Merge Readiness**:
   - Run `git status` and `git diff --stat` to confirm only intended files are modified, with zero leftover temporary files or debug `console.log` spam.
