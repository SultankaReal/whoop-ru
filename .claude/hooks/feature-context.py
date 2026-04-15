#!/usr/bin/env python3
"""
WHOOP.RU — SessionStart Context Injector

Injects dynamic sprint context at the start of each Claude Code session.
stdout on SessionStart is added as context that Claude sees immediately.

Reads feature-roadmap.json + git log to build a context snapshot.
"""
import json
import subprocess
import sys
from pathlib import Path


def get_recent_commits():
    """Analyze git log to understand recent progress."""
    try:
        result = subprocess.run(
            ["git", "log", "--oneline", "-5", "--no-decorate"],
            capture_output=True, text=True, timeout=5
        )
        return result.stdout.strip()
    except Exception:
        return ""


def get_open_todos():
    """Find TODO/FIXME in source code across WHOOP.RU packages."""
    todo_files = []
    search_dirs = ["apps/web/src", "apps/mobile/src", "packages/algorithms/src"]
    for search_dir in search_dirs:
        if not Path(search_dir).exists():
            continue
        try:
            result = subprocess.run(
                ["grep", "-rln", r"TODO\|FIXME\|HACK", search_dir,
                 "--include=*.ts", "--include=*.tsx"],
                capture_output=True, text=True, timeout=5
            )
            files = [f for f in result.stdout.strip().split('\n') if f]
            todo_files.extend(files[:3])
        except Exception:
            pass
    return todo_files[:5]


def load_roadmap():
    """Load feature roadmap from project config."""
    roadmap_path = Path(".claude/feature-roadmap.json")
    if roadmap_path.exists():
        with open(roadmap_path) as f:
            return json.load(f)
    return None


def format_sprint_summary(roadmap):
    """Format current sprint progress."""
    if not roadmap:
        return ""

    current_sprint_name = roadmap.get("current_sprint", "")
    sprints = roadmap.get("sprints", [])

    # Find current sprint
    current_sprint = None
    for sprint in sprints:
        if sprint["name"] == current_sprint_name:
            current_sprint = sprint
            break

    if not current_sprint:
        return ""

    features = current_sprint.get("features", [])
    done = sum(1 for f in features if f.get("status") == "done")
    total = len(features)
    pct = int(done / total * 100) if total > 0 else 0

    return f"{current_sprint_name} ({current_sprint.get('weeks', '')}wk): {done}/{total} complete ({pct}%)"


def get_active_features(roadmap):
    """Get currently in-progress and next features across all sprints."""
    if not roadmap:
        return [], [], []

    in_progress = []
    next_up = []
    blocked = []

    for sprint in roadmap.get("sprints", []):
        for f in sprint.get("features", []):
            status = f.get("status", "")
            if status == "in_progress":
                in_progress.append(f)
            elif status == "next":
                next_up.append(f)
            elif status == "blocked":
                blocked.append(f)

    return in_progress, next_up, blocked


def main():
    roadmap = load_roadmap()
    recent = get_recent_commits()
    todos = get_open_todos()

    parts = []
    parts.append("=== WHOOP.RU Sprint Context ===")

    if roadmap:
        # Sprint progress
        progress = format_sprint_summary(roadmap)
        if progress:
            parts.append(f"Sprint Progress: {progress}")

        in_progress, next_up, blocked = get_active_features(roadmap)

        # Currently building
        for f in in_progress[:2]:
            files = ", ".join(f.get("files", [])[:2])
            us = ", ".join(f.get("us", []))
            line = f"In Progress: [{f['id']}] {f['name']}"
            if us:
                line += f" ({us})"
            if files:
                line += f" → {files}"
            parts.append(line)

        # Next up
        for i, f in enumerate(next_up[:3]):
            us = ", ".join(f.get("us", []))
            prefix = "START HERE: " if i == 0 else "Next: "
            line = f"{prefix}[{f['id']}] {f['name']}"
            if us:
                line += f" ({us})"
            parts.append(line)

        # Blocked
        for f in blocked[:2]:
            deps = ", ".join(f.get("depends_on", []))
            parts.append(f"Blocked: [{f['id']}] {f['name']} — waiting on: {deps}")

    if recent:
        parts.append(f"Recent commits:\n{recent}")

    if todos:
        parts.append(f"TODOs in: {', '.join(todos)}")

    parts.append("=== Use /next for full roadmap ===")

    print('\n'.join(parts))


if __name__ == "__main__":
    main()
