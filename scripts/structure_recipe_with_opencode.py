#!/usr/bin/env python3
"""Estrutura uma receita em texto livre usando **OpenCode CLI** (`opencode run`) — SEM Gemini/recipe_agent.py.

Fluxo:
  1. Pega o texto bruto (`RECIPE_RAW_CONTENT` / `RECIPE_RAW` / `--raw` / `--file`; `nova-receita` `RECIPE_RAW_CONTENT`).
     Se houver URLs, busca o conteúdo público de forma determinística (`expand_urls`) e anexa ao bruto.
  2. Roda `npx opencode-ai@latest run` (provider configurado no OpenCode; NÃO Gemini `recipe_agent`; `OPENCODE_BIN`; `--model`/`OPENCODE_MODEL`).
     Pede para emitir SOMENTE JSON estruturado no schema do sistema e gravar em arquivo temporário `receita-estruturada.json` (`--file` anexado `receita-entrada.txt`).
  3. Extrai JSON (eventos `--format json`, blocos ```json```, ou arquivo escrito por `opencode`, stderr fallback).
  4. Chama `opencode_recipe_agent.save_recipe(..., raw_context=raw, operation=parse_recipe_operation(raw))`
     que valida, calibra `porcoes`, salva `recipes/<slug>.json`, `recipe_summary.md`, `GITHUB_OUTPUT`, `GITHUB_STEP_SUMMARY`.

Modelo/provider do OpenCode:
  - `--model provider/model` ou `OPENCODE_MODEL`.
  - `OPENCODE_API_KEY` (provider `opencode`, OpenCode Zen) OU provider nativo (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`,
    `OPENROUTER_API_KEY`, `GITHUB_TOKEN`, ...). **Não usa `GEMINI_API_KEY` / `recipe_agent.py`.**
  - `OPENCODE_BIN` (default `npx opencode-ai@latest`; `opencode` se `OPENCODE_BIN=opencode`).

Operações: `**Operação:** CRIAR` / `EDITAR` + `**Slug alvo:**`/`**Arquivo alvo:** recipes/X.json` +
`**Não criar nova receita**`. `mode=edit` atualiza `recipes/<slug-alvo>.json`, falha se não existe.
`**Operação:** EXCLUIR` NÃO é tratado aqui (workflow `excluir-receita.yml`).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from link_extract import augment_text_with_urls, html_to_text  # noqa: E402
from opencode_recipe_agent import save_recipe  # noqa: E402
from recipe_agent import parse_recipe_operation  # noqa: E402

_html_to_text = html_to_text

DEFAULT_OPENCODE_BIN = os.getenv('OPENCODE_BIN', 'npx opencode-ai@latest')

SYSTEM_PROMPT = """Você é um extrator de receitas do sistema Food Menu. Receba texto livre (pode conter `**Operação:** CRIAR`/`EDITAR`, `**Slug alvo:**`, `**Arquivo alvo:**`, `**Não criar nova receita**`, ingredientes, modo de preparo, título, tipo, tags, URLs). Sua saída deve ser SOMENTE um objeto JSON (sem markdown, sem comentários, sem explicação) com EXATAMENTE estes campos:
{
  "titulo": "Nome claro com primeira letra maiúscula",
  "tipo": "proteina" | "acompanhamento" | "complemento",
  "tags": ["minusculas"],
  "ingredientes": [ { "nome": "...", "quantidade": [ { "quantidade": <número>, "unidade_de_medida": "kg|g|un|xícara|colher de sopa|colher de chá|dentes|ramo|folha|lata|maço|pote|pacote|fatia|ml|l|a gosto" } ] } ],
  "modo_de_preparo": ["passo 1", "passo 2"],
  "fonte": "origem ou autor",
  "rendimento_declarado": { "porcoes": <inteiro>, "unidade": "porções" }
}
Regras: NÃO invente ingredientes/quantidades/passos ausentes; preserve a unidade do texto original (ex.: `8 ramos de salsinha` => quantidade 8 e unidade "ramo"; `4 folhas de louro` => "folha"); NÃO converta ramos/folhas para "un"; `a gosto` => quantidade 0 + unidade_de_medida "a gosto"; `tipo` só um dos três; NÃO inclua `porcoes` (o sistema calibra); `rendimento_declarado` SOMENTE quando a fonte declarar explicitamente o rendimento (ex.: "Serve: 6 porções", "rende 36 unidades") — caso contrário OMITA o campo; IGNORE o campo `**Porções:**` da issue/formulário (não é rendimento da fonte); NÃO inclua outros campos extras; NÃO crie nova receita se `Operação: EDITAR` (mantenha o título alvo; não renomeie arquivo); `Operação: EXCLUIR` não gera receita."""


def expand_urls(raw: str, fetch=None, max_urls: int = 3, max_chars: int = 20000) -> str:
    """Anexa ao texto bruto o conteúdo buscado das URLs (fallback determinístico ao OpenCode)."""
    return augment_text_with_urls(
        raw, fetch=fetch, max_urls=max_urls, max_chars=max_chars, min_chars=200,
    )


def _read_raw(args) -> str:
    if args.raw is not None:
        return args.raw
    if args.file and os.path.exists(args.file):
        with open(args.file, 'r', encoding='utf-8') as f:
            return f.read()
    return os.getenv('RECIPE_RAW_CONTENT', '') or os.getenv('RECIPE_RAW', '')


def _opencode_cmd(out_json: str, model: str, bin_spec: str, prompt_file: str) -> list[str]:
    parts = shlex.split(bin_spec)
    # npx precisa `-y` para não perguntar; `opencode-ai@latest` é o pacote.
    if parts and parts[0] in ('npx', 'npx.cmd'):
        if '-y' not in parts and '--yes' not in parts:
            parts.insert(1, '-y')
    cmd = parts + ['run', '--format', 'json', '--pure', '--auto', '--dir', os.getcwd()]
    if model:
        cmd += ['--model', model]
    # `opencode run` aceita message...; instrução + caminho do arquivo bruto + saída desejada.
    cmd += [
        f"{SYSTEM_PROMPT}\n\n"
        f"Texto da receita (entrada):\n---\n$(cat-placeholder)\n---\n\n"
        f"Grave SOMENTE o JSON resultante no arquivo {out_json} (UTF-8) e também responda com o mesmo JSON.",
    ]
    # substituímos o placeholder pelo conteúdo bruto num arquivo anexado
    cmd[-1] = cmd[-1].replace('$(cat-placeholder)', f'(conteúdo do arquivo anexado {prompt_file})')
    cmd += ['--file', prompt_file]
    return cmd


def _extract_json(text: str) -> dict | None:
    if not text:
        return None
    # bloco ```json ... ```
    for m in re.finditer(r'```(?:json)?\s*(.*?)```', text, re.DOTALL | re.IGNORECASE):
        try:
            return json.loads(m.group(1).strip())
        except Exception:
            pass
    # string JSON completa
    s = text.strip()
    for candidate in (s, s[s.find('{'):s.rfind('}') + 1] if '{' in s and '}' in s else ''):
        if not candidate:
            continue
        try:
            obj = json.loads(candidate)
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass
    return None


def _json_from_opencode_events(stdout: str) -> dict | None:
    """`opencode run --format json` emite eventos JSON-lines; procura JSON de receita em campos de texto."""
    obj = _extract_json(stdout)
    if obj:
        return obj
    for line in stdout.splitlines():
        line = line.strip()
        if not line.startswith('{'):
            continue
        try:
            evt = json.loads(line)
        except Exception:
            continue
        # procura strings JSON embutidas em eventos (texto da mensagem, resultado de ferramenta, etc.)
        def walk(o):
            if isinstance(o, str):
                got = _extract_json(o)
                if got:
                    return got
            if isinstance(o, dict):
                for v in o.values():
                    got = walk(v)
                    if got:
                        return got
            if isinstance(o, list):
                for v in o:
                    got = walk(v)
                    if got:
                        return got
            return None
        got = walk(evt)
        if got:
            return got
    return None


def structure_with_opencode(raw: str, model: str, bin_spec: str) -> dict:
    with tempfile.TemporaryDirectory(prefix='opencode-recipe-') as tmp:
        prompt_file = os.path.join(tmp, 'receita-entrada.txt')
        out_json = os.path.join(tmp, 'receita-estruturada.json')
        with open(prompt_file, 'w', encoding='utf-8') as f:
            f.write(raw)

        cmd = _opencode_cmd(out_json, model, bin_spec, prompt_file)
        print('🤖 OpenCode:', ' '.join(shlex.quote(c) for c in cmd[:6]), '…', file=sys.stderr, flush=True)
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)

        if proc.stderr:
            print(proc.stderr[-4000:], file=sys.stderr)

        # 1) arquivo gravado por `opencode run`
        if os.path.exists(out_json):
            try:
                with open(out_json, 'r', encoding='utf-8') as f:
                    return json.load(f)
            except Exception:
                pass
        # 2) JSON na saída/eventos
        got = _json_from_opencode_events(proc.stdout) or _extract_json(proc.stderr or '')
        if got:
            return got
        raise RuntimeError(
            "OpenCode CLI não produziu JSON de receita. "
            f"rc={proc.returncode}. stdout={proc.stdout[-1500:]!r} stderr={proc.stderr[-1500:]!r}"
        )


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Estruturar receita com OpenCode CLI (sem Gemini) e salvar via opencode_recipe_agent")
    parser.add_argument('--raw')
    parser.add_argument('--file')
    parser.add_argument('--source', default=os.getenv('SOURCE_LABEL', 'OpenCode (GitHub Actions)'))
    parser.add_argument('--model', default=os.getenv('OPENCODE_MODEL', ''))
    parser.add_argument('--opencode-bin', default=DEFAULT_OPENCODE_BIN)
    parser.add_argument('--raw-context', default=None, help='Texto bruto p/ detectar Operação (default: entrada)')
    parser.add_argument('--no-fetch-urls', action='store_true', help='Não buscar conteúdo de URLs do texto (default: buscar)')
    args = parser.parse_args(argv)

    raw = _read_raw(args)
    if not raw.strip():
        print('❌ Nenhum texto de receita fornecido.', file=sys.stderr)
        return 1

    # EXCLUIR não é tratado aqui (workflow excluir-receita.yml). `nova-receita` não dispara em issues de exclusão.
    operation = parse_recipe_operation(raw)

    fetch_urls = not args.no_fetch_urls and os.getenv('RECIPE_FETCH_URLS', '1') != '0'
    if fetch_urls:
        raw = expand_urls(raw)

    recipe = structure_with_opencode(raw, args.model, args.opencode_bin)

    result = save_recipe(
        recipe,
        args.source,
        raw_context=args.raw_context if args.raw_context is not None else raw,
        operation=operation,
    )
    if not result.get('success'):
        print('❌ Erros de validação:', file=sys.stderr)
        for e in result.get('errors', []):
            print(f'   - {e}', file=sys.stderr)
        return 1

    print(f"✅ Receita salva em: recipes/{result['filename']}")
    print(f"   Título: {result['titulo']}")
    print(f"   Tipo: {result['tipo']}")
    print(f"   Porções: {result['porcoes']} (~{result['peso_cozido']}g cozido)")
    print(f"   is_update: {result['is_update']}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
