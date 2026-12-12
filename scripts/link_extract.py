#!/usr/bin/env python3
"""Extração determinística de texto de URLs públicas (sem IA, sem dependências).

Usado pelo Fluxo B (`structure_recipe_with_opencode.py`) para anexar o conteúdo
do link da receita antes do `opencode run`, e pelo `recipe_agent.py` legado.
"""

from __future__ import annotations

import html as html_module
import re
import sys
import urllib.request
from urllib.parse import urlparse

_URL_RE = re.compile(r'https?://[^\s<>"\'`]+', re.IGNORECASE)
_IMAGE_RE = re.compile(r'\.(?:png|jpe?g|webp|gif|svg)(?:\?.*)?$', re.IGNORECASE)


def extract_urls(text: str, ignore_images: bool = True) -> list[str]:
    """Extrai URLs http(s), preservando a ordem e removendo duplicatas."""
    urls = []
    for match in _URL_RE.finditer(text or ''):
        url = match.group(0).rstrip('.,;:!?)]}\'"')
        if ignore_images and _IMAGE_RE.search(url):
            continue
        if url not in urls:
            urls.append(url)
    return urls


def html_to_text(html: str) -> str:
    """Converte HTML em texto simples, sem scripts/estilos/markup."""
    if not html:
        return ''
    text = re.sub(r'(?is)<(script|style|noscript|svg|template)[^>]*>.*?</\1>', ' ', html)
    text = re.sub(r'(?i)<br\s*/?>', '\n', text)
    text = re.sub(r'(?i)</(p|div|li|h[1-6]|tr|section|article|header|footer|main|td|th)>', '\n', text)
    text = re.sub(r'(?s)<[^>]+>', ' ', text)
    text = html_module.unescape(text)
    lines = [re.sub(r'[ \t\r\f\v]+', ' ', line).strip() for line in text.split('\n')]
    return '\n'.join(line for line in lines if line)


def fetch_url_text(url: str, timeout: int = 20, max_bytes: int = 2_000_000) -> str:
    """Busca uma URL pública e devolve texto (não executa JS nem acessa login/CAPTCHA)."""
    parsed = urlparse(url)
    if parsed.scheme.lower() not in ('http', 'https'):
        raise ValueError(f"URL não suportada: {url}")

    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': 'FoodMenuBot/1.0 (+https://github.com/rflucas-personal/food-menu)',
            'Accept': 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        content_type = resp.headers.get_content_type() or ''
        charset = resp.headers.get_content_charset() or 'utf-8'
        data = resp.read(max_bytes + 1)[:max_bytes]

    text = data.decode(charset, errors='replace')
    if 'html' in content_type.lower() or text.lstrip().lower().startswith(('<!doctype html', '<html')):
        return html_to_text(text)
    return text.strip()


def augment_text_with_urls(
    raw: str,
    fetch=None,
    max_urls: int = 3,
    max_chars: int = 20000,
    min_chars: int = 0,
    on_error: str = 'skip',
) -> str:
    """Anexa ao texto bruto o conteúdo das URLs encontradas (fallback ao OpenCode).

    `on_error='note'` registra a falha no próprio texto (modelo sabe que não há
    conteúdo); `on_error='skip'` só avisa no stderr e mantém o texto original.
    """
    if not raw:
        return raw
    urls = extract_urls(raw)[:max_urls]
    if not urls:
        return raw

    fetch = fetch or fetch_url_text
    parts = [raw]
    for url in urls:
        try:
            text = fetch(url)
        except Exception as exc:  # rede/HTTP/SSL: segue com o texto original
            if on_error == 'note':
                parts.append(
                    f"\n\n--- NÃO FOI POSSÍVEL ACESSAR {url}: {exc}. "
                    "Use só o texto fornecido; não invente dados. ---"
                )
            else:
                print(f"⚠️  Não foi possível buscar {url}: {exc}", file=sys.stderr)
            continue
        if not text or len(text) < min_chars:
            print(f"⚠️  Conteúdo muito curto em {url}; ignorando extração.", file=sys.stderr)
            continue
        parts.append(
            f"\n\n--- CONTEÚDO EXTRAÍDO DE {url} ---\n"
            f"{text[:max_chars]}\n--- FIM DO CONTEÚDO DE {url} ---"
        )
    return ''.join(parts)
