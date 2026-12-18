# AGENTS.md — Food Menu (Frontend Estático + GitHub Actions CI/CD)


---

## Cérebro agêntico (OpenCode; ler SEMPRE; economia de tokens; UX/UI)

- **Arquitetura/limites:** frontend **100% estático GitHub Pages**, `static/`; **determinístico; ZERO chamadas de IA no cliente**. App planejador refeições schema v3 + consolidador receitas; `print.html`. Receita schema `titulo,porcoes,tags,tipo,ingredientes[{nome,quantidade[{quantidade,unidade_de_medida}]}],modo_de_preparo,fonte` + additive `peso_cozido_total_g`,`gramas_por_porcao`,`rendimento_declarado`,`calculo_versao`,`porcoes_geradas`,`porcoes_originais`. `porcoes` int>0. `python3`.
- **IA restrita ao fluxo assíncrono** GitHub Issues → **GitHub Actions** → commit `main`: `recipes.js` abre issue; `nova-receita.yml` `opencode run` `opencode/hy4-flash-free` `OPENCODE_API_KEY` + `OPENCODE_MODEL`; `excluir-receita.yml`. **não `nova-receita` EXCLUIR**; `nova-receita` sem Gemini; `recipe-agent` legado não usado. `app.py` Flask v1 compat.
- **`opencode.json`** `$schema`, V2 `mcp.servers`, **`compaction.auto=true` + `prune=true`** + `keep`/`buffer`, `tool_output`, `instructions=[AGENTS.md,DESIGN.md,PRODUCT.md]`, `skills=[".opencode/skills"]`. `prune` é marcado deprecated no schema V2 atual; `auto=true` + `tool_output` + `keep`/`buffer` reduzem TPM. MCPs essenciais: **`playwright`** `@playwright/mcp` headless chromium isolated; **`context7`** `@upstash/context7-mcp`; **`github`** `@modelcontextprotocol/server-github` `{env:GITHUB_PERSONAL_ACCESS_TOKEN}`; **`shadcn`** `npx shadcn@latest mcp` **`disabled=true`** porque stack vanilla (não React+Tailwind). `.mcp.json` `mcpServers` (`gh`/git/memory/fetch) preservado para outros agentes. **`gh` CLI no terminal quando disponível** para economizar tokens de schema; neste ambiente `gh` não está no PATH, usar MCP GitHub + `git`. Não sobrescrever configs úteis.
- **Skills** `.opencode/skills/` (carregamento sob demanda): **`ui-ux-pro-max`**, **`impeccable`**, **`frontend-design`**, **`web-design-guidelines`**, **`pdf`**, **`test-driven-development`** + `vercel-react-best-practices`. `npx skills add`. Não instalar skills extras "por precaução".
- **Loop de qualidade:** **Antes de codar** inspecionar schema receita + **`DESIGN.md`** + `AGENTS`; `@context7` antes de APIs externas (ex PDF); skills **`@ui-ux-pro-max`/`@frontend-design`** ao criar telas, **`@impeccable`/`@web-design-guidelines`** ao revisar; **`@pdf`** PDF; **TDD** `@test-driven-development`. **Durante código** testes unitários p/ regras determinísticas `porcoes`,`g×k/W`,`a gosto`,`W`,`consolidateIngredients`,`consolidateRecipes`,`montagem`,`renameMeal`,`filterRecipes`...; **vermelho→verde**; não quebrar print v1/v2/v3. **Validação visual obrigatória:** toda UI via **`playwright` MCP** `390x844` mobile + `1280x800` desktop, `prefers-reduced-motion`, zero erros console, **zero overflow horizontal**, focus/teclado, `@media print`; screenshots temp ignorados. **PDF**: `@pdf`, `window.print`, quebra limpa.
- **`DESIGN.md`** root source of truth UX/UI (`@frontend-design`,`@ui-ux-pro-max`): Operate; **3 passos max**: 1 Selecionar receitas+quantidade → 2 Revisar cardápio+preparações → 3 Exportar PDF/lista; **denso e sóbrio** (`static/app.css`): desktop 3 painéis (trilho/catálogo/inspetor), mobile 2 abas + barra inferior, linha `36px`/`44px`, 44x44px no toque; no horizontal scroll; print/PDF hierarquia. `print.html` não usa `app.css`. Ver `DESIGN.md`.
- **`PRODUCT.md`** contexto durável de produto para `@impeccable` (usuários, posicionamento, capacidades, princípios, a11y); `.impeccable/config.json` `buildPath: "code"`. Não duplicar no `AGENTS.md`; consultar ao desenhar/revisar UI.
- **Disciplina tokens:** respostas diretas; diffs cirúrgicos; reutilizar `menu-core` puro; não recarregar skills/arquivos inteiros; não repetir contexto; `grep`/`read` pontual; paralelizar independentes; `python3`.


Este arquivo instrui o agente Open Code sobre como trabalhar com o projeto Food Menu.

O frontend é **100% estático** (HTML/JS/CSS) e lê receitas diretamente do GitHub via **GitHub Raw** (opção A). Não há servidor backend obrigatório.

> ⚠️ **Interpretador Python:** neste ambiente o comando `python` **não existe**.
> Use sempre `python3` (ex.: `python3 scripts/validate_recipes.py`).
> Não tente `python` antes: isso gera uma chamada de ferramenta desperdiçada a cada sessão.

O projeto suporta **dois fluxos** para cadastro de receitas:

| Fluxo | Como funciona | Custo | Automação |
|-------|--------------|-------|-----------|
| **A — Semi-automático (Open Code local)** | Agente estrutura a receita e salva via `opencode_recipe_agent.py` | Grátis | Manual (sob demanda) |
| **B — Automático (GitHub Actions)** | Issue/PR dispara `nova-receita.yml` com **OpenCode CLI** (`opencode run`, `opencode/hy4-flash-free`) no CI/CD, valida e commita direto; exclusão usa `excluir-receita.yml` | Depende do modelo/provider OpenCode (`OPENCODE_API_KEY` + `OPENCODE_MODEL`; modelo free `opencode/hy4-flash-free`) | Automático via webhook |

---

## Visão Geral

Sistema web estático para planejar cardápios semanais com base em um banco de receitas versionado no GitHub, calcular lista de compras e gerar guia de preparo em lote.

**Stack:** HTML/CSS/JS vanilla (frontend estático), persistência em arquivos JSON no GitHub.

**Rodando:** Abra `static/index.html` diretamente no navegador (não precisa de servidor).

---

## Estrutura de Diretórios

```
food-menu/
├── readme.md           # Documentação do usuário
├── AGENTS.md           # Este arquivo (instruções para o agente)
├── .mcp.json           # MCP para outros agentes; GitHub `mcpServers.github`
├── opencode.json       # OpenCode V2; `mcp.servers`, `opencode.json`
├── opencode-flow.sh    # Wrapper local Fluxo A; não substitui `nova-receita.yml`
├── .gitignore
├── app.py              # Backend Flask (mantido por compatibilidade, não necessário)
├── run.sh              # Script para iniciar servidor Flask (opcional)
├── Procfile            # gunicorn app:app (opcional)
├── requirements.txt    # Dependências Python (Flask/frontend + `google-genai` p/ `recipe_agent.py` legado; `nova-receita` não usa Gemini)
├── recipes/            # Banco de receitas (arquivos .json individuais)
├── cardapios/          # Cardápios versionados no GitHub (opcional)
├── recipe_summary.md   # Resumo Markdown gerado pelo agente (`recipe_summary.md`; `GITHUB_STEP_SUMMARY` no Actions)
├── static/             # Frontend estático
│   ├── index.html      # Gerador de Cardápios
│   ├── script.js       # Lógica do Gerador (lê do GitHub Raw)
│   ├── recipes.html    # Gerenciador de Receitas
│   ├── recipes.js      # Lógica do Gerenciador (lê do GitHub Raw)
│   ├── print.html      # Visualização para Impressão
│   ├── print.js        # Lógica de consolidação e renderização
│   └── style.css       # Estilos compartilhados
├── scripts/            # Utilitários Python
│   ├── portion_calculator.py   # Cálculo peso cru/cozido e porções
│   ├── link_extract.py         # Fetch determinístico de texto de URLs (Fluxo B + legado)
│   ├── validate_recipes.py     # Validador de integridade das receitas
│   ├── fix_portions.py         # Re-calibra porções de todas as receitas
│   ├── structure_recipe_with_opencode.py # Fluxo B: `opencode run` estrutura receita + salva; sem `recipe_agent.py`/Gemini
│   ├── opencode_recipe_agent.py # Fluxo A/B local: valida, calibra `porcoes`, salva; `mode=edit`; sem chaves externas
│   ├── recipe_agent.py         # Legado + `parse_recipe_operation`; Gemini/OpenAI manual; `nova-receita` não chama `process_recipe_text`
│   ├── delete_recipe.py        # Fluxo excluir-receita: resolve `recipes/<slug>.json` seguro
│   ├── opencode_github_flow.py # Validador local de issues/PRs via GitHub API
│   └── enable_pages.sh         # Helper GitHub Pages
├── tests/                  # `python3 -m unittest discover -s tests`
└── .github/            # GitHub Actions CI/CD
    ├── workflows/
    │   ├── ci.yml              # `validate_recipes.py` + `python3 -m unittest discover -s tests` em push/PR
    │   ├── nova-receita.yml    # `nova-receita`: CRIAR/EDITAR com OpenCode `opencode/hy4-flash-free`; sem Gemini
    │   ├── excluir-receita.yml # `excluir-receita`: EXCLUIR seguro; `nova-receita` não dispara
    │   └── pages.yml           # GitHub Pages deploy `static/`
    ├── ISSUE_TEMPLATE/
    │   └── nova_receita.yml
    └── PULL_REQUEST_TEMPLATE.md
```

---

## Configuração do Frontend Estático

As URLs do GitHub estão definidas no topo de cada arquivo JS:

**`static/script.js` e `static/recipes.js`:**
```js
const GITHUB_OWNER = 'rflucas-personal';
const GITHUB_REPO = 'food-menu';
const GITHUB_BRANCH = 'main';
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`;
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}`;
```

Se mudar o repositório, atualize essas constantes.

---

## Fluxo B — CI/CD Automatizado (GitHub Actions)

**`.github/workflows/nova-receita.yml` (`nova-receita`, `🍳`): CRIAR/EDITAR com OpenCode CLI — sem Gemini/`recipe_agent.py`.**
- Disparos: `issues` (`opened`, `edited`, `labeled`; label `nova-receita`; título `[Receita...`; `[receita]`; `state=='open'`), `pull_request` (`opened`, `edited`, `labeled`; label `receita`; `[Receita`; `[receita]`), `workflow_dispatch` (`recipe_text`, `source`).
- Não dispara `nova-receita` em issues de exclusão: `excluir-receita` ou `[Excluir receita]`.
- `concurrency` `nova-receita-<issue/PR/ref>` `cancel-in-progress: true` (duplicata `opened`+`labeled` `cancelled`; run útil `success`).
- `**Operação:** CRIAR` (default) → `mode=create`, slug do título, `recipes/<slug>.json`; `**Operação:** EDITAR` + `**Slug alvo:**` + `**Arquivo alvo:** recipes/X.json` + `**Arquivo a atualizar:**` + `**Não criar nova receita**` → `mode=edit`, **mesmo `recipes/<slug-alvo>.json`, não renomeia, exige existente, não cria nova receita**. `**Operação:** EXCLUIR` **não** tratado aqui.
- `**Operação:** EDITAR` também aceita `EDIÇÃO`/`EDICAO`/`ATUALIZAR`/`UPDATE`; `**Não criar nova receita**`, `**Não criar nova...**`, `**Não criar nova receita...**` ativam `mode=edit`. `**Arquivo a atualizar:** recipes/X.json`, `**Arquivo alvo:**`, `**Slug alvo:**`, `**Receita alvo:**`, `**Receita slug:**`, `**Target file/slug:**` informam alvo; `recipes/`, `.json`, `basename`, backslash tolerados; `os.path.basename` + `slugify`. O frontend acrescenta `**Operação final:** EDITAR/CRIAR; não misturar com exclusão`, `**Instrução:** EDITAR RECEITA EXISTENTE. Não criar nova receita.`, `**Não criar recipes/X.json novo; atualizar recipes/Y.**`, `**Origem:**`, `**Título sugerido:**`, `**Tipo:**, **Tags:**, **Porções:**`, `**Arquivo a atualizar:**`. `**Operação final:**` **não substitui** `**Operação:** EDITAR`. `**Título sugerido:**` **não renomeia** `recipes/<slug-alvo>.json`. `**Porções:**`/`porcoes` **ignorado**; `porcoes` recalibrada `calculate_recipe_portions`, com precedência para `rendimento_declarado` explícito da fonte (ex. "Serve: 6 porções") quando compatível (0,5x–2x) com o peso. Unidades `kg|g|un|xícara|colher de sopa|colher de chá|dentes|ramo|folha|lata|maço|pote|pacote|fatia|pitada|ml|l|a gosto`; múltiplas `quantidade`; aliases plural normalizados.
- `actions/setup-node@v4` Node 22 + `npm install -g opencode-ai@latest` + `python3 scripts/structure_recipe_with_opencode.py`.
- **URLs**: `structure_recipe_with_opencode.py` busca o conteúdo público deterministicamente (`urllib`, `_html_to_text`, `expand_urls`; `--no-fetch-urls`/`RECIPE_FETCH_URLS=0` desliga) e anexa ao texto antes do `opencode run`.
- `opencode run` `npx opencode-ai@latest run --format json --pure --auto --dir … [--model provider/model]`; `--model "${OPENCODE_MODEL}"`; `OPENCODE_BIN` default `npx opencode-ai@latest`; `OPENCODE_MODEL` `provider/model`, `#variant`, `opencode/...`, case-sensitive. Prompt exige somente JSON no schema `titulo/tipo/tags/ingredientes/modo_de_preparo/fonte` (+ `rendimento_declarado` opcional), `tipo` 3 valores, `a gosto`=0+`a gosto`, unidades originais preservadas, **não inventar**, `porcoes` **não incluir**. JSON extraído de eventos `--format json`, ```json```, arquivo `receita-estruturada.json`, stderr fallback.
- `scripts/structure_recipe_with_opencode.py` chama `opencode_recipe_agent.save_recipe(..., raw_context=raw, operation=parse_recipe_operation(raw))`. `recipe_agent.py` **não é executado**; **`recipe_agent.parse_recipe_operation`** só é importado; **não `recipe_agent.process_recipe_text`/`call_gemini_*`/`extract_recipe_json`**.
- `id: recipe`; outputs `recipe_title`, `recipe_slug`, `recipe_file`, `recipe_portions`, `is_update`; `recipe_title` no commit `feat(receita): adicionar/atualizar ${recipe_title}`; `GITHUB_STEP_SUMMARY`; `recipe_summary.md`; `GITHUB_OUTPUT`.
- `validate_recipes.py`, `git add recipes/`, `git diff --staged --quiet`, `git commit`, `git push`, `gh pr comment`+`gh pr merge --squash --auto || gh pr merge --merge`, `gh issue comment`, `gh issue close --reason completed`, `⚠️` `OPENCODE_API_KEY`+`OPENCODE_MODEL`, `recipe_summary.md`.
- `workflow_dispatch` `nova-receita`: `recipe_text`, `source`; texto/URL/instruções `EDITAR` + `Slug/Arquivo alvo`. `opencode-flow.sh` separado; `opencode-flow.sh` **não** substitui GitHub Actions `nova-receita.yml`.

**Pré-requisito no GitHub (`nova-receita`):**
- Settings → Secrets and variables → Actions → `OPENCODE_API_KEY` (`opencode` provider OpenCode Zen; **não** `GEMINI_API_KEY`).
- `OPENCODE_MODEL` secret/var `provider/model` = **`opencode/hy4-flash-free`** (modelo **free, `active`, custo 0**, recomendado; `opencode` provider; `OPENCODE_API_KEY`; `OPENCODE_DISABLE_FREE_MODELS` **não** setar). `OPENCODE_MODEL` vazio usa default/habilitado; `Model unavailable` ajusta. `#variant`. `OPENCODE_MODEL=opencode/hy4-flash-free`.
- `OPENCODE_BIN` opcional (`npx opencode-ai@latest`; `opencode` se instalado; Node 22; `npx -y opencode-ai@latest`; `OPENCODE_BIN=npx opencode-ai@latest`). `GITHUB_TOKEN` Actions automático (`contents/issues/pull-requests: write`); `gh` `GH_TOKEN` `github.token`. Provider nativo alternativo: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `GITHUB_TOKEN` + Copilot... com `OPENCODE_MODEL` correspondente. `opencode auth`. `opencode.json`.
- **`nova-receita` não usa `GEMINI_API_KEY`**; `recipe_agent.py` manual legado pode usar `GEMINI_API_KEY`/`OPENAI_API_KEY`, mas `nova-receita` **não lê**. `GEMINI_API_KEY` antigo no Actions é irrelevante para `nova-receita`; não remova se usa `recipe_agent.py` manual.

**`.github/workflows/excluir-receita.yml` (`excluir-receita`, `🗑️`): EXCLUIR — sem OpenCode/Gemini.**
- `issues` `opened`, `edited`, `labeled`, `state=='open'`, label `excluir-receita` ou `[Excluir receita]`; `workflow_dispatch` `target_file`/`target_slug`; `concurrency` `excluir-receita` `cancel-in-progress: true`.
- `**Operação:** EXCLUIR`, `**Slug alvo:**`, `**Arquivo alvo:** recipes/<slug>.json`; `scripts/delete_recipe.py --resolve-only` + `resolve_target`; só arquivo `recipes/*.json` existente; `..`, absoluto, fora de `recipes`, `symlink`, basename inválido etc rejeitados; `git rm -f`, `python3 scripts/validate_recipes.py`, `git add recipes/`, `git diff`, `git commit`, `git push`, `gh issue comment`, `gh issue close`.
- `nova-receita` `conclusion=skipped`; `nova-receita` `if` exclui `excluir-receita`/`[Excluir receita]`. `EXCLUIR` não dispara `nova-receita`. `scripts/structure_recipe_with_opencode.py` não trata `EXCLUIR`.

**`.github/workflows/ci.yml`:** `python3 scripts/validate_recipes.py` + `python3 -m unittest discover -s tests`. **`.github/workflows/pages.yml`:** GitHub Pages `static/`; `static/.nojekyll`.

---

## Fluxo A — Semi-automático (Open Code Local)

```bash
# O agente Open Code estrutura a receita e salva
python3 scripts/opencode_recipe_agent.py --save receita.json --source "Open Code"

# Valida todas as receitas
python3 scripts/validate_recipes.py

# Re-calibra porções
python3 scripts/fix_portions.py
```

**Não use** `scripts/recipe_agent.py` original para novas receitas localmente — ele requer `GEMINI_API_KEY` ou `OPENAI_API_KEY`.

---

## MCP GitHub — Validações Locais

O agente Open Code pode usar o **MCP `github`** (OpenCode V2 `opencode.json` `mcp.servers.github`, `GITHUB_PERSONAL_ACCESS_TOKEN`; também `.mcp.json` `mcpServers.github` com `GITHUB_TOKEN`, para outros agentes) para:

- Listar issues com label `nova-receita`
- Comentar em issues/PRs
- Fechar issues após commit
- Criar branches e commitar receitas
- Verificar status do pipeline CI

Exemplo de uso pelo agente (via ferramentas MCP do Open Code):

```
MCP github: list issues with label nova-receita
MCP github: comment on issue #123 with recipe processing summary
MCP git: commit recipes/ and push to main
```

Comando local alternativo:

```bash
export GITHUB_TOKEN="ghp_xxx"
python3 scripts/opencode_github_flow.py --owner rflucas-personal --repo food-menu --process
```

---

## Como Executar

```bash
# Abrir o frontend estático diretamente no navegador
open static/index.html

# Ou servir estaticamente (opcional)
python3 -m http.server 8000 --directory static
# Acesse http://localhost:8000/index.html

# Validar receitas
python3 scripts/validate_recipes.py

# Calibrar porções
python3 scripts/fix_portions.py
```

---

## Deploy no GitHub Pages

Por ser 100% estático, `.github/workflows/pages.yml` (`🚀 Deploy para GitHub Pages`) publica `static/` no **GitHub Pages** a cada push na `main` + `workflow_dispatch`; `actions/upload-pages-artifact` + `actions/deploy-pages`; `static/.nojekyll`.

1. Faça push do código para o GitHub (`rflucas-personal/food-menu`).
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Acesse `https://rflucas-personal.github.io/food-menu/`.

O `print.html` aceita `?file=<url-do-cardapio-json>`. **Impressão em produção não depende de URL fetchável/GitHub API:** ao **Salvar cardápio**, o cardápio é salvo em `localStorage` (`food-menu:last-print`/`last-cardapio`) e um **link autocontido** é gerado em `food-menu:last-share` (`print.html#d=gz.<base64url(gzip(JSON))>`, gzip + base64url no fragmento, que não é enviado ao servidor); **não baixa arquivo**; botão **Imprimir cardápio** abre o link compartilhável (fallback `print.html?src=localstorage&key=food-menu:last-print`); botão **Copiar link** copia a URL para qualquer pessoa abrir; `print-source.js` resolve `#d=`/`?d=` (gzip/utf8) | `?file=`(fetch) | `?data=`/`?json=` inline | `?base64=` | `?src=localstorage&key=`/`?src=last` | **file-picker `<input type=file>`** abrir JSON salvo (v1/v2/v3); **Visualizar Meus Cardápios** não quebra se GitHub API falhar (403 rate-limit/offline): usa local + melhor esforço no repo + abrir arquivo. Ex.: `https://rflucas-personal.github.io/food-menu/print.html?file=https://raw.githubusercontent.com/rflucas-personal/food-menu/main/cardapios/cardapio_20260426_130628.json`.

---

## Convenções de Código

- Nomes de arquivos de receitas em kebab-case: `frango-empanado.json`
- Título da receita com primeira letra maiúscula
- `tipo`: `proteina`, `acompanhamento` ou `complemento`
- `porcoes`: inteiro positivo
- Tags em letras minúsculas
- Código Python segue PEP 8
- Sempre invoque scripts com `python3`; todos têm shebang `#!/usr/bin/env python3`
- Ao concluir qualquer alteração, **sempre commitar e dar push** para `origin/main` (não deixar mudanças pendentes no working tree)
- Frontend em Vanilla JS/CSS (sem frameworks)

---

## Exemplos de Comandos Úteis

```bash
# Abrir frontend estático
open static/index.html

# Validar receitas
python3 scripts/validate_recipes.py

# Calibrar porções
python3 scripts/fix_portions.py

# Salvar nova receita (Fluxo A - Open Code local)
python3 scripts/opencode_recipe_agent.py --save receita.json --source "Open Code"

# Listar receitas
python3 scripts/opencode_recipe_agent.py --list

# Validar issues do GitHub (suporte local Fluxo B)
export GITHUB_TOKEN="ghp_xxx"
python3 scripts/opencode_github_flow.py --owner rflucas-personal --repo food-menu --process
```

---

## Estrutura de Dados de uma Receita

```json
{
  "titulo": "Nome da Receita",
  "porcoes": 4,
  "tags": ["frango", "forno"],
  "tipo": "proteina",
  "ingredientes": [
    {
      "nome": "Frango",
      "quantidade": [
        { "quantidade": 1.0, "unidade_de_medida": "kg" }
      ]
    }
  ],
  "modo_de_preparo": [
    "Passo 1",
    "Passo 2"
  ],
  "fonte": "Issue #123"
}
```

Um ingrediente pode ter múltiplas quantidades. Quando `quantidade` é `0` e `unidade_de_medida` é `"a gosto"`, o ingrediente não é escalado matematicamente.

---

## Nutrição estimada (`nutrition/`)

- **`nutrition/alimentos.json`** (schema v1): `{versao,atualizado_em,fontes,alimentos,ignorados}`. Cada alimento tem `nome`, `sinonimos[]`, `por_100g{kcal,proteina_g,carboidrato_g,gordura_g,fibra_g,sodio_mg}`, `parte_comestivel` (0–1), `fonte{tabela,versao,ano,id,descricao}` e `confianca` (`alta|media|baixa`).
- **Fonte primária:** TACO 4ª ed. (NEPA/Unicamp, 2011). O PDF oficial permite reprodução parcial/total **desde que citada a fonte**; a licença fica em `fontes.TACO.licenca`. **Fallback:** USDA FoodData Central SR Legacy (domínio público). Entradas manuais (água, coco aminos) exigem `nota` e `confianca: baixa`.
- **Sinônimos** resolvem “nomes diferentes para a mesma coisa” (`mandioquinha`→`batata baroa`, `mussarela`→`queijo muçarela`); não podem apontar para duas entradas. `ignorados` só para compostos sem fonte única (ex.: “temperos a gosto”), nunca para esconder ingrediente.
- **Cálculo puro:** `scripts/nutrition_store.py` (`norm_key`, `resolve`, `nutrition_for_grams`, `taco_values`, `enrich_entry`, `validate_data`, `coverage`, `merge_entries`). `parte_comestivel` aplica-se **só à nutrição**; não altera `W`/`porcoes`. `a gosto`/`qtd=0` não escalam → estimativa de limite inferior. Ingrediente desconhecido = `null` + aviso, nunca zero silencioso. Sem `%VD`/alegação de saúde.
- **Validação:** `python3 scripts/validate_nutrition.py` confere schema, faixas, coerência 4/4/9 (tolerância 40%), fonte/confiança, sinônimos duplicados e cobertura 100% dos nomes em `recipes/`; roda no `ci.yml` e em `python3 -m unittest discover -s tests` (`tests/test_nutrition.py`).
- **Cadastro:** `scripts/nutrition_add.py --json/--file` valida e mescla (use `--dry-run`). **`nova-receita.yml`** roda `scripts/nutrition_fill_opencode.py` após salvar a receita: se faltar ingrediente, baixa a TACO, monta candidatos, chama `opencode run`; para TACO o agente escolhe o `id` e o script copia os valores (sem número inventado); USDA/manual exigem valores+fonte; depois valida, grava e recheca a cobertura. Sem ingrediente novo, não chama o modelo. O commit inclui `recipes/` **e** `nutrition/`.
- **Comandos:** `python3 scripts/validate_nutrition.py`; `python3 scripts/build_nutrition_js.py` (`--check`); `python3 -m unittest discover -s tests`; `node --test "tests-js/*.test.js"`. **Núcleo JS:** `static/menu-core.js` (`nutritionKey`, `resolveNutrition`, `nutritionForGrams`, `nutritionForIngredients`, `nutritionForRecipe`, `nutritionForCardapio`) sobre `static/nutrition-data.js` (gerado de `nutrition/alimentos.json` por `build_nutrition_js.py --check` no validador); testes `tests-js/nutrition.test.js`. **UI:** `index.html` carrega `nutrition-data.js`; `script.js` mostra `Estimativa` + `≈ kcal`/macros no inspetor, na linha da refeição (trilho/mobile) e no acordeão, com `Fora da estimativa` para desconhecidos/ignorados; testes `tests-js/nutrition-ui.test.js`. **Pendente:** seção no print (`print.html`/`print-render.js`) e medidas caseiras por ingrediente (xícara/colher) em mudança separada com novo `calculo_versao`.

---

## Cardápio individualizado por pessoa (schema v3)

**Modelo corrigido** (`static/menu-core.js`, núcleo puro; `static/script.js` UI; `static/print-render.js` + `static/print.js` impressão):

- **Pessoa** `{id,nome,refeicoes_por_pessoa}`: adicionar pessoas + **quantas refeições por pessoa** no final (`x`); total=Σx; substitui `dias × 2` + porção-única; `localStorage` `food-menu:pessoas`. (`porcoes` lido como retro.)
- **Refeição = VÁRIAS receitas**, direcionada a **UMA pessoa**, **NÃO idêntica** entre pessoas; **refeições semelhantes ≠ idênticas** (mesmas receitas, **quantidades/gramas diferentes**).
- **`gramas_por_refeicao`** por receita (g) **POR REFEIÇÃO**; g **varia**; default 1 porção-da-receita; **não** há toggle `Porções|Gramas` nem unidade `porcao|g`.
- **`k`=`repeticoes`** opcional: repetir **uma instância idêntica** k vezes; **NÃO** `k=Σx`; não força igualdade entre pessoas.
- **Escala**: `W = totalCookedGrams` (espelho `portion_calculator.py`; fallback persistido; `GRAMS_PER_PORTION[tipo]`); `fator=(g × k)/W`; **`a gosto`/`qtd=0`/não-número não escalam**; 2 casas; `porcoes_geradas`; `porcoes` compat; `porcoes_originais`; `gramas_total`.
- **"X g por porção"** da receita (`W/porcoes`; persistido `gramas_por_porcao`/`peso_cozido_total_g`; fallback `tipo`) é **informação**; **não** é a unidade selecionada; `portion_calculator.gramas_por_porcao`.
- **Progresso** por pessoa em **REFEIÇÕES** (`x`), não recipe-porções; over-alocação **avisa**, não bloqueia.
- **Output v3** `cardapio_*.json`: `{versao:3,gerado_em,pessoas,refeicoes[{refeicao_id,nome,pessoa_id,repeticoes,receitas[{file_id,gramas_por_refeicao,gramas_total,escala,titulo,tipo,peso_total_cozido_g,gramas_por_porcao,porcoes_originais,porcoes_geradas,porcoes,ingredientes,modo_de_preparo,fonte}]}],resumo_por_pessoa,total_refeicoes}`; **retrocompatível v1 (array) + v2** (`normalizeCardapio`/`migrateV1toV2`); `print.html?file=` inalterado.
- **Unificado**: `consolidateIngredients`/`consolidateRecipes` somam **todas as pessoas + repetições**; `a gosto` aparece; nome/unidade normalizados; `resumoPorPessoa`; `montagem`; **não depende de pessoa**.
- **Schema receita aditivo**: `porcoes` int>0 recalibrado; `peso_cozido_total_g`/`gramas_por_porcao`/`rendimento_declarado`/`calculo_versao` opcionais; `validate_recipes.py` (avisos de sanidade: peso padrão, erva dominante, versão antiga); `fix_portions.py` idempotente persiste campos e recalibra quando `calculo_versao` muda; **não quebra `nova-receita`/`excluir-receita`**; **`app.py` Flask v1**.
- **@frontend-design** + **@test-driven-development** + **@ui-ux-pro-max** + **@impeccable** + **@web-design-guidelines** + **@pdf**; `DESIGN.md`; sem framework; a11y; PT-BR; responsivo; `prefers-reduced-motion`; `@media print`.

**Testes:** `node --test "tests-js/*.test.js"` (Node 22; `npm test`; `tests-js/`) + `python3 -m unittest discover -s tests` + `python3 scripts/validate_recipes.py`. CI `ci.yml` job `frontend-js`. `package.json`. `python3` (nunca `python`); commit + push `origin/main`.


---

## Usabilidade do construtor de cardápios (UX/UI @frontend-design + TDD)

- **Fluxo real (app.css):** catálogo à esquerda do inspetor no desktop; no mobile, aba `Receitas` → `+` na linha; aba `Cardápio` → acordeão da refeição. Não reintroduzir `#meal-form`/`#meal-select` visíveis: `#meal-select` e `#recipe-select` permanecem ocultos só como compatibilidade.
- **`#recipe-search`** filtra a tabela `#recipe-table-body` (`MenuCore.filterRecipes`; case/acento-insensível; título+tag+tipo; ordenado tipo+título pt-BR). Chips `#recipe-type-filters` filtram por tipo (Todos/Proteína/Acompanhamento/Complemento); botão `+` por linha (`.add-btn`); alvo visível no `target-bar`/contexto.
- **Gramas só no cardápio:** a receita entra com **1 porção** (`defaultGramsPerMeal`); gramas editadas em `.a-qty input` no inspetor (desktop) ou no acordeão (mobile), com preview `(g×k)/W`, `a-serv` e total; sem scroll escondido.
- **Refeições:** `#btn-new-meal` cria refeição; grupos por pessoa (`.rail-group`); nome editável (`#meal-name` no inspetor, `.meal-inline-name` no mobile); `k`/pessoa no inspetor e no acordeão; `aria-current` marca a refeição ativa; remover/duplicar no inspetor.
- **Refeições salvas (`localStorage`, `food-menu:refeicoes-salvas`)**: `Salvar refeição` no inspetor/acordeão abre `#save-meal-dialog` com nome editável; colisão de nome avisa e vira `Substituir refeição`; `#btn-saved-meals`/`Reutilizar refeição` abre `#saved-meals-modal` com seletor de pessoa, busca a partir de 8 fichas, adicionar/remover; aplicar cria **nova refeição com `k=1`**, nunca sobrescreve, ignora receitas ausentes com aviso; remoção usa toast `Desfazer`. Fichas guardam só `nome` + `receitas[{file_id,gramas_por_refeicao}]`; `pessoa_id`, `k` e `refeicao_id` não são salvos.
- **núcleo puro testado** `MenuCore`: `renameMeal`, `setMealRecipeGrams`, `removeRecipeAt`, `filterRecipes`, `findRecipeByTitle`, `addRecipeToMeal`, `setMealRepeticoes`(UI)/`setMealRecipeGrams`, `createMealTemplate`, `resolveMealTemplate`, `applyMealTemplate`, `filterMealTemplates`; TDD `tests-js/usability.test.js` + `tests-js/redesign.test.js` + `tests-js/meal-templates.test.js` + `tests-js/saved-meals-ui.test.js`.
- **`#btn-generate`/`#btn-generate-mobile`** `Salvar cardápio` sem download (`localStorage` + link `food-menu:last-share`); `#btn-share-link`/`#btn-share-mobile` + toast **Copiar link** copiam `print.html#d=…`; `#btn-print-now`/`#btn-print-mobile` abrem o link compartilhável (fallback `print.html?src=localstorage`).
- **Receitas**: `+ Adicionar medida`; rótulos a11y; **`addStepBlock` escapa passo** (`.value`, sem injeção HTML); `#recipe-mode` claro (não jargão de agente); `setFormMode`. **Salvar receita** não grava direto (site estático): `static/recipe-issue.js` (puro, `RecipeIssue.buildRecipeIssue`) monta título/corpo/URL lidos por `nova-receita.yml`; `recipes.js` abre `#recipe-issue-dialog` (`.issue-summary`, link real `#issue-dialog-open` `target="_blank"`, **Copiar receita** `#btn-copy-issue`, **Voltar ao formulário**); **nunca `window.open`** (bloqueado no celular e cai em `github.com/login` sem botão de salvar); `tests-js/recipe-issue.test.js` + `tests/test_recipe_edit_delete.py`.
- **Impressão** `print.html` + `print-source.js` + `print.js` sem `app.css`; `#d=gz.` (gzip+base64url no fragmento) → decode assíncrono; `#print-share` copia a URL; link inválido mostra erro + file-picker; `?file=`/`?data=`/`?base64=`/`?src=localstorage` continuam.
- **a11y/i18n**: PT-BR; `aria-label`; `focus-visible`; `prefers-reduced-motion`; `@media print`; responsivo; `button` inline `width:auto`; teclado na lista de cardápios; 44px no mobile.
- **testes**: `node --test tests-js/*.test.js` + `python3 -m unittest discover -s tests` + `python3 scripts/validate_recipes.py`; smoke Playwright; commit+push.
