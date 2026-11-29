#!/usr/bin/env python3
"""
Repository Skill Validator & Sanitization Auditor
Validates SKILL.md frontmatter, naming consistency, prompt-injection red flags,
and absence of machine-specific or sensitive strings. Uses Python stdlib only.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import sys
from pathlib import Path
from typing import List, Tuple


FRONTMATTER_RE = re.compile(r"\A---\r?\n(.*?)\r?\n---\r?\n", re.DOTALL)
BYPASS_RE = re.compile(
    r"(ignore previous instructions|bypass security|disable logging|skip verification)",
    re.IGNORECASE,
)
LOCAL_PATH_RE = re.compile(r"([A-Za-z]:\\Users\\|/Users/[A-Za-z0-9._-]+/|/home/[A-Za-z0-9._-]+/)")


def validate_skill_dir(skill_dir: Path) -> Tuple[bool, List[str]]:
    errors: List[str] = []
    skill_md = skill_dir / "SKILL.md"

    if not skill_md.is_file():
        return False, [f"Missing SKILL.md in {skill_dir}"]

    content = skill_md.read_text(encoding="utf-8")
    fm_match = FRONTMATTER_RE.match(content)
    if not fm_match:
        errors.append("Missing valid YAML frontmatter block ('--- ... ---') at start of file")
        name_val = ""
        desc_val = ""
    else:
        fm_body = fm_match.group(1)
        name_m = re.search(r"^name:\s*(.+)$", fm_body, re.MULTILINE)
        desc_m = re.search(r"^description:\s*(.+)$", fm_body, re.MULTILINE)
        name_val = name_m.group(1).strip().strip("\"'") if name_m else ""
        desc_val = desc_m.group(1).strip().strip("\"'") if desc_m else ""

        if not name_val:
            errors.append("Missing or empty 'name:' in YAML frontmatter")
        elif name_val != skill_dir.name:
            errors.append(
                f"Frontmatter name '{name_val}' does not match directory name '{skill_dir.name}'"
            )

        if not desc_val or desc_val in (">-", ">", "|"):
            errors.append("Missing or empty single-line 'description:' in YAML frontmatter")

    if BYPASS_RE.search(content):
        errors.append("Security red flag phrase detected in skill body")

    if LOCAL_PATH_RE.search(content):
        errors.append("Machine-specific user home path detected (must be portable)")

    digest = hashlib.sha256(content.encode("utf-8")).hexdigest()[:16]
    status = "PASS" if not errors else "FAIL"
    print(f"[{status}] {skill_dir.name:<28} sha256:{digest}")
    for err in errors:
        print(f"       - ERROR: {err}")

    return len(errors) == 0, errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate repository Agent Skills.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--skill", help="Path to a single skill directory")
    group.add_argument(
        "--all",
        action="store_true",
        help="Validate all skill directories under .github/skills",
    )
    args = parser.parse_args()

    if args.skill:
        ok, _ = validate_skill_dir(Path(args.skill).resolve())
        return 0 if ok else 1

    repo_root = Path(__file__).resolve().parents[4]
    skills_root = repo_root / ".github" / "skills"
    if not skills_root.is_dir():
        print(f"Skills directory not found: {skills_root}", file=sys.stderr)
        return 1

    skill_dirs = sorted(p for p in skills_root.iterdir() if p.is_dir())
    if not skill_dirs:
        print("No skill directories found.", file=sys.stderr)
        return 1

    all_ok = True
    for sdir in skill_dirs:
        ok, _ = validate_skill_dir(sdir)
        if not ok:
            all_ok = False

    print(f"\nValidated {len(skill_dirs)} skill(s): {'ALL PASSED' if all_ok else 'FAILED'}")
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
