#!/usr/bin/env python3
"""Adiciona ou atualiza ingredientes em `nutrition/alimentos.json`.

Pensado para o agente de receitas (GitHub Actions) e para uso local. O agente
pesquisa o valor (TACO primeiro, USDA como fallback) e envia um JSON; este
script valida faixas, coerência energética, fonte e sinônimos antes de gravar.

Formatos aceitos:
  {"alimentos": [ {entrada}, ... ]}
  [ {entrada}, ... ]
  {entrada}

Exemplo:
  python3 scripts/nutrition_add.py --file /tmp/nutricao.json
  python3 scripts/nutrition_add.py --json '{"nome":"..."}' --dry-run
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import nutrition_store as ns  # noqa: E402


def _entries(payload) -> list[dict]:
    if isinstance(payload, dict) and 'alimentos' in payload:
        value = payload['alimentos']
        if isinstance(value, dict):
            return list(value.values())
        return list(value)
    if isinstance(payload, list):
        return list(payload)
    if isinstance(payload, dict):
        return [payload]
    raise ValueError('JSON deve ser um objeto, uma lista ou {"alimentos": [...]}')


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Adicionar ingredientes à base de nutrição')
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--file', help='arquivo JSON com a(s) entrada(s)')
    source.add_argument('--json', help='JSON inline com a(s) entrada(s)')
    parser.add_argument('--data', default=ns.DEFAULT_PATH)
    parser.add_argument('--replace', action='store_true', help='substituir entrada existente')
    parser.add_argument('--dry-run', action='store_true', help='validar sem gravar')
    args = parser.parse_args(argv)

    raw = args.json if args.json is not None else open(args.file, encoding='utf-8').read()
    try:
        entries = _entries(json.loads(raw))
    except Exception as e:
        print(f'❌ JSON inválido: {e}', file=sys.stderr)
        return 1

    data = ns.load(args.data)
    errors = ns.merge_entries(data, entries, replace=args.replace)
    if not errors:
        errors = ns.validate_data(data)
    if errors:
        print(f'❌ {len(errors)} erro(s):', file=sys.stderr)
        for e in errors:
            print(f'   - {e}', file=sys.stderr)
        return 1

    if not args.dry_run:
        data['atualizado_em'] = _dt.date.today().isoformat()
        ns.save(data, args.data)

    print(f"✅ {len(entries)} entrada(s) {'validadas' if args.dry_run else 'gravadas'} em {args.data}")
    for entry in entries:
        print(f"   - {entry.get('nome')} ({entry.get('fonte', {}).get('tabela')}, {entry.get('confianca')})")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
