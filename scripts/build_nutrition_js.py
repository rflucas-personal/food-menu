#!/usr/bin/env python3
"""Gera `static/nutrition-data.js` a partir de `nutrition/alimentos.json`.

O navegador é estático e não lê arquivos do repo diretamente pelo `menu-core`;
o núcleo puro recebe os dados embutidos neste arquivo UMD (funciona no browser
como `globalThis.FoodMenuNutrition` e no Node via `require`).

Uso:
  python3 scripts/build_nutrition_js.py            # grava
  python3 scripts/build_nutrition_js.py --check    # falha se estiver desatualizado
"""

from __future__ import annotations

import argparse
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = os.path.join(ROOT, 'nutrition', 'alimentos.json')
OUT_PATH = os.path.join(ROOT, 'static', 'nutrition-data.js')

# Campos usados em tempo de execução (fonte/nota ficam só no JSON da base).
_ENTRY_KEYS = ('nome', 'sinonimos', 'por_100g', 'parte_comestivel', 'confianca')


def payload(data: dict) -> dict:
    alimentos = {}
    for key in sorted((data.get('alimentos') or {}).keys()):
        entry = data['alimentos'][key]
        alimentos[key] = {k: entry.get(k) for k in _ENTRY_KEYS}
    return {
        'versao': data.get('versao'),
        'atualizado_em': data.get('atualizado_em'),
        'alimentos': alimentos,
        'ignorados': dict(sorted((data.get('ignorados') or {}).items())),
    }


def render(data: dict) -> str:
    body = json.dumps(payload(data), ensure_ascii=False, indent=2)
    return (
        '/* Gerado por scripts/build_nutrition_js.py — NÃO editar manualmente. */\n'
        '(function (root, factory) {\n'
        "    if (typeof module === 'object' && module.exports) module.exports = factory();\n"
        '    else root.FoodMenuNutrition = factory();\n'
        "})(typeof self !== 'undefined' ? self : this, function () {\n"
        "    'use strict';\n"
        '    return ' + body + ';\n'
        '});\n'
    )


def check(data: dict, out_path: str = OUT_PATH) -> bool:
    if not os.path.exists(out_path):
        return False
    with open(out_path, encoding='utf-8') as f:
        return f.read() == render(data)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Gerar static/nutrition-data.js')
    parser.add_argument('--data', default=DATA_PATH)
    parser.add_argument('--out', default=OUT_PATH)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args(argv)

    with open(args.data, encoding='utf-8') as f:
        data = json.load(f)

    expected = render(data)
    if args.check:
        if os.path.exists(args.out) and open(args.out, encoding='utf-8').read() == expected:
            print(f'✅ {os.path.relpath(args.out, ROOT)} está em sincronia com nutrition/alimentos.json.')
            return 0
        print(f'❌ {os.path.relpath(args.out, ROOT)} desatualizado; rode python3 scripts/build_nutrition_js.py.', file=sys.stderr)
        return 1

    with open(args.out, 'w', encoding='utf-8') as f:
        f.write(expected)
    print(f'✅ {len(data.get("alimentos", {}))} alimentos -> {os.path.relpath(args.out, ROOT)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
