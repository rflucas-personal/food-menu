#!/usr/bin/env python3
"""Completa a base de nutrição para ingredientes novos usando OpenCode.

Fluxo (chamado pelo `nova-receita.yml` depois de salvar a receita):
1. Lê `nutrition/alimentos.json` e as receitas; encontra nomes sem entrada.
2. Baixa a TACO 4ª ed. estruturada e monta candidatos por ingrediente.
3. Chama `opencode run` pedindo SOMENTE JSON; para TACO basta o `id`, e o
   script copia os valores da tabela (sem número inventado).
4. Valida, mescla, grava `nutrition/alimentos.json` e recheca a cobertura.

Sem ingrediente novo, não chama o modelo e sai em 0.
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import os
import shlex
import subprocess
import sys
import tempfile
import urllib.request
from difflib import SequenceMatcher

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import nutrition_store as ns  # noqa: E402
from structure_recipe_with_opencode import _extract_json, _json_from_opencode_events  # noqa: E402

TACO_URL = 'https://raw.githubusercontent.com/IgorFZ/taco-br/main/data/taco4.json'
TACO_CACHE = os.path.join(tempfile.gettempdir(), 'food-menu-taco4.json')
DEFAULT_OPENCODE_BIN = os.getenv('OPENCODE_BIN', 'npx opencode-ai@latest')


def load_taco(path: str | None = None) -> dict[int, dict]:
    path = path or TACO_CACHE
    if not os.path.exists(path):
        try:
            print(f'⬇️  Baixando TACO para {path}...', file=sys.stderr)
            urllib.request.urlretrieve(TACO_URL, path)
        except Exception as e:  # rede indisponível: o agente ainda pode usar USDA
            print(f'⚠️  Não foi possível baixar a TACO: {e}', file=sys.stderr)
            return {}
    try:
        with open(path, encoding='utf-8') as f:
            return {a['id']: a for a in json.load(f)['alimentos']}
    except Exception as e:
        print(f'⚠️  TACO inválida em {path}: {e}', file=sys.stderr)
        return {}


_STOP = {'de', 'da', 'do', 'das', 'dos', 'com', 'e', 'em', 'ao', 'a', 'o'}


def candidates(nome: str, taco: dict[int, dict], limit: int = 6) -> list[dict]:
    """Candidatos da TACO com peso maior para tokens raros (ex.: 'ricota')."""
    import math

    target = ns.norm_key(nome)
    target_toks = [t for t in target.split() if t not in _STOP]
    dfs: dict[str, int] = {}
    for a in taco.values():
        for t in set(ns.norm_key(a.get('descricao', '')).split()):
            dfs[t] = dfs.get(t, 0) + 1

    def weight(t):
        return 1.0 / (1.0 + math.log1p(dfs.get(t, 0)))

    total_w = sum(weight(t) for t in target_toks) or 1.0
    scored = []
    for a in taco.values():
        n = ns.norm_key(a.get('descricao', ''))
        desc_toks = set(n.split())
        ratio = SequenceMatcher(None, target, n).ratio()
        matched = sum(weight(t) for t in target_toks if t in desc_toks)
        token_score = matched / total_w
        scored.append((0.35 * ratio + 0.65 * token_score, a))
    scored.sort(key=lambda x: -x[0])
    return [a for score, a in scored[:limit] if score >= 0.40]


def _fmt(v):
    return '—' if v is None else (f'{v:g}' if isinstance(v, (int, float)) else str(v))


def build_prompt(missing: list[str], names_map: dict[str, int], taco: dict[int, dict]) -> str:
    lines = [
        'Você é o curador da base de nutrição do sistema Food Menu.',
        'Complete os ingredientes abaixo, que ainda não têm entrada em nutrition/alimentos.json.',
        '',
        'Regras:',
        '- Fonte primária: TACO 4ª ed. (NEPA/Unicamp, 2011). Para TACO, informe apenas o id; o sistema copia os valores da tabela.',
        '- Se a TACO não tiver uma entrada adequada, use USDA FoodData Central (SR Legacy/Foundation), de preferência alimento genérico.',
        '- Para USDA, informe por_100g com os seis nutrientes e fonte.id (fdcId) + fonte.descricao.',
        '- Não invente valores. Se não houver fonte confiável, coloque o nome em "ignorados" com um motivo curto.',
        '- Valores por 100 g de parte comestível. Nomes canônicos exatamente como listados; acrescente sinônimos úteis.',
        '- Itens "a gosto" também entram na base, para receitas futuras que os quantifiquem.',
        '',
        'Ingredientes sem entrada:',
    ]
    for nome in missing:
        lines.append(f'- "{nome}" (usado em {names_map.get(nome, 1)} receita(s))')
        cands = candidates(nome, taco)
        if cands:
            lines.append('  Candidatos TACO (id | descrição | kcal | P | C | G | fibra | sódio):')
            for a in cands:
                c = a.get('composicao_centesimal') or {}
                m = a.get('minerais') or {}
                lines.append(
                    f"  - {a['id']} | {a['descricao']} | {_fmt(c.get('energia_kcal'))} kcal | "
                    f"P {_fmt(c.get('proteina_g'))} | C {_fmt(c.get('carboidrato_g'))} | "
                    f"G {_fmt(c.get('lipideos_g'))} | F {_fmt(c.get('fibra_alimentar_g'))} | "
                    f"Na {_fmt(m.get('sodio_mg'))} | {a.get('grupo', '')}"
                )
        else:
            lines.append('  (sem candidatos TACO; use USDA ou ignore)')
    lines += [
        '',
        'Responda SOMENTE um objeto JSON, sem markdown, com este formato:',
        '{',
        '  "alimentos": [',
        '    {"nome": "...", "sinonimos": ["..."], "fonte": {"tabela": "TACO", "id": 409}, "confianca": "alta", "nota": "opcional"},',
        '    {"nome": "...", "sinonimos": ["..."], "por_100g": {"kcal": 0, "proteina_g": 0, "carboidrato_g": 0, "gordura_g": 0, "fibra_g": 0, "sodio_mg": 0}, "fonte": {"tabela": "USDA FDC", "id": 123, "descricao": "..."}, "confianca": "alta"}',
        '  ],',
        '  "ignorados": {"nome": "motivo"}',
        '}',
        'Não inclua receitas, porções ou alegações de saúde.',
    ]
    return '\n'.join(lines)


def _cmd(out_json: str, model: str, bin_spec: str, prompt_file: str) -> list[str]:
    parts = shlex.split(bin_spec)
    if parts and parts[0] in ('npx', 'npx.cmd') and '-y' not in parts and '--yes' not in parts:
        parts.insert(1, '-y')
    cmd = parts + ['run', '--format', 'json', '--pure', '--auto', '--dir', os.getcwd()]
    if model:
        cmd += ['--model', model]
    cmd += [
        f"Leia as instruções no arquivo anexado e responda SOMENTE o JSON. "
        f"Grave o JSON em {out_json} e também responda com ele.",
        '--file', prompt_file,
    ]
    return cmd


def _unwrap(payload) -> dict:
    """Aceita o JSON final ou um evento `--format json` que o contenha como texto."""
    if isinstance(payload, dict) and ('alimentos' in payload or 'ignorados' in payload):
        return payload
    if isinstance(payload, str):
        got = _extract_json(payload)
        if got is not None and got is not payload:
            return _unwrap(got)
    if isinstance(payload, dict):
        for value in payload.values():
            got = _unwrap(value)
            if got:
                return got
    if isinstance(payload, list):
        for value in payload:
            got = _unwrap(value)
            if got:
                return got
    return {}


def fill_with_opencode(prompt: str, model: str, bin_spec: str) -> dict:
    with tempfile.TemporaryDirectory(prefix='opencode-nutricao-') as tmp:
        prompt_file = os.path.join(tmp, 'nutricao-entrada.txt')
        out_json = os.path.join(tmp, 'nutricao-estruturada.json')
        with open(prompt_file, 'w', encoding='utf-8') as f:
            f.write(prompt)
        cmd = _cmd(out_json, model, bin_spec, prompt_file)
        print('🤖 OpenCode (nutrição):', ' '.join(shlex.quote(c) for c in cmd[:6]), '…', file=sys.stderr, flush=True)
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if proc.stderr:
            print(proc.stderr[-4000:], file=sys.stderr)
        if os.path.exists(out_json):
            try:
                with open(out_json, encoding='utf-8') as f:
                    got = _unwrap(json.load(f))
                if got:
                    return got
            except Exception:
                pass
        got = _json_from_opencode_events(proc.stdout) or _extract_json(proc.stderr or '')
        if got:
            return _unwrap(got)
        raise RuntimeError(
            'OpenCode não produziu JSON de nutrição. '
            f'rc={proc.returncode}. stdout={proc.stdout[-1200:]!r} stderr={proc.stderr[-1200:]!r}'
        )


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Completar nutrição com OpenCode')
    parser.add_argument('--data', default=ns.DEFAULT_PATH)
    parser.add_argument('--recipes', default=os.path.join(os.path.dirname(ns.DEFAULT_PATH), '..', 'recipes'))
    parser.add_argument('--model', default=os.getenv('OPENCODE_MODEL', ''))
    parser.add_argument('--opencode-bin', default=DEFAULT_OPENCODE_BIN)
    parser.add_argument('--taco', default=None, help='JSON da TACO local (default: baixar/cache)')
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args(argv)

    data = ns.load(args.data)
    cov = ns.coverage(data, args.recipes)
    missing = cov['missing']
    if not missing:
        print('✅ Nenhum ingrediente novo; base de nutrição já cobre as receitas.')
        return 0
    print(f"🥗 {len(missing)} ingrediente(s) sem entrada: {', '.join(missing)}")

    taco = load_taco(args.taco)
    prompt = build_prompt(missing, cov['names_map'], taco)
    payload = fill_with_opencode(prompt, args.model, args.opencode_bin)
    if not isinstance(payload, dict):
        print('❌ Resposta de nutrição não é um objeto JSON.', file=sys.stderr)
        return 1

    entries = payload.get('alimentos') or []
    ignorados = payload.get('ignorados') or {}
    if not isinstance(entries, list):
        print('❌ "alimentos" deve ser uma lista.', file=sys.stderr)
        return 1
    if not isinstance(ignorados, dict):
        print('❌ "ignorados" deve ser um objeto.', file=sys.stderr)
        return 1

    prepared = []
    errors = []
    for entry in entries:
        try:
            prepared.append(ns.enrich_entry(entry, taco))
        except Exception as e:
            errors.append(f"{entry.get('nome', '?')}: {e}")
    for nome, motivo in ignorados.items():
        if not isinstance(motivo, str) or not motivo.strip():
            errors.append(f"[ignorado:{nome}] motivo vazio")
        else:
            data.setdefault('ignorados', {})[ns.norm_key(nome)] = motivo.strip()
    if errors:
        print('❌ Entradas inválidas do agente:', file=sys.stderr)
        for e in errors:
            print(f'   - {e}', file=sys.stderr)
        return 1

    merge_errors = ns.merge_entries(data, prepared, replace=False)
    if not merge_errors:
        merge_errors = ns.validate_data(data)
    if merge_errors:
        print('❌ Base inválida após mesclar:', file=sys.stderr)
        for e in merge_errors:
            print(f'   - {e}', file=sys.stderr)
        return 1

    after = ns.coverage(data, args.recipes)
    if after['missing']:
        print(f"❌ Ainda faltam {len(after['missing'])} ingrediente(s): {', '.join(after['missing'])}", file=sys.stderr)
        return 1

    data['atualizado_em'] = _dt.date.today().isoformat()
    if not args.dry_run:
        ns.save(data, args.data)
    print(f"✅ Nutrição {'validada' if args.dry_run else 'atualizada'}: {len(prepared)} entrada(s), {len(ignorados)} ignorado(s).")
    for entry in prepared:
        print(f"   - {entry['nome']} ({entry['fonte']['tabela']}, {entry.get('confianca')})")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
