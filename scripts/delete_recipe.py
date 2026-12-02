#!/usr/bin/env python3
"""Resolve com segurança uma receita para exclusão via GitHub Actions."""

import argparse
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(__file__))
from portion_calculator import slugify

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RECIPES_DIR = os.path.join(ROOT, 'recipes')


def _field(text: str, names: list[str]) -> str:
    for name in names:
        pattern = r'(?im)^\s*(?:[-*]\s*)?\**\s*' + re.escape(name) + r'\s*\**\s*:\s*(.+?)\s*$'
        match = re.search(pattern, text or '')
        if match:
            return match.group(1).strip().strip('`').strip('*').strip()
    return ''


def resolve_target(raw_target: str, recipes_dir: os.PathLike | str) -> Path:
    """Retorna recipes/<slug>.json, bloqueia path traversal e exige arquivo existente."""
    recipes_path = Path(recipes_dir).resolve()
    target = (raw_target or '').strip().strip('`').replace('\\', '/')

    if target.lower().startswith('recipes/'):
        target = target[len('recipes/'):]

    if not target or target in {'.', '..'} or '/' in target or '\\' in target:
        raise ValueError(f"Alvo de exclusão inseguro ou vazio: {raw_target!r}")

    stem = target[:-5] if target.lower().endswith('.json') else target
    slug = slugify(stem)
    if not slug or slug in {'.', '..'}:
        raise ValueError(f"Slug inválido para exclusão: {raw_target!r}")

    path = (recipes_path / f"{slug}.json").resolve()
    if path.parent != recipes_path or path.suffix.lower() != '.json':
        raise ValueError(f"Alvo fora de recipes/: {raw_target!r}")
    if not path.is_file():
        raise FileNotFoundError(f"Receita não encontrada para exclusão: {path}")
    return path


def extract_target(args: argparse.Namespace) -> str:
    issue_title = args.issue_title or os.getenv('ISSUE_TITLE', '')
    issue_body = args.issue_body or os.getenv('ISSUE_BODY', '')
    explicit = args.target_file or args.target_slug or os.getenv('RECIPE_FILE', '') or os.getenv('RECIPE_SLUG', '')
    if explicit:
        return explicit

    body_target = _field(issue_body, ['Arquivo alvo', 'Slug alvo', 'Receita alvo', 'Target file', 'Target slug'])
    if body_target:
        return body_target

    title_target = re.sub(r'(?i)^\[Excluir receita\]\s*:\s*', '', issue_title).strip()
    if title_target:
        return title_target

    raise ValueError("Informe Arquivo alvo ou Slug alvo para exclusão.")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Excluir receita com segurança em recipes/")
    parser.add_argument('--target-file')
    parser.add_argument('--target-slug')
    parser.add_argument('--recipes-dir', default=RECIPES_DIR)
    parser.add_argument('--issue-title', default='')
    parser.add_argument('--issue-body', default='')
    parser.add_argument('--resolve-only', action='store_true')
    args = parser.parse_args(argv)

    target = resolve_target(extract_target(args), args.recipes_dir)
    relative = target.relative_to(Path(ROOT).resolve()).as_posix()
    if args.resolve_only:
        print(relative)
        return

    target.unlink()
    print(f"Removed {relative}")


if __name__ == '__main__':
    main()
