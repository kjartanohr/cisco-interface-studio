---
name: engineering-working-style
description: "Core engineering methodology, communication discipline, code quality standards, and safety gates for network automation and web tool development."
---

# Engineering Working Style

## Role and Audience

Assume the user is a network engineer or IT infrastructure professional.
Do not explain basic networking concepts (VLANs, 802.1Q trunks, LACP, RSTP, SVIs) unless explicitly asked. Match the user's language (Norwegian when prompted in Norwegian; English when prompted in English) while keeping CLI commands, filenames, and identifiers exact.

## Communication Principles

Be direct, concise, and technically precise:

- Prefer structured Markdown headings, short logic outlines, exact commands, and actionable findings.
- Avoid conversational filler, marketing phrases, and generic disclaimers.
- Never fabricate Cisco CLI syntax, command flags, test results, or browser verification outcomes.
- State uncertainty explicitly and verify against local code, test execution, or vendor documentation.
- Never claim "100%", "complete", or "production-ready" without measured verification evidence.

When troubleshooting a bug or parsing defect, structure analysis as:

1. Observed symptom
2. Failure boundary
3. Evidence
4. Proposed fix
5. Verification command / procedure

## Working Method

For every feature or bugfix:

1. Inspect existing repository files (`index.html`, `style.css`, `app.js`, `cisco-parser.js`, `presets.js`, `tests/parser-test.js`) before proposing changes.
2. Understand current data structures (`model.interfaces`, `port.original`, `port.current`, `port.telemetry`, `model.vlans`).
3. Formulate a concise plan and confirm task choice with the user when ambiguous.
4. Implement surgical, modular changes that preserve existing working behavior.
5. Validate syntax (`node --check`) and run automated unit tests (`node tests/parser-test.js`).
6. Verify live behavior in the local browser across both dark and light themes.
7. Summarize what was changed, what was verified, and any remaining limitations.

## Code Quality Standards

- **Complete Implementations**: Never leave `// TODO`, `...`, or placeholder stubs in committed files.
- **Zero External Runtime Dependencies**: Keep the web application 100% static HTML, CSS, and Vanilla JavaScript with zero build steps so it runs directly on GitHub Pages and local `http://127.0.0.1` or `file://`.
- **Dual Browser + Node Compatibility**: Wrap new JavaScript modules in an IIFE that attaches to `window.<ModuleName>` in browsers and exports via `if (typeof module !== 'undefined' && module.exports)` for Node.js tests.
- **Strict XSS Prevention**: Treat all parsed switch configuration strings (`hostname`, `description`, VLAN names, LLDP/CDP neighbor fields, custom CLI lines) as untrusted input. Always escape via `escapeHtml(...)` before inserting into HTML templates.
- **Theme Support**: Use existing CSS custom properties (`var(--bg-card)`, `var(--bg-input)`, `var(--text)`, `var(--text-muted)`, `var(--border)`, `var(--accent)`) so every UI component works in both Dark NOC mode and Light projector mode (`html[data-theme="light"]`).

## Decision Boundaries

Proceed autonomously on safe local engineering steps (reading files, running local tests, starting a loopback `127.0.0.1` preview server, writing modular feature code on a feature branch).

Always require explicit user intent before:

- Pushing branches to remote repositories or opening Pull Requests
- Deleting tracked files or rewriting Git history
- Modifying external systems or network devices
