"""Skill mirroring, skill overlay injection, per-tool worker adapter generation, CLAUDE.md sync, and drift detection."""

from __future__ import annotations

import json
import shutil
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .cli import AicoError, to_posix_rel
from .frontmatter import dump_frontmatter, parse_frontmatter
from .fs import check_utf8_lf, read_text_utf8, write_text_atomic
from .manifest import ALLOWED_TOOLS, OPTIONAL_SKILLS, WORKER_LEVELS, AicoContext, resolve_optional_skills
from .markdown_links import FENCE_RE, HEADING_RE
from .markers import (
    find_forbidden_marker_lines,
    remove_override_block,
    trim_override_body,
    upsert_override_block,
    validate_markers,
)

CLAUDE_MD_EXPECTED = "@AGENTS.md\n"
ANTIGRAVITY_WORKER_TOOLS: tuple[str, ...] = (
    "read_file",
    "edit_file",
    "write_file",
    "run_command",
    "manage_task",
    "search_web",
)


@dataclass
class SyncPlan:
    writes: list[tuple[Path, str]] = field(default_factory=list)
    deletes: list[Path] = field(default_factory=list)
    delete_dirs: list[Path] = field(default_factory=list)
    cleanup_dirs: list[Path] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    skill_marker_errors: list[tuple[str, list[str]]] = field(default_factory=list)


def _logical_rel(path: Path, base: Path) -> str:
    """Return POSIX relative path without following symlinks."""
    try:
        return path.relative_to(base).as_posix()
    except ValueError:
        return to_posix_rel(path, base)


def _file_matches_text(path: Path, expected: str) -> bool:
    """Return True iff path exists as a UTF-8 (no BOM) file whose raw content equals expected."""
    if not path.is_file():
        return False
    try:
        raw = path.read_bytes()
        if raw.startswith(b"\xef\xbb\xbf"):
            return False
        return raw.decode("utf-8") == expected
    except (OSError, UnicodeDecodeError):
        return False


def _find_h1_lines_outside_fences(text: str) -> list[int]:
    """Return 1-based line numbers of H1 headings ('# ...') outside fenced code blocks."""
    h1_lines: list[int] = []
    fence_char: str | None = None
    fence_len = 0
    for idx, line in enumerate(text.splitlines()):
        m_fence = FENCE_RE.match(line)
        if fence_char is None:
            if m_fence:
                fence_char = m_fence.group(1)[0]
                fence_len = len(m_fence.group(1))
                continue
        else:
            if (
                m_fence
                and m_fence.group(1)[0] == fence_char
                and len(m_fence.group(1)) >= fence_len
                and m_fence.group(2).strip() == ""
            ):
                fence_char = None
                fence_len = 0
            continue
        m_head = HEADING_RE.match(line)
        if m_head and len(m_head.group(1)) == 1 and m_head.group(3).strip():
            h1_lines.append(idx + 1)
    return h1_lines


def _is_aico_managed_claude_md(path: Path) -> bool:
    if not path.is_file():
        return False
    text = read_text_utf8(path)
    return text.strip() == "@AGENTS.md"


def _toml_escape_basic(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def _toml_multiline(value: str) -> str:
    # Escape triple double-quotes safely inside TOML multiline basic string
    norm = value.replace("\r\n", "\n").replace("\r", "\n")
    escaped = norm.replace("\\", "\\\\").replace('"""', '\\"\\"\\"')
    return f'"""\n{escaped}"""'


def _render_markdown_worker(
    name: str,
    description: str,
    body: str,
    model: str,
    effort: str,
    *,
    effort_key: str | None = "effort",
    extra_fields: dict[str, Any] | None = None,
) -> str:
    fm: dict[str, Any] = {"name": name, "description": description}
    if model.strip():
        fm["model"] = model.strip()
    if effort_key and effort.strip():
        fm[effort_key] = effort.strip()
    key_order = ["name", "description", "model"]
    if effort_key:
        key_order.append(effort_key)
    if extra_fields:
        for k, v in extra_fields.items():
            fm[k] = v
            if k not in key_order:
                key_order.append(k)
    return dump_frontmatter(fm, body, key_order=key_order)


def _render_codex_worker_toml(
    name: str,
    description: str,
    body: str,
    model: str,
    effort: str,
) -> str:
    lines = [
        f"name = {_toml_escape_basic(name)}",
        f"description = {_toml_escape_basic(description)}",
    ]
    if model.strip():
        lines.append(f"model = {_toml_escape_basic(model.strip())}")
    if effort.strip():
        lines.append(f"model_reasoning_effort = {_toml_escape_basic(effort.strip())}")
    lines.append(f"developer_instructions = {_toml_multiline(body.strip() + chr(10))}")
    rendered = "\n".join(lines) + "\n"
    try:
        tomllib.loads(rendered)
    except tomllib.TOMLDecodeError as exc:
        raise AicoError(f"Codex ワーカー TOML の生成検証に失敗しました ({name}): {exc}") from exc
    return rendered


def _worker_target_path(repo_root: Path, tool: str, level: str) -> Path:
    if tool == "claude":
        return repo_root / ".claude" / "agents" / f"worker-{level}.md"
    if tool == "codex":
        return repo_root / ".codex" / "agents" / f"worker-{level}.toml"
    if tool == "antigravity":
        return repo_root / ".agents" / "agents" / f"worker-{level}.md"
    if tool == "copilot":
        return repo_root / ".github" / "agents" / f"worker-{level}.agent.md"
    raise AicoError(f"未対応のツールです: {tool}")


def _load_skill_overlays(
    repo: Path,
    mgmt: Path,
    valid_target_skills: set[str],
    disabled_optional_skills: set[str],
) -> tuple[dict[str, str], set[str], list[str], list[str]]:
    """Load and validate project-specific skill overlays from <management_root>/custom/skills/.

    Returns (overlays_by_skill, errored_skill_names, errors, warnings).
    """
    overlays: dict[str, str] = {}
    errored_skills: set[str] = set()
    errors: list[str] = []
    warnings: list[str] = []

    custom_dir = mgmt / "custom"
    custom_skills_dir = custom_dir / "skills"
    repo_resolved = repo.resolve()
    rel_custom_dir = _logical_rel(custom_dir, repo)
    rel_dir = _logical_rel(custom_skills_dir, repo)

    if custom_dir.is_symlink():
        resolved_custom = custom_dir.resolve()
        try:
            resolved_custom.relative_to(repo_resolved)
        except ValueError:
            errors.append(f"{rel_custom_dir}: リポジトリ外を参照するシンボリックリンクは許可されていません")
            return overlays, set(valid_target_skills), errors, warnings
        if not resolved_custom.exists():
            errors.append(f"{rel_custom_dir}: リンク先が存在しない破損シンボリックリンクです")
            return overlays, set(valid_target_skills), errors, warnings

    if not custom_skills_dir.is_symlink() and not custom_skills_dir.exists():
        return overlays, errored_skills, errors, warnings

    resolved_dir = custom_skills_dir.resolve()
    try:
        resolved_dir.relative_to(repo_resolved)
    except ValueError:
        errors.append(f"{rel_dir}: リポジトリ外を参照するシンボリックリンクは許可されていません")
        return overlays, set(valid_target_skills), errors, warnings
    if custom_skills_dir.is_symlink() and not resolved_dir.exists():
        errors.append(f"{rel_dir}: リンク先が存在しない破損シンボリックリンクです")
        return overlays, set(valid_target_skills), errors, warnings

    if not custom_skills_dir.is_dir():
        errors.append(f"{rel_dir}: ディレクトリではなくファイルが存在します")
        return overlays, set(valid_target_skills), errors, warnings

    for entry in sorted(custom_skills_dir.iterdir(), key=lambda p: p.name):
        rel_entry = _logical_rel(entry, repo)

        if entry.name == ".gitkeep" and not entry.is_symlink() and entry.is_file():
            continue

        resolved = entry.resolve()
        try:
            resolved.relative_to(repo_resolved)
        except ValueError:
            errors.append(f"{rel_entry}: リポジトリ外を参照するシンボリックリンクは許可されていません")
            if entry.suffix == ".md":
                errored_skills.add(entry.stem)
            continue
        if entry.is_symlink() and not resolved.exists():
            errors.append(f"{rel_entry}: リンク先が存在しない破損シンボリックリンクです")
            if entry.suffix == ".md":
                errored_skills.add(entry.stem)
            continue

        if entry.is_dir():
            warnings.append(
                f"{rel_entry}: custom/skills/ 直下のサブディレクトリはオーバーレイ対象外です（<skill-name>.md 形式で直下へ配置してください）"
            )
            continue

        if entry.suffix != ".md":
            warnings.append(f"{rel_entry}: .md 以外のファイルはオーバーレイ対象外です")
            continue

        skill_name = entry.stem

        # Input guards apply to all custom/skills/*.md BEFORE target skill validation
        enc_errs = check_utf8_lf(entry)
        if enc_errs:
            for ee in enc_errs:
                errors.append(f"{rel_entry}: {ee}")
            errored_skills.add(skill_name)
            continue

        text = read_text_utf8(entry)
        forbidden_lines = find_forbidden_marker_lines(text)
        if forbidden_lines:
            line_refs = ", ".join(f"L{n}" for n in forbidden_lines)
            errors.append(
                f"{rel_entry}: オーバーレイ本文に禁止マーカー行（<!-- AICO:）が含まれています ({line_refs})"
            )
            errored_skills.add(skill_name)
            continue

        # Target skill checks (WARN + skip)
        if skill_name in disabled_optional_skills:
            warnings.append(
                f"{rel_entry}: optional_skills で無効化されているスキル '{skill_name}' 向けのオーバーレイのためスキップしました"
            )
            continue

        if skill_name not in valid_target_skills:
            if not skill_name.startswith("aico-"):
                warnings.append(
                    f"{rel_entry}: 非 aico-* スキル '{skill_name}' 向けのオーバーレイは対象外のためスキップしました"
                )
            else:
                warnings.append(
                    f"{rel_entry}: 存在しないまたは廃止済みのスキル '{skill_name}' 向けのオーバーレイのためスキップしました"
                )
            continue

        # Empty or whitespace-only overlay -> treat as removal + WARN
        trimmed = trim_override_body(text)
        if not trimmed:
            warnings.append(
                f"{rel_entry}: オーバーレイ本文が空または空白のみのため除去扱いとしました"
            )
            continue

        # H1 heading outside code fences -> WARN (still injected)
        h1_lines = _find_h1_lines_outside_fences(text)
        if h1_lines:
            line_refs = ", ".join(f"L{n}" for n in h1_lines)
            warnings.append(
                f"{rel_entry}: オーバーレイ本文にコードフェンス外の H1 見出し（# ）が含まれています ({line_refs})。H2（## ）以下を使用してください"
            )

        overlays[skill_name] = text

    return overlays, errored_skills, errors, warnings


def _plan_skills_and_overlays(
    repo: Path,
    mgmt: Path,
    opt_map: dict[str, bool],
    plan: SyncPlan,
) -> dict[str, str]:
    """Plan optional skill deploy/removal and overlay injection/removal in a single pass.

    Returns effective skills file map for downstream tool mirroring.
    """
    src_skills = repo / ".agents" / "skills"
    opt_tpl_dir = mgmt / "templates" / "optional-skills"
    optional_set = set(OPTIONAL_SKILLS)

    effective_skills: dict[str, str] = {}
    if src_skills.is_dir():
        for p in sorted(src_skills.rglob("*")):
            if "__pycache__" in p.parts:
                continue
            if p.is_file():
                rel = p.relative_to(src_skills).as_posix()
                try:
                    effective_skills[rel] = read_text_utf8(p).removeprefix("\ufeff")
                except AicoError:
                    # Handled per-skill or in doctor.py UTF-8 validation
                    pass

    core_aico_skills = (
        sorted(
            p.name
            for p in src_skills.iterdir()
            if p.is_dir() and p.name.startswith("aico-") and p.name not in optional_set
        )
        if src_skills.is_dir()
        else []
    )
    enabled_optional = {s for s in OPTIONAL_SKILLS if opt_map[s]}
    disabled_optional = {s for s in OPTIONAL_SKILLS if not opt_map[s]}
    valid_target_skills = set(core_aico_skills) | enabled_optional

    overlays, errored_skills, ov_errors, ov_warnings = _load_skill_overlays(
        repo, mgmt, valid_target_skills, disabled_optional
    )
    plan.errors.extend(ov_errors)
    plan.warnings.extend(ov_warnings)

    # 1. Optional skills (1-pass: base from templates/optional-skills + overlay -> compare once)
    for skill_name in OPTIONAL_SKILLS:
        skill_dir = src_skills / skill_name
        prefix = f"{skill_name}/"
        if opt_map[skill_name]:
            rel_md = f"{skill_name}/SKILL.md"
            dst_md = skill_dir / "SKILL.md"

            marker_corrupted = False
            if dst_md.is_file():
                try:
                    existing_text = read_text_utf8(dst_md).removeprefix("\ufeff")
                except AicoError as exc:
                    plan.errors.append(str(exc))
                    marker_corrupted = True
                else:
                    _, m_errs = validate_markers(existing_text)
                    if m_errs:
                        plan.skill_marker_errors.append((to_posix_rel(dst_md, repo), m_errs))
                        marker_corrupted = True

            tpl_file = opt_tpl_dir / f"{skill_name}.md"
            if not tpl_file.is_file():
                plan.errors.append(f"オプショナルスキルの原本が見つかりません: {tpl_file}")
                continue

            if marker_corrupted or skill_name in errored_skills:
                continue

            base_content = read_text_utf8(tpl_file).removeprefix("\ufeff")
            if skill_name in overlays:
                expected_content = upsert_override_block(base_content, overlays[skill_name])
            else:
                expected_content = base_content

            if not _file_matches_text(dst_md, expected_content):
                plan.writes.append((dst_md, expected_content))
            if skill_dir.is_dir():
                for extra in sorted(skill_dir.rglob("*")):
                    if extra.is_file() and extra != dst_md:
                        plan.deletes.append(extra)
            for rel in [k for k in list(effective_skills.keys()) if k.startswith(prefix) and k != rel_md]:
                del effective_skills[rel]
            effective_skills[rel_md] = expected_content
        else:
            for rel in [k for k in list(effective_skills.keys()) if k.startswith(prefix)]:
                del effective_skills[rel]
            if skill_dir.is_dir():
                existing_files = [p for p in sorted(skill_dir.rglob("*")) if p.is_file()]
                if existing_files:
                    plan.deletes.extend(existing_files)
                    plan.cleanup_dirs.append(skill_dir)
                else:
                    plan.delete_dirs.append(skill_dir)

    # 2. Core aico-* skills (strip/apply overlay in 1 pass -> compare once)
    for skill_name in core_aico_skills:
        dst_md = src_skills / skill_name / "SKILL.md"
        rel_md = f"{skill_name}/SKILL.md"
        if not dst_md.is_file() or skill_name in errored_skills:
            continue
        try:
            existing_text = read_text_utf8(dst_md).removeprefix("\ufeff")
        except AicoError as exc:
            plan.errors.append(str(exc))
            continue

        _, m_errs = validate_markers(existing_text)
        if m_errs:
            plan.skill_marker_errors.append((to_posix_rel(dst_md, repo), m_errs))
            continue

        if skill_name in overlays:
            expected_content = upsert_override_block(existing_text, overlays[skill_name])
        else:
            expected_content = remove_override_block(existing_text)

        if not _file_matches_text(dst_md, expected_content):
            plan.writes.append((dst_md, expected_content))
        effective_skills[rel_md] = expected_content

    return effective_skills


def _plan_skills_mirror_from_map(
    effective_skills: dict[str, str],
    dst_dir: Path,
    plan: SyncPlan,
) -> None:
    for rel, content in sorted(effective_skills.items()):
        dst_file = dst_dir / rel
        if not _file_matches_text(dst_file, content):
            plan.writes.append((dst_file, content))

    if dst_dir.is_dir():
        for p in sorted(dst_dir.rglob("*")):
            if p.is_file():
                rel = p.relative_to(dst_dir).as_posix()
                if rel not in effective_skills:
                    plan.deletes.append(p)


def _plan_remove_tree(dst_dir: Path, plan: SyncPlan) -> None:
    if dst_dir.is_dir():
        for p in sorted(dst_dir.rglob("*")):
            if p.is_file():
                plan.deletes.append(p)


def plan_sync(ctx: AicoContext, *, only: str = "all", collect_errors: bool = False) -> SyncPlan:
    """Compute exact file writes and deletes required to sync all tools."""
    plan = SyncPlan()
    repo = ctx.repo_root
    mgmt = ctx.management_root
    enabled = set(ctx.manifest.get("tools", []))
    worker_models = ctx.manifest.get("worker_models", {})

    # 1. Optional skills deployment/removal, overlay injection/removal, & skills mirroring
    if only in ("all", "skills"):
        try:
            opt_map = resolve_optional_skills(ctx.manifest, strict=True)
        except AicoError as exc:
            if not collect_errors:
                raise
            plan.errors.append(str(exc))
            opt_map = resolve_optional_skills(ctx.manifest, strict=False)

        effective_skills = _plan_skills_and_overlays(repo, mgmt, opt_map, plan)
        for tool, dst in (
            ("claude", repo / ".claude" / "skills"),
            ("copilot", repo / ".github" / "skills"),
        ):
            if tool in enabled:
                _plan_skills_mirror_from_map(effective_skills, dst, plan)
                for skill_name in OPTIONAL_SKILLS:
                    if not opt_map[skill_name]:
                        dst_skill_dir = dst / skill_name
                        if dst_skill_dir.is_dir():
                            if any(p.is_file() for p in dst_skill_dir.rglob("*")):
                                plan.cleanup_dirs.append(dst_skill_dir)
                            else:
                                plan.delete_dirs.append(dst_skill_dir)
            else:
                _plan_remove_tree(dst, plan)
                if dst.is_dir():
                    plan.cleanup_dirs.append(dst)

    # 2. Workers generation & cleanup
    if only in ("all", "workers"):
        tpl_dir = mgmt / "templates" / "workers"
        worker_templates: dict[str, tuple[str, str, str]] = {}
        for level in WORKER_LEVELS:
            tpl_path = tpl_dir / f"worker-{level}.md"
            if not tpl_path.is_file():
                msg = f"ワーカーテンプレートが見つかりません: {tpl_path}"
                if not collect_errors:
                    raise AicoError(msg)
                plan.errors.append(msg)
                continue
            try:
                raw = read_text_utf8(tpl_path)
            except AicoError as exc:
                if not collect_errors:
                    raise
                plan.errors.append(str(exc))
                continue
            fm, body = parse_frontmatter(raw)
            if fm is None:
                msg = f"ワーカーテンプレートに frontmatter がありません: {tpl_path}"
                if not collect_errors:
                    raise AicoError(msg)
                plan.errors.append(msg)
                continue
            name = str(fm.get("name") or f"worker-{level}")
            desc = str(fm.get("description") or "")
            worker_templates[level] = (name, desc, body)

        for tool in ALLOWED_TOOLS:
            for level in WORKER_LEVELS:
                target = _worker_target_path(repo, tool, level)
                if tool in enabled:
                    if level not in worker_templates:
                        continue
                    name, desc, body = worker_templates[level]
                    cfg = (worker_models.get(tool) or {}).get(level) or {}
                    model = str(cfg.get("model", ""))
                    effort = str(cfg.get("effort", ""))
                    try:
                        if tool == "codex":
                            rendered = _render_codex_worker_toml(name, desc, body, model, effort)
                        elif tool == "antigravity":
                            rendered = _render_markdown_worker(
                                name,
                                desc,
                                body,
                                model,
                                effort,
                                effort_key=None,
                                extra_fields={
                                    "subagent": True,
                                    "mainAgent": False,
                                    "tools": list(ANTIGRAVITY_WORKER_TOOLS),
                                },
                            )
                        elif tool == "copilot":
                            rendered = _render_markdown_worker(name, desc, body, model, effort, effort_key="reasoning-effort")
                        else:
                            rendered = _render_markdown_worker(name, desc, body, model, effort, effort_key="effort")
                    except AicoError as exc:
                        if not collect_errors:
                            raise
                        plan.errors.append(str(exc))
                        continue
                    if not _file_matches_text(target, rendered):
                        plan.writes.append((target, rendered))
                else:
                    if target.is_file():
                        plan.deletes.append(target)

    # 3. Context file (CLAUDE.md)
    if only in ("all", "context"):
        claude_md = repo / "CLAUDE.md"
        if "claude" in enabled:
            if claude_md.is_file() and not _is_aico_managed_claude_md(claude_md):
                msg = (
                    "CLAUDE.md に '@AGENTS.md' 以外の独自記述が含まれています。"
                    "独自内容を AGENTS.md のマーカー外へ退避してから再実行してください"
                )
                if not collect_errors:
                    raise AicoError(msg)
                plan.errors.append(msg)
            elif not _file_matches_text(claude_md, CLAUDE_MD_EXPECTED):
                plan.writes.append((claude_md, CLAUDE_MD_EXPECTED))
        else:
            if claude_md.is_file():
                if _is_aico_managed_claude_md(claude_md):
                    plan.deletes.append(claude_md)
                else:
                    plan.warnings.append(
                        "CLAUDE.md に独自記述が含まれているため削除せず保護しました"
                    )

    if not collect_errors and (plan.errors or plan.skill_marker_errors):
        all_errs = list(plan.errors)
        for rel_path, m_errs in plan.skill_marker_errors:
            all_errs.append(f"{rel_path}: " + "; ".join(m_errs))
        raise AicoError("\n".join(all_errs))

    return plan


def _cleanup_empty_dirs(paths: list[Path], stop_roots: set[Path]) -> None:
    dirs: set[Path] = {p.parent for p in paths}
    for d in sorted(dirs, key=lambda x: len(x.parts), reverse=True):
        cur = d
        while cur not in stop_roots and cur.exists() and cur.is_dir():
            try:
                next(cur.iterdir())
                break
            except StopIteration:
                try:
                    cur.rmdir()
                except OSError:
                    break
                cur = cur.parent


def _cleanup_empty_subtrees(roots: list[Path], stop_roots: set[Path]) -> None:
    for root_dir in roots:
        if not root_dir.exists() or not root_dir.is_dir():
            continue
        subdirs = sorted(
            (p for p in root_dir.rglob("*") if p.is_dir()),
            key=lambda x: len(x.parts),
            reverse=True,
        )
        for d in subdirs:
            try:
                d.rmdir()
            except OSError:
                pass
        cur = root_dir
        while cur not in stop_roots and cur.exists() and cur.is_dir():
            try:
                cur.rmdir()
            except OSError:
                break
            cur = cur.parent


def apply_sync(
    ctx: AicoContext,
    *,
    only: str = "all",
    dry_run: bool = False,
    plan: SyncPlan | None = None,
) -> tuple[list[str], list[str], list[str]]:
    """Apply agent synchronization. Returns (changed_files, deleted_files, warnings)."""
    if plan is None:
        plan = plan_sync(ctx, only=only)
    changed: list[str] = []
    deleted: list[str] = []

    for path, content in plan.writes:
        if write_text_atomic(path, content, dry_run=dry_run):
            changed.append(to_posix_rel(path, ctx.repo_root))

    deleted_paths: list[Path] = []
    for path in plan.deletes:
        if path.exists():
            if not dry_run:
                path.unlink()
            deleted_paths.append(path)
            deleted.append(to_posix_rel(path, ctx.repo_root))

    for d in plan.delete_dirs:
        if d.is_dir():
            if not dry_run:
                shutil.rmtree(d)
            deleted.append(to_posix_rel(d, ctx.repo_root))

    if not dry_run and deleted_paths:
        _cleanup_empty_dirs(
            deleted_paths,
            stop_roots={ctx.repo_root.resolve()},
        )

    if not dry_run and plan.cleanup_dirs:
        _cleanup_empty_subtrees(
            plan.cleanup_dirs,
            stop_roots={ctx.repo_root.resolve()},
        )

    return changed, deleted, plan.warnings


def _plan_to_drifts(ctx: AicoContext, plan: SyncPlan) -> list[str]:
    drifts: list[str] = []
    for path, _ in plan.writes:
        drifts.append(f"要作成／更新: {to_posix_rel(path, ctx.repo_root)}")
    for path in plan.deletes:
        drifts.append(f"要削除: {to_posix_rel(path, ctx.repo_root)}")
    for d in plan.delete_dirs:
        drifts.append(f"要削除: {to_posix_rel(d, ctx.repo_root)}")
    return drifts


def check_sync_drift(ctx: AicoContext, *, only: str = "all") -> tuple[list[str], list[str]]:
    """Check synchronization drift without modifying files (fail-closed). Returns (drift_items, warnings)."""
    plan = plan_sync(ctx, only=only, collect_errors=False)
    return _plan_to_drifts(ctx, plan), plan.warnings


def diagnose_sync(ctx: AicoContext, *, only: str = "all") -> tuple[list[str], list[str], list[str]]:
    """Diagnose synchronization drift and overlay errors without aborting on individual failures.

    Returns (drift_items, errors, warnings).
    SKILL.md AICO:OVERRIDE marker errors are excluded from errors so doctor.py Category 5 reports them once.
    """
    plan = plan_sync(ctx, only=only, collect_errors=True)
    return _plan_to_drifts(ctx, plan), plan.errors, plan.warnings
