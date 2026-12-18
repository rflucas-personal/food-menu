#!/usr/bin/env python3
"""Valida a base de nutrição e a cobertura dos ingredientes das receitas.

Uso:
  python3 scripts/validate_nutrition.py
  python3 scripts/validate_nutrition.py --data nutrition/alimentos.json --recipes recipes
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import build_nutrition_js  # noqa: E402
import nutrition_store as ns  # noqa: E402


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Validar nutrition/alimentos.json')
    parser.add_argument('--data', default=ns.DEFAULT_PATH)
    parser.add_argument('--recipes', default=os.path.join(os.path.dirname(ns.DEFAULT_PATH), '..', 'recipes'))
    parser.add_argument('--json', action='store_true', help='saída JSON (para automação)')
    args = parser.parse_args(argv)

    data = ns.load(args.data)
    errors = ns.validate_data(data)
    js_sync = True
    if os.path.abspath(args.data) == os.path.abspath(ns.DEFAULT_PATH):
        js_sync = build_nutrition_js.check(data)
        if not js_sync:
            errors = errors + [
                'static/nutrition-data.js desatualizado; rode python3 scripts/build_nutrition_js.py'
            ]
    cov = ns.coverage(data, args.recipes)

    fontes = Counter((e.get('fonte') or {}).get('tabela', '?') for e in data.get('alimentos', {}).values())
    confianca = Counter(e.get('confianca', '?') for e in data.get('alimentos', {}).values())
    result = {
        'ok': not errors and not cov['missing'],
        'js_sync': js_sync,
        'alimentos': len(data.get('alimentos', {})),
        'ignorados': len(data.get('ignorados', {})),
        'fontes': dict(fontes),
        'confianca': dict(confianca),
        'recipes': cov['recipes'],
        'nomes': cov['names'],
        'cobertos': cov['covered'],
        'faltando': cov['missing'],
        'ignorados_usados': cov['ignored'],
        'erros': errors,
    }

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result['ok'] else 1

    print('🔍 Validando base de nutrição...\n')
    print(f"   Alimentos: {result['alimentos']}")
    print(f"   Fontes: {', '.join(f'{k} ({v})' for k, v in sorted(fontes.items()))}")
    print(f"   Confiança: {', '.join(f'{k} ({v})' for k, v in sorted(confianca.items()))}")
    print(f"   Ignorados: {result['ignorados']}")
    print(f"   Receitas: {cov['recipes']} | ingredientes distintos: {cov['names']}")
    print(f"   Cobertura: {cov['covered']}/{cov['names']}")

    if cov['ignored']:
        print('\nℹ️  Usados como ignorados:')
        for nome, motivo in sorted(cov['ignored'].items()):
            print(f"   - {nome}: {motivo}")

    if errors:
        print(f"\n❌ {len(errors)} erro(s) na base:")
        for e in errors:
            print(f"   - {e}")
    if cov['missing']:
        print(f"\n❌ {len(cov['missing'])} ingrediente(s) sem entrada:")
        for nome in cov['missing']:
            print(f"   - {nome}")

    if result['ok']:
        print('\n✅ Base válida e 100% dos ingredientes das receitas cobertos.')
        return 0
    return 1


if __name__ == '__main__':
    raise SystemExit(main())
