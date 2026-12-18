#!/usr/bin/env python3
"""Núcleo puro da base de nutrição por ingrediente.

A base é um JSON versionado em `nutrition/alimentos.json`; cada entrada guarda
valores por 100 g de parte comestível, sinônimos e a fonte. Este módulo não
chama IA nem rede: apenas normaliza nomes, resolve sinônimos, valida a base e
calcula a contribuição de uma quantidade em gramas.

Convenções:
- `norm_key`: minúsculo, sem acento, pontuação vira espaço.
- `parte_comestivel`: fração aproveitável (ex.: banana 0,7). Aplica-se apenas à
  nutrição; não altera `W` nem `porcoes` das receitas.
- Valores ausentes em uma tabela não viram zero silencioso na importação; a
  entrada precisa declarar os seis nutrientes. `a gosto`/quantidade 0 são
  excluídos pelo cálculo, produzindo uma estimativa de limite inferior.
"""

from __future__ import annotations

import json
import os
import re
import unicodedata
from typing import Any

NUTRIENTS = ('kcal', 'proteina_g', 'carboidrato_g', 'gordura_g', 'fibra_g', 'sodio_mg')
CONFIANCAS = {'alta', 'media', 'baixa'}
DEFAULT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'nutrition', 'alimentos.json')

# Limites de sanidade por 100 g. Sal fica no topo do sódio; azeite no topo da gordura.
LIMITS = {
    'kcal': (0, 900),
    'proteina_g': (0, 100),
    'carboidrato_g': (0, 100),
    'gordura_g': (0, 100),
    'fibra_g': (0, 100),
    'sodio_mg': (0, 45000),
}

# Descritores de preparo que não mudam a identidade do alimento. Estado de
# cocção (cru/cozido) NÃO entra aqui: muda a composição e deve ser explícito.
_PREP = [
    r'(?:\s+(?:e|ou))?\s*\bdescascad[ao]s?\b', r'(?:\s+(?:e|ou))?\s*\bpicad[ao]s?\b',
    r'(?:\s+(?:e|ou))?\s*\bralad[ao]s?\b', r'(?:\s+(?:e|ou))?\s*\bfatiad[ao]s?\b',
    r'(?:\s+(?:e|ou))?\s*\bamassad[ao]s?\b', r'(?:\s+(?:e|ou))?\s*\bcortad[ao]s?\b',
    r'\bem cubos\b', r'\bem rodelas\b', r'\bem fatias\b', r'\bem pedaços\b',
    r'\bem tiras\b', r'\bfinamente\b', r'\bbem\b', r'\bopcional\b',
    r'\bmadur[ao]s?\b', r'\bgrande[s]?\b', r'\bmédia[s]?\b', r'\bpequen[ao]s?\b',
]
_SAFE_QUALIFIERS = {'maduro', 'madura', 'grande', 'media', 'pequena', 'pequeno', 'gelado', 'gelada'}


def norm_key(value: Any) -> str:
    """Normaliza um nome para a chave da base (sem acento, minúsculo, espaços)."""
    s = unicodedata.normalize('NFKD', str(value or '')).encode('ascii', 'ignore').decode()
    s = re.sub(r'[^a-z0-9]+', ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


def load(path: str | None = None) -> dict:
    with open(path or DEFAULT_PATH, encoding='utf-8') as f:
        return json.load(f)


def save(data: dict, path: str | None = None) -> None:
    path = path or DEFAULT_PATH
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')


def build_index(data: dict) -> tuple[dict[str, str], list[str]]:
    """Mapeia cada nome/sinônimo normalizado para a chave canônica."""
    index: dict[str, str] = {}
    errors: list[str] = []
    for key, entry in (data.get('alimentos') or {}).items():
        aliases = [entry.get('nome', '')] + list(entry.get('sinonimos') or [])
        for alias in aliases:
            n = norm_key(alias)
            if not n:
                continue
            if n in index and index[n] != key:
                errors.append(f"sinônimo '{alias}' aponta para '{key}' e para '{index[n]}'")
            index[n] = key
    return index, errors


def _clean(name: Any) -> str:
    s = str(name or '')
    s = s.split(':', 1)[0]
    s = re.sub(r'\([^)]*\)', ' ', s)
    s = re.sub(r'\bsuficiente para\b.*$', '', s, flags=re.IGNORECASE)
    s = re.sub(r'\ba gosto\b.*$', '', s, flags=re.IGNORECASE)
    for pat in _PREP:
        s = re.sub(pat, ' ', s, flags=re.IGNORECASE)
    s = re.sub(r'\s+(e|ou)\s*$', '', s, flags=re.IGNORECASE)
    return norm_key(s)


def resolve(name: Any, data: dict, index: dict[str, str] | None = None) -> tuple[str | None, str | None, Any]:
    """Resolve um nome para ('alimento', chave, entrada), ('ignorado', chave, motivo) ou (None, None, None).

    Ordem: nome exato -> nome limpo (parênteses/descritores) -> prefixo seguro.
    O prefixo só é aceito quando o restante é um qualificador inofensivo; isso
    evita casar "leite de coco" com "leite".
    """
    if index is None:
        index, _ = build_index(data)
    ignorados = {norm_key(k): v for k, v in (data.get('ignorados') or {}).items()}

    candidates = []
    raw = norm_key(name)
    if raw:
        candidates.append(raw)
    base = norm_key(str(name or '').split(':', 1)[0])
    if base and base not in candidates:
        candidates.append(base)
    cleaned = _clean(name)
    if cleaned and cleaned not in candidates:
        candidates.append(cleaned)

    for c in candidates:
        if c in index:
            key = index[c]
            return 'alimento', key, data['alimentos'][key]
        if c in ignorados:
            return 'ignorado', c, ignorados[c]

    tokens = cleaned.split()
    for n in range(len(tokens) - 1, 0, -1):
        prefix = ' '.join(tokens[:n])
        rest = tokens[n:]
        if not all(t in _SAFE_QUALIFIERS for t in rest):
            continue
        if prefix in index:
            key = index[prefix]
            return 'alimento', key, data['alimentos'][key]
        if prefix in ignorados:
            return 'ignorado', prefix, ignorados[prefix]
    return None, None, None


def taco_values(taco_entry: dict) -> dict[str, float]:
    """Extrai os seis nutrientes de uma entrada da TACO (por 100 g)."""
    c = taco_entry.get('composicao_centesimal') or {}
    minerais = taco_entry.get('minerais') or {}

    def f(v):
        return 0.0 if v is None else round(float(v), 2)

    return {
        'kcal': f(c.get('energia_kcal')),
        'proteina_g': f(c.get('proteina_g')),
        'carboidrato_g': f(c.get('carboidrato_g')),
        'gordura_g': f(c.get('lipideos_g')),
        'fibra_g': f(c.get('fibra_alimentar_g')),
        'sodio_mg': f(minerais.get('sodio_mg')),
    }


def enrich_entry(entry: dict, taco_by_id: dict[int, dict]) -> dict:
    """Completa uma entrada vinda do agente com os valores da fonte.

    Para TACO, o agente só precisa acertar o `id`; os valores são copiados da
    tabela, evitando número inventado. Para USDA/manual, os valores vêm no JSON
    e são apenas normalizados.
    """
    fonte = entry.get('fonte') or {}
    tabela = str(fonte.get('tabela', '')).strip().upper()
    entry['sinonimos'] = list(entry.get('sinonimos') or [])
    entry.setdefault('parte_comestivel', 1.0)
    if 'TACO' in tabela:
        try:
            tid = int(fonte.get('id'))
        except (TypeError, ValueError):
            raise ValueError("fonte.tabela TACO exige fonte.id numérico")
        taco_entry = taco_by_id.get(tid)
        if not taco_entry:
            raise ValueError(f"TACO id {tid} não encontrado na tabela")
        entry['por_100g'] = taco_values(taco_entry)
        fonte.update({
            'tabela': 'TACO', 'versao': '4', 'ano': 2011, 'id': tid,
            'descricao': taco_entry['descricao'],
        })
    elif 'USDA' in tabela:
        if not isinstance(entry.get('por_100g'), dict):
            raise ValueError("entrada USDA exige por_100g")
        fonte.setdefault('tabela', 'USDA FDC')
        fonte.setdefault('versao', 'SR Legacy 2018-04')
        fonte.setdefault('ano', 2018)
    else:
        if not isinstance(entry.get('por_100g'), dict):
            raise ValueError("entrada manual exige por_100g")
        if not entry.get('nota'):
            raise ValueError("entrada manual exige nota explicando a fonte")
    entry['fonte'] = fonte
    return entry


def nutrition_for_grams(entry: dict, grams: float) -> dict[str, float]:
    """Contribuição nutricional de `grams` (peso cru/bruto) de uma entrada."""
    try:
        g = float(grams)
    except (TypeError, ValueError):
        g = 0.0
    factor = max(0.0, g) / 100.0 * float(entry.get('parte_comestivel', 1.0))
    por = entry.get('por_100g') or {}
    return {k: round(float(por.get(k, 0.0)) * factor, 2) for k in NUTRIENTS}


def validate_entry(entry: Any, key: str | None = None) -> list[str]:
    errors: list[str] = []
    if not isinstance(entry, dict):
        return ['entrada não é um objeto']
    nome = entry.get('nome')
    if not isinstance(nome, str) or not nome.strip():
        errors.append("'nome' deve ser texto não vazio")
        nome = ''
    if key is not None and key != norm_key(nome):
        errors.append(f"chave '{key}' não corresponde a norm_key('{nome}') = '{norm_key(nome)}'")

    sinonimos = entry.get('sinonimos', [])
    if not isinstance(sinonimos, list) or not all(isinstance(s, str) and s.strip() for s in sinonimos):
        errors.append("'sinonimos' deve ser uma lista de textos não vazios")

    por = entry.get('por_100g')
    if not isinstance(por, dict):
        errors.append("'por_100g' deve ser um objeto")
        por = {}
    for k in NUTRIENTS:
        if k not in por:
            errors.append(f"'por_100g.{k}' ausente")
            continue
        v = por[k]
        if not isinstance(v, (int, float)) or isinstance(v, bool) or v < 0:
            errors.append(f"'por_100g.{k}' deve ser número >= 0")
            continue
        lo, hi = LIMITS[k]
        if not (lo <= v <= hi):
            errors.append(f"'por_100g.{k}' fora da faixa plausível ({lo}–{hi}): {v}")

    pc = entry.get('parte_comestivel', 1.0)
    if not isinstance(pc, (int, float)) or isinstance(pc, bool) or not (0 < pc <= 1):
        errors.append("'parte_comestivel' deve ser número entre 0 e 1")

    fonte = entry.get('fonte')
    if not isinstance(fonte, dict) or not fonte.get('tabela') or not fonte.get('descricao'):
        errors.append("'fonte' deve ter 'tabela' e 'descricao'")
    if 'id' in (fonte or {}) and fonte.get('id') is not None and not isinstance(fonte.get('id'), (int, str)):
        errors.append("'fonte.id', se presente, deve ser número ou texto")

    if entry.get('confianca') not in CONFIANCAS:
        errors.append(f"'confianca' deve ser um de {sorted(CONFIANCAS)}")

    # Consistência energética aproximada (4/4/9). Tabelas usam fatores
    # específicos; tolerância de 40% e isenção para valores muito baixos.
    if all(isinstance(por.get(k), (int, float)) and not isinstance(por.get(k), bool) for k in NUTRIENTS):
        atwater = 4 * por['proteina_g'] + 4 * por['carboidrato_g'] + 9 * por['gordura_g']
        kcal = por['kcal']
        if max(atwater, kcal) >= 30 and abs(kcal - atwater) > 0.4 * max(atwater, kcal):
            errors.append(f"kcal ({kcal}) incoerente com 4/4/9 ({atwater:.1f}) além de 40%")
    return errors


def validate_data(data: dict) -> list[str]:
    errors: list[str] = []
    if not isinstance(data.get('versao'), int) or isinstance(data.get('versao'), bool) or data['versao'] <= 0:
        errors.append("'versao' deve ser inteiro positivo")
    alimentos = data.get('alimentos')
    if not isinstance(alimentos, dict) or not alimentos:
        errors.append("'alimentos' deve ser um objeto não vazio")
        alimentos = {}
    for key, entry in alimentos.items():
        for e in validate_entry(entry, key):
            errors.append(f"[{key}] {e}")
    _, alias_errors = build_index(data)
    errors.extend(alias_errors)
    ignorados = data.get('ignorados', {})
    if not isinstance(ignorados, dict):
        errors.append("'ignorados' deve ser um objeto")
    else:
        for key, motivo in ignorados.items():
            if not norm_key(key):
                errors.append('chave vazia em ignorados')
            if not isinstance(motivo, str) or not motivo.strip():
                errors.append(f"[ignorado:{key}] motivo vazio")
    return errors


def coverage(data: dict, recipes_dir: str) -> dict:
    """Cobertura dos nomes de ingredientes usados em recipes/*.json."""
    import glob

    index, _ = build_index(data)
    names: dict[str, int] = {}
    files = sorted(glob.glob(os.path.join(recipes_dir, '*.json')))
    for path in files:
        try:
            with open(path, encoding='utf-8') as f:
                recipe = json.load(f)
        except Exception:
            continue
        for ing in recipe.get('ingredientes', []) or []:
            nome = ing.get('nome') if isinstance(ing, dict) else None
            if nome:
                names[nome] = names.get(nome, 0) + 1
    missing = []
    ignored = {}
    for nome in sorted(names):
        kind, key, value = resolve(nome, data, index)
        if kind == 'alimento':
            continue
        if kind == 'ignorado':
            ignored[nome] = value
        else:
            missing.append(nome)
    return {
        'recipes': len(files),
        'names': len(names),
        'covered': len(names) - len(missing),
        'missing': missing,
        'ignored': ignored,
        'names_map': names,
    }


def merge_entries(data: dict, entries: list[dict], replace: bool = False) -> list[str]:
    """Valida e mescla entradas; retorna erros sem gravar nada."""
    errors: list[str] = []
    alimentos = data.setdefault('alimentos', {})
    for entry in entries:
        key = norm_key(entry.get('nome', '')) if isinstance(entry, dict) else ''
        for e in validate_entry(entry, key):
            errors.append(f"[{key or '?'}] {e}")
        if not key:
            continue
        if key in alimentos and not replace:
            errors.append(f"[{key}] já existe (use --replace para substituir)")
            continue
        alimentos[key] = entry
    if not errors:
        data['alimentos'] = dict(sorted(alimentos.items()))
    return errors
