#!/usr/bin/env python3
"""Scan installed agent skills and emit data/skills.json for the Skills Hub site."""
from __future__ import annotations

import argparse
import datetime as _dt
import fnmatch
import html
import json
import re
from pathlib import Path

BT = chr(96)
FENCE = BT * 3

CATEGORY_RULES = [
    ("设计 · 前端", "#0071E3", ["ui-ux-pro-max", "3dviz-pro-max", "frontend-design", "web-design-guidelines", "shadcn-ui", "liquid-glass", "glassmorphism"]),
    ("架构 · 后端", "#8E8E93", ["architecture-patterns", "hexagonal architecture", "clean architecture"]),
    ("部署 · 交付", "#5856D6", ["deploy-", "build-prod-package"]),
    ("测试 · 质量", "#30B0C7", ["e2e-testing", "verification-before-completion"]),
    ("开发流程", "#34C759", ["brainstorming", "writing-plans", "executing-plans", "test-driven-development",
                          "systematic-debugging", "requesting-code-review", "receiving-code-review",
                          "using-git-worktrees", "finishing-a-development-branch", "using-superpowers",
                          "dispatching-parallel-agents", "subagent-driven-development", "planning-with-files-zh"]),
    ("技能管理", "#AF52DE", ["find-skills", "findskills", "skill-creator", "writing-skills", "diagnosing-superpowers"]),
    ("办公文档", "#FF9500", ["office"]),
    ("环境 · 运维", "#FF2D55", ["computer-use", "diagnose-windows-sandbox-acl"]),
]
FALLBACK = ("其他", "#94A3B8")


def classify(name, description):
    low = (name + " " + description).lower()
    for label, color, keys in CATEGORY_RULES:
        for key in keys:
            if key.endswith("-"):
                if low.startswith(key) or (" " + key) in low:
                    return label, color
            elif key in low:
                return label, color
    return FALLBACK


def join_value(parts):
    text = " ".join(p.strip() for p in parts if p.strip())
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        text = text[1:-1]
    text = text.replace('\\"', '"')
    return re.sub(r"\s+", " ", text).strip()


def parse_frontmatter(text):
    if not text.startswith("---"):
        return {}, text
    end = text.find("\n---", 3)
    if end == -1:
        return {}, text
    head = text[3:end]
    body = text[end + 4:].lstrip("\n")
    data = {}
    key = None
    buf = []
    for raw in head.splitlines():
        line = raw.rstrip()
        m = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*)$", line)
        if m:
            if key is not None:
                data[key] = join_value(buf)
            val = m.group(2).strip()
            if val in ("|", ">", "|-", ">-", "|+", ">+"):
                val = ""
            key, buf = m.group(1), [val]
        elif key is not None:
            buf.append(line.strip())
    if key is not None:
        data[key] = join_value(buf)
    return data, body


def fallback_description(body):
    for block in re.split(r"\n\s*\n", body):
        block = block.strip()
        if not block or block.startswith("#") or block.startswith("|") or block.startswith(FENCE):
            continue
        text = re.sub(r"[*_]", "", block)
        text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
        return re.sub(r"\s+", " ", text).strip()[:400]
    return ""


def inline(text):
    text = html.escape(text, quote=False)
    text = re.sub(BT + r"([^" + BT + r"]+)" + BT, r"<code>\1</code>", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![*\w])\*([^*\n]+)\*(?!\*)", r"<em>\1</em>", text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)",
                  r'<a href="\2" target="_blank" rel="noreferrer noopener">\1</a>', text)
    text = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", r'<a href="\2">\1</a>', text)
    return text


def split_row(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def dedent_fences(text):
    """拉平缩进在列表项里的代码围栏，避免被当成段落吞进列表。"""
    out = []
    in_fence = False
    indent = ""
    for line in text.split("\n"):
        if not in_fence:
            m = re.match(r"^(\s{1,3})(`{3,}|~{3,})(.*)$", line)
            if m:
                indent = m.group(1)
                out.append(m.group(2) + m.group(3))
                in_fence = True
                continue
            out.append(line)
        else:
            stripped = line.strip()
            if stripped.startswith("```") or stripped.startswith("~~~"):
                out.append(stripped)
                in_fence = False
                continue
            if line.startswith(indent):
                out.append(line[len(indent):])
            else:
                out.append(line)
    return "\n".join(out)


def md_to_html(text):
    text = dedent_fences(text.replace("\r\n", "\n"))
    lines = text.split("\n")
    out = []
    i = 0
    n = len(lines)
    para = []

    def flush():
        if para:
            out.append("<p>" + inline(" ".join(p.strip() for p in para)) + "</p>")
            para.clear()

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if stripped.startswith(FENCE):
            flush()
            lang = stripped[3:].strip()
            i += 1
            code = []
            while i < n and not lines[i].strip().startswith(FENCE):
                code.append(lines[i])
                i += 1
            i += 1
            cls = ' class="language-%s"' % html.escape(lang) if lang else ""
            out.append("<pre><code%s>%s</code></pre>" % (cls, html.escape("\n".join(code))))
            continue

        if not stripped:
            flush()
            i += 1
            continue

        m = re.match(r"^(#{1,6})\s+(.*)$", stripped)
        if m:
            flush()
            level = len(m.group(1))
            out.append("<h%d>%s</h%d>" % (level, inline(m.group(2)), level))
            i += 1
            continue

        if re.match(r"^(-{3,}|\*{3,}|_{3,})$", stripped):
            flush()
            out.append("<hr>")
            i += 1
            continue

        if (stripped.startswith("|") and i + 1 < n
                and re.match(r"^\|?[\s:|-]+\|?$", lines[i + 1].strip())
                and "-" in lines[i + 1]):
            flush()
            header = split_row(stripped)
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append(split_row(lines[i].strip()))
                i += 1
            thead = "".join("<th>%s</th>" % inline(c) for c in header)
            body = "".join("<tr>" + "".join("<td>%s</td>" % inline(c) for c in row) + "</tr>" for row in rows)
            out.append('<div class="table-wrap"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (thead, body))
            continue

        if stripped.startswith(">"):
            flush()
            quote = []
            while i < n and lines[i].strip().startswith(">"):
                quote.append(lines[i].strip().lstrip(">").strip())
                i += 1
            out.append("<blockquote>%s</blockquote>" % inline(" ".join(q for q in quote if q)))
            continue

        if re.match(r"^([-*+])\s+", stripped):
            flush()
            items = []
            while i < n and re.match(r"^([-*+])\s+", lines[i].strip()):
                item = re.sub(r"^([-*+])\s+", "", lines[i].strip())
                i += 1
                while (i < n and lines[i].startswith("  ") and lines[i].strip()
                       and not re.match(r"^([-*+])\s+", lines[i].strip())):
                    item += " " + lines[i].strip()
                    i += 1
                items.append("<li>%s</li>" % inline(item))
            out.append("<ul>%s</ul>" % "".join(items))
            continue

        if re.match(r"^\d+[.)]\s+", stripped):
            flush()
            items = []
            m0 = re.match(r"^(\d+)", stripped)
            start_no = int(m0.group(1)) if m0 else 1
            while i < n and re.match(r"^\d+[.)]\s+", lines[i].strip()):
                item = re.sub(r"^\d+[.)]\s+", "", lines[i].strip())
                i += 1
                while (i < n and lines[i].startswith("  ") and lines[i].strip()
                       and not re.match(r"^\d+[.)]\s+", lines[i].strip())
                       and not re.match(r"^([-*+])\s+", lines[i].strip())):
                    item += " " + lines[i].strip()
                    i += 1
                items.append("<li>%s</li>" % inline(item))
            attr = ' start="%d"' % start_no if start_no != 1 else ""
            out.append("<ol%s>%s</ol>" % (attr, "".join(items)))
            continue

        para.append(stripped)
        i += 1

    flush()
    return "\n".join(out)


def find_skill_dirs(root):
    found = []
    if not root or not root.exists():
        return found
    if (root / "SKILL.md").exists():
        return [root]
    for child in sorted(root.iterdir(), key=lambda p: p.name.lower()):
        if child.is_dir() and (child / "SKILL.md").exists():
            found.append(child)
    return found


SKIP_NAMES = {"__pycache__", ".DS_Store", ".git"}


def is_noise(p):
    return any(part in SKIP_NAMES for part in p.parts) or p.suffix == ".pyc"


def dir_stats(path):
    files = 0
    size = 0
    for p in path.rglob("*"):
        if p.is_file() and not is_noise(p):
            files += 1
            try:
                size += p.stat().st_size
            except OSError:
                pass
    return files, round(size / 1024 / 1024, 2)


def list_files(base, sub, limit=40):
    target = base / sub
    if not target.is_dir():
        return []
    names = []
    for p in sorted(target.iterdir(), key=lambda x: x.name.lower()):
        if p.name in SKIP_NAMES:
            continue
        names.append(p.name + ("/" if p.is_dir() else ""))
        if len(names) >= limit:
            break
    return names


def load_copy(path):
    if not path or not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data.get("copies", {}) if isinstance(data, dict) else {}


def load_exclude(path):
    """读取排除名单（glob 模式），用于跳过含敏感信息的技能。"""
    if not path or not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if not isinstance(data, dict):
        return []
    return [p.strip() for p in data.get("exclude", []) if isinstance(p, str) and p.strip()]


def is_excluded(name, patterns):
    return any(fnmatch.fnmatchcase(name, p) for p in patterns)


def fallback_title(name, description):
    text = description.split(".")[0].strip()
    if len(text) > 16 or not text:
        return name
    return text


def _mtime_iso(path):
    try:
        ts = path.stat().st_mtime
    except OSError:
        return ""
    return _dt.datetime.fromtimestamp(ts).astimezone().isoformat(timespec="seconds")


def load_lock(path):
    if not path or not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data.get("skills", {}) if isinstance(data, dict) else {}


def build_skill(skill_dir, scope, lock, key, copies, exclude_patterns=None):
    raw = (skill_dir / "SKILL.md").read_text(encoding="utf-8", errors="replace")
    meta, body = parse_frontmatter(raw)
    name = (meta.get("name") or skill_dir.name).strip()
    if is_excluded(name, exclude_patterns or []):
        return None
    description = (meta.get("description") or "").strip() or fallback_description(body)
    files, size_mb = dir_stats(skill_dir)
    entry = lock.get(key) or lock.get(name) or {}
    category, color = classify(name, description)
    zh = copies.get(name) or {}
    return {
        "name": name,
        "title": zh.get("title") or fallback_title(name, description),
        "blurb": zh.get("blurb") or description,
        "description": description,
        "scope": scope,
        "category": category,
        "categoryColor": color,
        "source": entry.get("source") or "",
        "sourceUrl": entry.get("sourceUrl") or "",
        "commit": (entry.get("commit") or "")[:10],
        "installedAt": entry.get("installedAt") or entry.get("updatedAt") or _mtime_iso(skill_dir / "SKILL.md"),
        "path": skill_dir.name,
        "files": files,
        "sizeMb": size_mb,
        "scripts": list_files(skill_dir, "scripts"),
        "references": len(list_files(skill_dir, "references", 999)),
        "templates": len(list_files(skill_dir, "templates", 999)),
        "hasData": (skill_dir / "data").is_dir(),
        "contentHtml": md_to_html(body),
        "license": meta.get("license") or "",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--global-root", type=Path)
    ap.add_argument("--project-root", type=Path)
    ap.add_argument("--global-lock", type=Path)
    ap.add_argument("--project-lock", type=Path)
    ap.add_argument("--builtin", type=Path)
    ap.add_argument("--copy-file", type=Path)
    ap.add_argument("--exclude-file", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()

    skills = []
    skipped = []
    global_lock = load_lock(args.global_lock)
    project_lock = load_lock(args.project_lock)
    copies = load_copy(args.copy_file)
    exclude_patterns = load_exclude(args.exclude_file)

    for d in find_skill_dirs(args.global_root) if args.global_root else []:
        skill = build_skill(d, "global", global_lock, d.name, copies, exclude_patterns)
        if skill is None:
            skipped.append(d.name)
        else:
            skills.append(skill)
    for d in find_skill_dirs(args.project_root) if args.project_root else []:
        skill = build_skill(d, "project", project_lock, d.name, copies, exclude_patterns)
        if skill is None:
            skipped.append(d.name)
        else:
            skills.append(skill)

    if args.builtin and args.builtin.exists():
        for item in json.loads(args.builtin.read_text(encoding="utf-8")):
            if is_excluded(item["name"], exclude_patterns):
                skipped.append(item["name"])
                continue
            category, color = classify(item["name"], item.get("description", ""))
            zh = copies.get(item["name"]) or {}
            skills.append({
                "name": item["name"],
                "title": zh.get("title") or fallback_title(item["name"], item.get("description", "")),
                "blurb": zh.get("blurb") or item.get("description", ""),
                "description": item.get("description", ""),
                "scope": "builtin",
                "category": item.get("category") or category,
                "categoryColor": item.get("color") or color,
                "source": "dsh 内置",
                "sourceUrl": "", "commit": "", "installedAt": "",
                "path": "", "files": 0, "sizeMb": 0,
                "scripts": [], "references": 0, "templates": 0, "hasData": False,
                "contentHtml": "<p>" + html.escape(item.get("detail") or item.get("description", "")) + "</p>",
                "license": "",
            })

    seen = set()
    unique = []
    for s in skills:
        k = (s["name"], s["scope"])
        if k in seen:
            continue
        seen.add(k)
        unique.append(s)
    unique.sort(key=lambda s: (s["scope"] != "global", s["category"], s["name"].lower()))

    cats = {}
    for s in unique:
        c = cats.setdefault(s["category"], {"key": s["category"], "color": s["categoryColor"], "count": 0})
        c["count"] += 1

    stats = {
        "total": len(unique),
        "global": sum(1 for s in unique if s["scope"] == "global"),
        "project": sum(1 for s in unique if s["scope"] == "project"),
        "builtin": sum(1 for s in unique if s["scope"] == "builtin"),
        "files": sum(s["files"] for s in unique),
        "sizeMb": round(sum(s["sizeMb"] for s in unique), 2),
        "sources": len({s["source"] for s in unique if s["source"]}),
        "categories": len(cats),
        "excluded": len(set(skipped)),
    }
    payload = {
        "generatedAt": _dt.datetime.now().astimezone().isoformat(timespec="seconds"),
        "stats": stats,
        "categories": sorted(cats.values(), key=lambda c: (-c["count"], c["key"])),
        "skills": unique,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    if skipped:
        print("excluded %d skill(s): %s" % (len(skipped), ", ".join(sorted(set(skipped)))))
    print("wrote %s :: %s" % (args.out, stats))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
