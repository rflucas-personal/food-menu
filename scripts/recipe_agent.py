#!/usr/bin/env python3
"""
Agente legado para ingestão e processamento de receitas (compatibilidade/manual; não é usado pelo `nova-receita.yml`).

`nova-receita.yml` usa **OpenCode CLI** (`scripts/structure_recipe_with_opencode.py` + `opencode_recipe_agent.py`, `opencode run`, `OPENCODE_API_KEY`, `OPENCODE_MODEL`, sem `GEMINI_API_KEY`).
Este `recipe_agent.py` permanece para compatibilidade e expõe `recipe_agent.parse_recipe_operation`, que `opencode_recipe_agent.py` importa; `opencode_recipe_agent` não chama `process_recipe_text`/`call_gemini_*`/`extract_recipe_json`.
`nova-receita` NÃO executa `recipe_agent.py`. Uso manual legado requer `GEMINI_API_KEY` ou `OPENAI_API_KEY`, mas isso não vale para `nova-receita`.

Capacidades legado (`recipe_agent.py` direto):
- Suporta texto puro e imagens/fotos de receitas (multimodal via Gemini; `_gemini_model_list`, `GEMINI_MODEL`, `gemini-3.8-flash`, `GOOGLE_GENAI...`/REST fallback; provider OpenAI alternativo).
- Utiliza Structured Outputs com JSON Schema estrito.
- Calibra porções automaticamente com base no peso cozido e rendimento físico (scripts/portion_calculator.py).
- Salva o arquivo normalizado em recipes/<slug>.json; `mode=edit`, `Slug alvo`, `Arquivo alvo`, `Não criar nova receita`, não renomeia, exige existente.
- Gera resumo visual Markdown com comparativo de peso cru vs. cozido; `**Operação:** EXCLUIR` não aqui (`excluir-receita.yml`).
"""

import os
import sys
import json
import re
import base64
import argparse
import urllib.request
import urllib.error
import urllib.parse
import html
from portion_calculator import calculate_recipe_portions, slugify, get_cooking_factor, parse_unit_to_grams

RECIPES_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'recipes'))

RECIPE_JSON_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "titulo": {
            "type": "STRING",
            "description": "Nome claro da receita com primeira letra maiúscula (ex: Salmão ao Molho Pesto)"
        },
        "tipo": {
            "type": "STRING",
            "enum": ["proteina", "acompanhamento", "complemento"],
            "description": "Tipo nutricional: proteina, acompanhamento ou complemento"
        },
        "tags": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
            "description": "Tags em letras minúsculas (ex: ['peixe', 'forno', 'marmita'])"
        },
        "ingredientes": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "nome": {"type": "STRING", "description": "Nome do ingrediente"},
                    "quantidade": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "quantidade": {"type": "NUMBER", "description": "Valor numérico (0 se a gosto)"},
                                "unidade_de_medida": {"type": "STRING", "description": "Unidade (kg, g, un, xícara, colher de sopa, dentes, a gosto)"}
                            },
                            "required": ["quantidade", "unidade_de_medida"]
                        }
                    }
                },
                "required": ["nome", "quantidade"]
            }
        },
        "modo_de_preparo": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
            "description": "Passos organizados do modo de preparo"
        },
        "fonte": {
            "type": "STRING",
            "description": "Origem da receita ou autor"
        }
    },
    "required": ["titulo", "tipo", "tags", "ingredientes", "modo_de_preparo"]
}

SYSTEM_INSTRUCTION = """Você é um nutricionista e chef assistente no sistema Food Menu.
Sua missão é extrair receitas de textos ou imagens e convertê-las no formato padronizado do sistema.

Classificação de tipos:
- 'proteina': Carnes (bovina, suína, frango, peixe), ovos, hambúrguer, quibes de carne ou proteína vegetal.
- 'acompanhamento': Arroz, macarrão, purês de batata/mandioca/baroa, lentilha, grãos base.
- 'complemento': Legumes salteados, assados, refogados, vegetais, saladas e molhos.

Padronização de medidas:
- Use preferencialmente 'kg', 'g', 'xícara', 'colher de sopa', 'colher de chá', 'dentes', 'un', 'lata', 'maço' ou 'a gosto' (com quantidade 0).
- Se houver quantidade e gramas (ex: '2 xícaras (400g)'), prefira registrar a quantidade em gramas ou a unidade clara.
- Seja minucioso nos ingredientes e nas instruções de preparo.

Operações:
- Se `Operação: EDITAR`, `Slug alvo`, `Arquivo alvo` ou `Não criar nova receita` aparecer, atualize a receita existente; NÃO crie nova receita.
- Se `URL da receita` ou `Origem: LINK` aparecer, use também o conteúdo extraído da URL pública incluído na entrada. Não invente ingredientes, quantidades ou passos ausentes.
- Se a origem for `TEXTO_SIMPLES`, extraia da receita colada.
"""

def _extract_field(text: str, names: list[str]) -> str:
    """Extrai campos simples `Nome: valor`, tolerando markdown bold."""
    for name in names:
        pattern = r'(?im)^\s*(?:[-*]\s*)?\**\s*' + re.escape(name) + r'\s*\**\s*:\s*(.+?)\s*$'
        match = re.search(pattern, text or '')
        if match:
            return match.group(1).strip().strip('`').strip('*').strip()
    return ''


def parse_recipe_operation(raw_text: str) -> dict:
    """Identifica CRIAR vs EDITAR e alvo seguro de edição, sem criar nova receita em modo edição."""
    text = raw_text or ''
    upper = text.upper()

    operation_match = re.search(r'(?im)^\s*(?:[-*]\s*)?\**\s*Opera[cç][aã]o\s*\**\s*:\s*(.+?)\s*$', text)
    operation = operation_match.group(1).strip().strip('`').strip('*').upper() if operation_match else ''
    editing = (
        any(token in operation for token in ['EDITAR', 'EDIÇÃO', 'EDICAO', 'ATUALIZAR', 'UPDATE'])
        or 'NÃO CRIAR NOVA RECEITA' in upper
        or 'NAO CRIAR NOVA RECEITA' in upper
        or 'NÃO CRIAR NOVA' in upper
        or 'NAO CRIAR NOVA' in upper
    )

    target_file = _extract_field(text, ['Arquivo alvo', 'Arquivo a atualizar', 'Receita alvo', 'Target file'])
    target_slug = _extract_field(text, ['Slug alvo', 'Receita slug', 'Slug', 'Target slug'])

    raw_target = target_file or target_slug
    if raw_target:
        raw_target = raw_target.strip().strip('`').replace('\\', '/')
        if raw_target.lower().startswith('recipes/'):
            raw_target = raw_target[len('recipes/'):]
        raw_target = os.path.basename(raw_target)
        if raw_target.lower().endswith('.json'):
            raw_target = raw_target[:-5]
        raw_target = slugify(raw_target)

    target_slug = slugify(target_slug or raw_target or '')
    target_file = f"{target_slug}.json" if target_slug else ''

    return {
        'mode': 'edit' if editing else 'create',
        'target_file': target_file,
        'target_slug': target_slug,
    }


def html_to_text(html_text: str) -> str:
    """Converte HTML simples em texto para o modelo extrair receita; não executa JavaScript."""
    text = html_text or ''
    text = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', text)
    text = re.sub(r'(?s)<!--.*?-->', ' ', text)
    text = re.sub(r'(?s)<[^>]+>', ' ', text)
    text = html.unescape(text)
    return re.sub(r'\s+', ' ', text).strip()


def extract_recipe_urls(text: str) -> list[str]:
    """Extrai URLs http(s) de receita, ignorando imagens (imagens são tratadas separadamente)."""
    urls = re.findall(r'https?://[^\s<>"\'`]+', text or '', re.IGNORECASE)
    cleaned = []
    for url in urls:
        url = url.rstrip('.,;:!?)]}\'"')
        if re.search(r'\.(?:png|jpe?g|webp|gif)(?:\?.*)?$', url, re.IGNORECASE):
            continue
        if url not in cleaned:
            cleaned.append(url)
    return cleaned


def fetch_url_text(url: str, timeout: int = 30, max_bytes: int = 500_000) -> str:
    """Busca texto de URL pública http(s). Não executa JS nem acessa login/CAPTCHA."""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme.lower() not in ('http', 'https'):
        raise ValueError(f"URL não suportada: {url}")

    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (FoodMenu-Agent/1.0)",
        "Accept": "text/html,application/json,text/plain,*/*",
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read(max_bytes + 1)[:max_bytes]
        content_type = resp.headers.get_content_type() or ''
        charset = resp.headers.get_content_charset() or 'utf-8'
        text = data.decode(charset, errors='replace')

    if 'html' in content_type.lower() or text.lstrip().lower().startswith(('<!doctype html', '<html')):
        return html_to_text(text)
    return text.strip()


def augment_raw_text_with_links(raw_text: str, max_links: int = 3) -> str:
    """Inclui conteúdo de URLs públicas para o modelo criar receita a partir de link."""
    urls = extract_recipe_urls(raw_text)[:max_links]
    if not urls:
        return raw_text

    additions = []
    for url in urls:
        try:
            content = fetch_url_text(url)
            additions.append(f"\n\n--- CONTEÚDO EXTRAÍDO DE {url} ---\n{content}\n--- FIM DO CONTEÚDO DE {url} ---")
        except Exception as e:
            additions.append(f"\n\n--- NÃO FOI POSSÍVEL ACESSAR {url}: {e}. Use só o texto fornecido; não invente dados. ---")

    return (raw_text or '') + ''.join(additions)


def extract_image_urls(text: str) -> list[str]:
    """Detecta links de imagens em Markdown ou URLs diretas."""
    urls = []
    # Markdown ![alt](url)
    md_matches = re.findall(r'!\[.*?\]\((https?://[^\s\)]+)\)', text)
    urls.extend(md_matches)
    
    # HTML <img src="...">
    html_matches = re.findall(r'<img[^>]+src=["\'](https?://[^"\']+)["\']', text)
    urls.extend(html_matches)
    
    # URLs isoladas que terminem com imagem
    direct_urls = re.findall(r'(https?://\S+\.(?:png|jpg|jpeg|webp))', text, re.IGNORECASE)
    urls.extend(direct_urls)
    
    # Remover duplicatas preservando ordem
    seen = set()
    cleaned = []
    for u in urls:
        if u not in seen:
            seen.add(u)
            cleaned.append(u)
    return cleaned

def download_image_b64(url: str) -> tuple[str, str]:
    """Baixa uma imagem e retorna (base64_data, mime_type)."""
    headers = {"User-Agent": "Mozilla/5.0 (FoodMenu-Agent/1.0)"}
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as resp:
        content_type = resp.headers.get_content_type()
        data = resp.read()
        b64 = base64.b64encode(data).decode('utf-8')
        return b64, content_type



def _gemini_model_list() -> list[str]:
    """Lista de modelos Gemini a tentar. `GEMINI_MODEL` (secret/var) tem prioridade; sem modelos aposentados."""
    models: list[str] = []
    override = (os.getenv('GEMINI_MODEL') or '').strip()
    if override:
        models.append(override)
    for name in ('gemini-3.8-flash', 'gemini-flash-latest'):
        if name not in models:
            models.append(name)
    return models

def call_gemini_sdk(api_key: str, text: str, image_urls: list[str]) -> dict:
    """Tenta chamar usando o SDK oficial google-genai se instalado."""
    try:
        from google import genai
        from google.genai import types
    except ImportError:
        return None

    client = genai.Client(api_key=api_key)
    contents = []

    # Se houver imagens, adiciona
    for img_url in image_urls[:3]:
        try:
            b64, mime_type = download_image_b64(img_url)
            contents.append(types.Part.from_bytes(data=base64.b64decode(b64), mime_type=mime_type))
            print(f"📷 Imagem incorporada: {img_url[:60]}... ({mime_type})")
        except Exception as e:
            print(f"⚠️ Não foi possível baixar imagem '{img_url}': {e}")

    contents.append(f"{SYSTEM_INSTRUCTION}\n\nTexto / Conteúdo fornecido:\n{text}")

    config = types.GenerateContentConfig(
        temperature=0.2,
        response_mime_type="application/json",
        response_json_schema=RECIPE_JSON_SCHEMA,
    )

    last_error = None
    for model_name in _gemini_model_list():
        try:
            print(f"🔄 Tentando modelo {model_name} via SDK...", flush=True)
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config
            )
            return json.loads(response.text)
        except Exception as e:
            print(f"⚠️ Falha no modelo {model_name} via SDK: {e}", file=sys.stderr, flush=True)
            last_error = e

    return None

def call_gemini_rest(api_key: str, text: str, image_urls: list[str]) -> dict:
    """Chama a API REST do Gemini com fallback entre versões estáveis de Flash."""
    parts = []
    
    for img_url in image_urls[:3]:
        try:
            b64, mime_type = download_image_b64(img_url)
            parts.append({
                "inline_data": {
                    "mime_type": mime_type,
                    "data": b64
                }
            })
            print(f"📷 Imagem incorporada (REST): {img_url[:60]}... ({mime_type})")
        except Exception as e:
            print(f"⚠️ Falha ao baixar imagem '{img_url}': {e}")

    parts.append({
        "text": f"{SYSTEM_INSTRUCTION}\n\nTexto / Conteúdo fornecido:\n{text}"
    })

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "responseSchema": RECIPE_JSON_SCHEMA
        }
    }

    last_err = None
    for model_name in _gemini_model_list():
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        headers = {"Content-Type": "application/json"}
        req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), headers=headers)
        try:
            print(f"🔄 Tentando modelo {model_name} via REST...", flush=True)
            with urllib.request.urlopen(req, timeout=60) as resp:
                result = json.loads(resp.read().decode('utf-8'))
                content = result['candidates'][0]['content']['parts'][0]['text']
                return json.loads(content)
        except urllib.error.HTTPError as e:
            try:
                err_body = e.read().decode('utf-8')
            except Exception:
                err_body = str(e)
            print(f"⚠️ Erro HTTP no modelo {model_name} ({e.code}): {err_body}", file=sys.stderr, flush=True)
            last_err = RuntimeError(f"Google API ({model_name}): {err_body}")
        except Exception as e:
            print(f"⚠️ Erro no modelo {model_name}: {e}", file=sys.stderr, flush=True)
            last_err = e

    if last_err:
        raise last_err

def call_openai_compatible(api_key: str, base_url: str, model: str, text: str) -> dict:
    url = f"{base_url.rstrip('/')}/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    }
    payload = {
        "model": model,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": f"{SYSTEM_INSTRUCTION}\nRetorne o JSON de acordo com o schema esperado."},
            {"role": "user", "content": f"Texto da receita:\n{text}"}
        ],
        "response_format": {"type": "json_object"}
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), headers=headers)
    with urllib.request.urlopen(req, timeout=60) as resp:
        result = json.loads(resp.read().decode('utf-8'))
        content = result['choices'][0]['message']['content']
        return json.loads(content)

def extract_recipe_json(raw_text: str) -> dict:
    gemini_key = (os.getenv('GEMINI_API_KEY') or '').strip()
    openai_key = (os.getenv('OPENAI_API_KEY') or '').strip()
    github_models_token = (os.getenv('GITHUB_TOKEN') or '').strip()

    image_urls = extract_image_urls(raw_text)
    if image_urls:
        print(f"🖼️  Detectadas {len(image_urls)} imagens na receita.")

    if gemini_key:
        print("🤖 Processando com Google Gemini 2.5 Flash...")
        res = call_gemini_sdk(gemini_key, raw_text, image_urls)
        if res:
            return res
        return call_gemini_rest(gemini_key, raw_text, image_urls)
    elif openai_key:
        print("🤖 Processando com OpenAI API...")
        return call_openai_compatible(openai_key, "https://api.openai.com/v1", "gpt-4o-mini", raw_text)
    elif github_models_token and os.getenv('USE_GITHUB_MODELS') == 'true':
        print("🤖 Processando com GitHub Models...")
        return call_openai_compatible(github_models_token, "https://models.inference.ai.azure.com", "gpt-4o-mini", raw_text)
    else:
        raise RuntimeError(
            "Nenhuma chave de IA configurada! Defina GEMINI_API_KEY (recomendado) ou OPENAI_API_KEY."
        )

def process_recipe_text(raw_text: str, source_label: str = "GitHub PR"):
    print(f"📖 Analisando entrada ({len(raw_text)} caracteres)...")

    operation = parse_recipe_operation(raw_text)
    raw_text_for_ai = augment_raw_text_with_links(raw_text)
    recipe_data = extract_recipe_json(raw_text_for_ai)

    if not recipe_data.get('titulo'):
        raise ValueError("A IA não conseguiu identificar o título da receita.")

    if not recipe_data.get('fonte'):
        recipe_data['fonte'] = source_label

    porcoes, peso_cozido, alertas = calculate_recipe_portions(recipe_data)
    recipe_data['porcoes'] = porcoes

    if operation['mode'] == 'edit':
        target_slug = operation['target_slug'] or slugify(recipe_data['titulo'])
        filename = f"{target_slug}.json"
        file_path = os.path.join(RECIPES_DIR, filename)
        if not os.path.exists(file_path):
            raise ValueError(
                f"Modo EDITAR exige receita existente: recipes/{filename}. Não criar nova receita."
            )
        slug = target_slug
        is_update = True
    else:
        slug = slugify(recipe_data['titulo'])
        filename = f"{slug}.json"
        file_path = os.path.join(RECIPES_DIR, filename)
        is_update = os.path.exists(file_path)

    os.makedirs(RECIPES_DIR, exist_ok=True)
    with open(file_path, 'w', encoding='utf-8') as f:
        json.dump(recipe_data, f, indent=2, ensure_ascii=False)

    print(f"💾 Salvo com sucesso em: recipes/{filename}")
    print(f"🍽️  {recipe_data['titulo']} | Tipo: {recipe_data['tipo']} | Porções: {porcoes} (~{peso_cozido:.0f}g cozido)")

    summary_md = generate_summary_markdown(recipe_data, filename, peso_cozido, is_update, alertas)
    
    github_output = os.getenv('GITHUB_OUTPUT')
    if github_output:
        with open(github_output, 'a', encoding='utf-8') as f:
            f.write(f"recipe_slug={slug}\n")
            f.write(f"recipe_file=recipes/{filename}\n")
            f.write(f"recipe_title={recipe_data['titulo']}\n")
            f.write(f"recipe_portions={porcoes}\n")
            f.write(f"is_update={'true' if is_update else 'false'}\n")

    github_summary = os.getenv('GITHUB_STEP_SUMMARY')
    if github_summary:
        with open(github_summary, 'a', encoding='utf-8') as f:
            f.write(summary_md)

    with open('recipe_summary.md', 'w', encoding='utf-8') as f:
        f.write(summary_md)

    return recipe_data, filename

def generate_summary_markdown(recipe: dict, filename: str, peso_cozido: float, is_update: bool, alertas: list) -> str:
    action_text = "atualizada" if is_update else "cadastrada"
    md = []
    md.append(f"## 🍳 Receita {action_text.capitalize()} com Sucesso!\n")
    md.append(f"**Título:** `{recipe['titulo']}`  ")
    md.append(f"**Tipo:** `{recipe['tipo']}` | **Porções calibradas:** `{recipe['porcoes']}` (Rendimento cozido estimado: **~{peso_cozido:.0f}g**)  ")
    md.append(f"**Arquivo:** [`recipes/{filename}`](recipes/{filename})  ")
    if recipe.get('tags'):
        md.append(f"**Tags:** {', '.join(f'`{t}`' for t in recipe['tags'])}  ")
    if recipe.get('fonte'):
        md.append(f"**Fonte:** {recipe['fonte']}  ")
    md.append("")
    
    md.append("### 🛒 Ingredientes e Rendimento Cru → Cozido")
    for ing in recipe.get('ingredientes', []):
        nome = ing.get('nome')
        factor = get_cooking_factor(nome)
        qtds = []
        raw_g_total = 0.0
        
        for q in ing.get('quantidade', []):
            qtd = q.get('quantidade', 0)
            unid = q.get('unidade_de_medida', '')
            if qtd == 0 or unid == 'a gosto':
                qtds.append("a gosto")
            else:
                qtds.append(f"{qtd} {unid}".strip())
                g, _ = parse_unit_to_grams(unid, qtd, nome)
                raw_g_total += g

        factor_str = f" *(fator {factor}x)*" if factor != 1.0 else ""
        md.append(f"- **{nome}**: {', '.join(qtds)}{factor_str}")
    md.append("")

    md.append("### 👩‍🍳 Modo de Preparo")
    for i, step in enumerate(recipe.get('modo_de_preparo', []), 1):
        md.append(f"{i}. {step}")
    md.append("")

    if alertas:
        md.append("### ⚠️ Observações de Calibração")
        for a in alertas:
            md.append(f"- {a}")
        md.append("")

    md.append("---")
    md.append("*Processado automaticamente pelo Food Menu Recipe Agent (`recipe_agent.py`, legado) 🤖*")
    return "\n".join(md)

def main():
    parser = argparse.ArgumentParser(description="Food Menu Recipe Agent")
    parser.add_argument("--text", help="Texto bruto ou URL da receita")
    parser.add_argument("--file", help="Caminho de arquivo contendo a receita")
    parser.add_argument("--source", default="GitHub", help="Identificador da fonte")
    args = parser.parse_args()

    raw_text = ""
    if args.text:
        raw_text = args.text
    elif args.file and os.path.exists(args.file):
        with open(args.file, 'r', encoding='utf-8') as f:
            raw_text = f.read()
    else:
        raw_text = os.getenv('RECIPE_RAW_CONTENT', '')

    if not raw_text.strip():
        print("❌ Nenhum texto ou imagem de receita fornecido.")
        sys.exit(1)

    try:
        process_recipe_text(raw_text, args.source)
    except Exception as e:
        print(f"❌ Erro durante o processamento da receita: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()
