# 🍱 Food Menu — Planejador de Cardápios e Marmitas

Sistema web estático para planejar cardápios semanais com base em um banco de receitas versionado no GitHub, calcular automaticamente a lista de compras e gerar um guia de preparo em lote (*batch cooking*) pronto para impressão.

O frontend é **100% estático** (HTML/JS/CSS) e lê as receitas diretamente do GitHub via **GitHub Raw** (opção A), sem necessidade de servidor backend.

## Índice

- [Visão Geral](#visão-geral)
- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Entidades e Estrutura de Dados](#entidades-e-estrutura-de-dados)
- [Regras de Negócio](#regras-de-negócio)
- [Requisitos](#requisitos)
- [Como Executar](#como-executar)
- [Estrutura de Diretórios](#estrutura-de-diretórios)
- [Servidores MCP](#servidores-mcp)
- [Dois Fluxos de Trabalho](#dois-fluxos-de-trabalho)
- [Contribuindo](#contribuindo)

---

## Visão Geral

O **Food Menu** resolve o problema de planejar refeições para vários dias de forma prática. Você seleciona as receitas desejadas, indica quantas porções precisa, e o sistema:

1. **Escala os ingredientes** matematicamente para o número de porções escolhido.
2. **Consolida a lista de compras** somando ingredientes iguais de receitas diferentes.
3. **Gera um guia de preparo** com receitas unificadas (sem repetição) e um roteiro de montagem das marmitas.
4. Gera um arquivo `.json` para download, pronto para consulta ou impressão.

### Cardápio individualizado por pessoa (schema v2)

A criação agora é **por pessoa**:

1. **Pessoas:** adicione pessoas e quantas **porções** pra cada uma (substitui a meta `dias × 2`). Progresso por pessoa.
2. **Receita direcionada + quantidade:** cada receita vai **para uma pessoa** com **quantidade em porções OU gramas**. Mostra **"X g por porção"** (peso cozido; `scripts/portion_calculator.py` espelhado em `static/menu-core.js`, com campos opcionais `gramas_por_porcao`/`peso_cozido_total_g` e fallback por `tipo`). Proporcionalidade automática (`scaleFactor`); `a gosto` não escala; 2 casas.
3. **Saída dupla:** **cardápio individualizado** (por pessoa + quantidades individuais) + **guia de preparação UNIFICADO** (lista de compras somada + receitas consolidadas somando todas as pessoas + montagem).

**Schema v2** (`cardapio_*.json`): `{versao:2, gerado_em, pessoas:[{id,nome,porcoes}], refeicoes:[{refeicao_id,nome,porcoes_desejadas,receitas:[{atribuicao_id,file_id,pessoa_id,quantidade:{valor,unidade:"porcao"|"g"},escala,titulo,tipo,porcoes_originais,porcoes_geradas,porcoes,gramas_por_porcao,ingredientes,modo_de_preparo,fonte}]}],resumo_por_pessoa,porcoes_totais}`. **Retrocompatível com v1** (array antigo ainda renderiza em `print.html?file=`).

**Núcleo puro testável:** `static/menu-core.js` + `static/print-render.js` (sem framework); **testes JS** `node --test "tests-js/*.test.js"` (ou `npm test`); **Python** `python3 -m unittest discover -s tests`; **receitas** `python3 scripts/validate_recipes.py`. `app.py` (Flask) permanece **v1**.

---

## Funcionalidades

### Gerador de Cardápios (`index.html`)
- Definir a quantidade de dias do cardápio (1 dia = 2 porções: almoço e jantar).
- Construir refeições selecionando proteína, acompanhamento e complementos.
- Barra de progresso visual indicando quantas porções faltam para completar a meta.
- Geração do cardápio em JSON com ingredientes escalados automaticamente (feito no navegador).
- Download do arquivo `cardapio_YYYYMMDD_HHMMSS.json`.

### Visualizador de Cardápios (`print.html`)
- Tela dedicada e separada, otimizada para impressão em papel (fundo branco, sem cores desnecessárias).
- Aceita um arquivo JSON de cardápio via parâmetro URL (`?file=<url-do-json>`).
- **Lista de Compras Consolidada**: Soma todos os ingredientes de todas as receitas do cardápio.
- **Guia de Cozimento**: Receitas consolidadas (se a mesma receita aparece em mais de uma refeição, ela é exibida uma única vez com os totais somados).
- **Guia de Montagem das Marmitas**: Roteiro indicando quantas marmitas montar para cada refeição e quais preparos incluir.

### Gerenciador de Receitas (`recipes.html`)
- Visualizar e editar receitas diretamente pela interface web (leituras via GitHub Raw).
- Formulário dinâmico para ingredientes (com múltiplas unidades de medida) e modo de preparo.
- Busca por texto para localizar receitas rapidamente.
- **Salvar**: Como é frontend estático sem backend, o botão "Salvar" abre uma Issue no GitHub. **Novo** usa `nova-receita` + `**Operação:** CRIAR`; **editar** usa `nova-receita` + `**Operação:** EDITAR`, `**Slug alvo:**`, `**Arquivo alvo:**`, `**Não criar nova receita**`; **excluir** abre `excluir-receita` + `[Excluir receita]`. `nova-receita.yml` usa **OpenCode CLI** (`opencode run`, `opencode/hy4-flash-free`) e commita; `excluir-receita.yml` remove sem Gemini/OpenCode.

---

## Arquitetura

```
┌─────────────────────────────────────────────────────────┐
│                    NAVEGADOR (Frontend Estático)         │
│                                                         │
│  index.html ─── script.js    (Gerador de Cardápios)     │
│  recipes.html ─ recipes.js   (Gerenciador de Receitas)  │
│  print.html ─── print.js     (Visualização / Impressão) │
│  style.css                   (Estilos compartilhados)   │
└────────────────────────┬────────────────────────────────┘
                         │ HTTPS (GitHub API + Raw)
┌────────────────────────▼────────────────────────────────┐
│                 GITHUB (rflucas-personal/food-menu)     │
│                                                         │
│  └─ recipes/      → Banco de receitas (fonte de verdade)│
│  └─ cardapios/    → Cardápios versionados (opcional)    │
│  └─ .github/      → Workflows CI/CD (Issues → OpenCode) │
└─────────────────────────────────────────────────────────┘
```

**Stack tecnológica:**
- **Frontend**: HTML, CSS (Vanilla) e JavaScript (Vanilla) — 100% estático
- **Persistência**: Arquivos JSON versionados no GitHub (sem servidor, sem banco de dados)
- **Leitura de receitas**: GitHub API (listar pasta) + GitHub Raw (baixar arquivos)
- **Cadastro de receitas**: GitHub Issues + GitHub Actions + **OpenCode CLI** (`nova-receita.yml`, `opencode run`, `opencode/hy4-flash-free`; `OPENCODE_API_KEY`+`OPENCODE_MODEL`; sem Gemini/`recipe_agent.py`); exclusão `excluir-receita.yml`

---

## Entidades e Estrutura de Dados

### Receita

Uma receita é a unidade fundamental do sistema. Cada receita é um arquivo `.json` individual dentro da pasta `recipes/`.

```json
{
  "titulo": "Almôndega de Carne com Molho de Tomate",
  "porcoes": 20,
  "tags": ["carne", "almondega", "molho-de-tomate", "panela"],
  "tipo": "proteina",
  "ingredientes": [
    {
      "nome": "Carne moída",
      "quantidade": [
        { "quantidade": 1.2, "unidade_de_medida": "kg" }
      ]
    },
    {
      "nome": "Sal",
      "quantidade": [
        { "quantidade": 0.0, "unidade_de_medida": "a gosto" }
      ]
    }
  ],
  "modo_de_preparo": [
    "Misturar a carne moída com farinha de aveia, ovo, sal e pimenta-do-reino.",
    "Moldar as almôndegas e assar no forno a 200°C por 25 minutos."
  ],
  "fonte": "Marmitas da Semana - Cardápio 4"
}
```

| Campo             | Tipo            | Descrição                                                               |
| ----------------- | --------------- | ----------------------------------------------------------------------- |
| `titulo`          | `string`        | Nome da receita                                                         |
| `porcoes`         | `integer`       | Quantidade positiva de porções; no cadastro é recalibrada automaticamente (`porções`, `**Porções:**` ignorados no agente) |
| `tags`            | `string[]`      | Palavras-chave para categorização                                       |
| `tipo`            | `string`        | Classificação da receita: `proteina`, `acompanhamento` ou `complemento` |
| `ingredientes`    | `Ingrediente[]` | Lista de ingredientes com quantidades                                   |
| `modo_de_preparo` | `string[]`      | Lista ordenada de passos de preparo                                     |
| `fonte`           | `string`        | Referência de onde a receita foi extraída                               |

### Ingrediente

```json
{
  "nome": "Carne moída",
  "quantidade": [
    { "quantidade": 1.2, "unidade_de_medida": "kg" }
  ]
}
```

Um ingrediente pode ter **múltiplas quantidades** com unidades de medida distintas (ex: peso e volume). Quando a `quantidade` é `0.0` e a `unidade_de_medida` é `"a gosto"`, o ingrediente não é escalado matematicamente.

### Refeição

Uma refeição é a composição de receitas que formam um prato completo:

| Componente     | Quantidade | Obrigatório |
| -------------- | ---------- | ----------- |
| Proteína       | 1          | Sim         |
| Acompanhamento | 1          | Sim         |
| Complemento(s) | 1 ou mais  | Sim         |

### Cardápio

Um cardápio é a coleção de refeições planejadas para um período de dias.

```json
[
  {
    "refeicao_id": 1,
    "porcoes_desejadas": 4,
    "receitas": [
      {
        "titulo": "Frango Empanado",
        "tipo": "proteina",
        "porcoes": 4,
        "ingredientes": [ "..." ],
        "modo_de_preparo": [ "..." ],
        "fonte": "..."
      }
    ]
  }
]
```

---

## Regras de Negócio

### Planejamento
1. **1 dia = 2 porções** (almoço e jantar). Se o usuário configura 7 dias, a meta total é de 14 porções.
2. O gerador de cardápio só permite a finalização quando a soma das porções de todas as refeições atinge exatamente a meta calculada.
3. Cada refeição deve conter pelo menos uma proteína, um acompanhamento e um complemento.

### Escalonamento de Ingredientes
4. A quantidade de cada ingrediente é multiplicada por um **fator de escala**: `porções_desejadas / porções_originais_da_receita`.
5. Quantidades numéricas são arredondadas para **2 casas decimais**.
6. Quantidades textuais (ex: `"a gosto"`) **não são escaladas** e são preservadas como estão.

### Consolidação (Tela de Impressão)
7. **Ingredientes** iguais (mesmo nome e unidade) de receitas diferentes são **somados** na lista de compras.
8. **Receitas** iguais (mesmo título) de refeições diferentes são **consolidadas**: suas porções e ingredientes são somados, e o modo de preparo é exibido uma única vez.
9. Itens com quantidade `"a gosto"` aparecem uma única vez na lista consolidada, sem repetição.

### Receitas
10. O nome do arquivo de uma receita é o *slug* do título (ex: `"Parmegiana de Frango"` → `parmegiana-de-frango.json`).
11. Não é possível criar duas receitas com o mesmo título (o sistema rejeita a duplicidade).

---

## Requisitos

- Navegador moderno (Chrome, Firefox, Edge)
- Acesso à internet (para ler receitas do GitHub Raw)

Não é necessário instalar Python, Flask ou qualquer servidor para usar o frontend estático.

---

## Como Executar

### Apenas abrir no navegador

Como é um frontend estático, basta abrir o arquivo `static/index.html` diretamente no navegador:

```bash
# Abrir diretamente
open static/index.html

# Ou usar qualquer servidor estático simples (opcional)
python3 -m http.server 8000 --directory static
# Acesse http://localhost:8000/index.html
```

### Deploy no GitHub Pages (recomendado)

Por ser 100% estático, o projeto está pronto para o **GitHub Pages**. Um workflow automático já está configurado em `.github/workflows/pages.yml` que faz o deploy da pasta `static/` a cada push na `main`.

#### 1. Habilitar o GitHub Pages no repositório

Acesse: https://github.com/rflucas-personal/food-menu/settings/pages

- **Build and deployment → Source**: selecione **GitHub Actions**
- Salve as alterações

#### 2. Fazer push

O workflow será disparado automaticamente no próximo push para `main`:

```bash
git push origin main
```

#### 3. Acessar o site

Após o deploy (verifique na aba **Actions**), o site ficará disponível em:

```
https://rflucas-personal.github.io/food-menu/
```

O `print.html` aceita um parâmetro URL `?file=<url-do-cardapio-json>` para visualizar/imprimir um cardápio específico.

Exemplo:
```
https://rflucas-personal.github.io/food-menu/print.html?file=https://raw.githubusercontent.com/rflucas-personal/food-menu/main/cardapios/cardapio_20261120_120000.json
```

---

### Deploy estático alternativo

Como é 100% estático, `static/` também pode ser servido por outra hospedagem estática. **O único workflow de deploy incluído é `.github/workflows/pages.yml` para GitHub Pages**; não há workflow `Google Pages`. `static/.nojekyll` incluído.

---

## Estrutura de Diretórios

```
food-menu/
├── readme.md           # Este documento
├── AGENTS.md           # Instruções para o agente Open Code
├── .mcp.json           # MCP para outros agentes (`mcpServers`; GitHub `GITHUB_TOKEN`)
├── opencode.json       # OpenCode V2 (`mcp.servers`; `GITHUB_PERSONAL_ACCESS_TOKEN`)
├── opencode-flow.sh    # Wrapper local Fluxo A; não substitui `nova-receita.yml`
├── .gitignore
├── app.py              # Backend Flask (mantido por compatibilidade, não necessário)
├── run.sh              # Script para iniciar o servidor Flask (opcional)
├── Procfile            # gunicorn app:app (opcional)
├── requirements.txt    # Flask + `google-genai` p/ `recipe_agent.py` legado; `nova-receita` não usa Gemini
├── recipes/            # Banco de receitas (arquivos .json individuais)
│   ├── arroz-branco.json
│   ├── frango-empanado.json
│   └── ... (63 receitas no estado atual)
├── cardapios/          # Cardápios versionados no GitHub (opcional)
│   └── cardapio_20260426_130628.json
├── recipe_summary.md   # Resumo gerado por `opencode_recipe_agent`; `recipe_summary.md` comentado no Actions
├── static/             # Frontend estático
│   ├── index.html      # Página: Gerador de Cardápios
│   ├── script.js       # Lógica do Gerador (lê do GitHub Raw)
│   ├── recipes.html    # Página: Gerenciador de Receitas
│   ├── recipes.js      # Lógica do Gerenciador (lê do GitHub Raw)
│   ├── print.html      # Página: Visualização para Impressão
│   ├── print.js        # Lógica de consolidação e renderização
│   ├── style.css       # Estilos compartilhados (Light Mode)
│   └── .nojekyll       # GitHub Pages sem Jekyll
├── scripts/            # Utilitários Python
│   ├── portion_calculator.py   # Cálculo peso cru/cozido e porções
│   ├── validate_recipes.py     # Validador de integridade das receitas
│   ├── fix_portions.py         # Re-calibra porções de todas as receitas
│   ├── structure_recipe_with_opencode.py # `opencode run` + `save_recipe`; sem `recipe_agent.py`/Gemini
│   ├── opencode_recipe_agent.py # Valida/calibra/salva; `mode=edit`; `GITHUB_OUTPUT`; sem chaves externas
│   ├── recipe_agent.py         # Legado + `parse_recipe_operation`; Gemini/OpenAI manual; `nova-receita` só importa `parse_recipe_operation`
│   ├── delete_recipe.py        # `excluir-receita`: alvo `recipes/*.json` seguro
│   ├── opencode_github_flow.py # Validador local de issues/PRs via GitHub API
│   └── enable_pages.sh         # Helper GitHub Pages
├── tests/                  # `python3 -m unittest discover -s tests`
└── .github/            # GitHub Actions CI/CD
    ├── workflows/
    │   ├── ci.yml              # `validate_recipes.py` + `python3 -m unittest discover -s tests`
    │   ├── nova-receita.yml    # CRIAR/EDITAR com OpenCode `opencode/hy4-flash-free`; sem Gemini
    │   ├── excluir-receita.yml # EXCLUIR seguro; `nova-receita` não dispara
    │   └── pages.yml           # GitHub Pages `static/`
    ├── ISSUE_TEMPLATE/
    │   └── nova_receita.yml
    └── PULL_REQUEST_TEMPLATE.md
```

---

## Servidores MCP

**OpenCode V2** usa `opencode.json` (`mcp.servers`); `.mcp.json` (`mcpServers`) também está versionado para outros agentes. Servidores configurados no repositório:

**`.mcp.json`:**

| Servidor | Utilidade no projeto |
|----------|---------------------|
| `filesystem` | Ler e gravar arquivos de `recipes/`, `cardapios/`, `static/` e `scripts/` |
| `git` | Operações Git: commit, branch, diff, log, push |
| `memory` | Memória persistente para contexto do projeto entre sessões |
| `sequential-thinking` | Raciocínio passo a passo para planejamento de cardápios e validação de receitas |
| `github` | Issues, PRs e comentários; `GITHUB_PERSONAL_ACCESS_TOKEN` `${GITHUB_TOKEN}`; `@modelcontextprotocol/server-github` |
| `fetch` | Busca de conteúdo web para receitas externas e referências |

**`opencode.json` (`mcp.servers`):** `playwright`, `context7`, `github`. GitHub `@modelcontextprotocol/server-github`, `GITHUB_PERSONAL_ACCESS_TOKEN={env:GITHUB_PERSONAL_ACCESS_TOKEN}`. Ambiente pode injetar servidores adicionais; `GITHUB_TOKEN` no Actions é automático e distinto do provider/model do OpenCode.

---

## Dois Fluxos de Trabalho

O projeto suporta dois modos de operação:

| Fluxo | Como funciona | Custo | Automação |
|-------|--------------|-------|-----------|
| **A — Semi-automático (Open Code local)** | O agente Open Code estrutura a receita e salva via `opencode_recipe_agent.py` | Grátis | Manual (sob demanda) |
| **B — Automático (GitHub Actions)** | `nova-receita.yml` dispara **OpenCode CLI** no CI/CD, valida e commita; `excluir-receita.yml` remove | Depende do provider/modelo OpenCode (`OPENCODE_API_KEY` + `OPENCODE_MODEL`; `opencode/hy4-flash-free` free) | Automático via webhook |

---

### Fluxo B — CI/CD Automatizado (Recomendado)

`.github/workflows/nova-receita.yml` (`nova-receita`, `🍳`) usa **OpenCode CLI**, **não `recipe_agent.py` nem Gemini**. `scripts/structure_recipe_with_opencode.py` roda `npx opencode-ai@latest run --format json --pure --auto --dir … [--model provider/model]`, extrai JSON e chama `opencode_recipe_agent.save_recipe`. `recipe_agent.py` é mantido só para compatibilidade legado/manual + `recipe_agent.parse_recipe_operation` (o workflow importa só `parse_recipe_operation`, não executa `process_recipe_text`/`call_gemini_*`).

**Disparos `nova-receita`:**
- `issues` `opened`/`edited`/`labeled`, `state=='open'`, label `nova-receita` ou `[Receita...`/`[receita]`; `nova-receita`.
- `pull_request` `opened`/`edited`/`labeled`, label `receita` ou `[Receita`/`[receita]`.
- `workflow_dispatch` `recipe_text`, `source`.
- `concurrency` `nova-receita-<issue/PR/ref>` `cancel-in-progress: true`; `cancelled` duplicata não indica falha.
- **não dispara** `nova-receita` em `excluir-receita`/`[Excluir receita]`; `EXCLUIR` vai em `excluir-receita.yml`.

**Criar** (`**Operação:** CRIAR`): `mode=create`, `recipes/<slug-do-titulo>.json`, `feat(receita): adicionar/atualizar <recipe_title>`, valida, `git push`, comenta `recipe_summary.md`, fecha issue/PR. `**Porções:**`/`porcoes` **ignorado**; `porcoes` recalibrada `calculate_recipe_portions` (proteína/acompanhamento ~150g cozido; complemento ~120g; `a gosto` 0; `**Porções:**`...). `GITHUB_OUTPUT` `recipe_title`, `recipe_slug`, `recipe_file`, `recipe_portions`, `is_update`; `id: recipe`.

**Editar** (`**Operação:** EDITAR`): `**Slug alvo:** <slug>`, `**Arquivo alvo:** recipes/<slug>.json`, `**Arquivo a atualizar:** recipes/<slug>.json`, `**Não criar nova receita**`, `**Instrução:** EDITAR RECEITA EXISTENTE. Não criar nova receita.`; `mode=edit`, **mesmo arquivo `recipes/<slug-alvo>.json`, não renomeia, não cria nova receita, exige existente**; `**Título sugerido:**` **não renomeia**. `EDIÇÃO`/`EDICAO`/`ATUALIZAR`/`UPDATE`; `**Não criar nova...**`. O frontend acrescenta `**Operação final:** EDITAR/CRIAR; não misturar com exclusão`; `**Operação final:**` não substitui `**Operação:** EDITAR`. `nova-receita` `if` `startsWith(...,'[Receita')`; `concurrency`.

**Excluir** (`**Operação:** EXCLUIR`): separado `.github/workflows/excluir-receita.yml`; `**Slug alvo:**`, `**Arquivo alvo:** recipes/<slug>.json`; `nova-receita` `skipped`. `EXCLUIR` não `nova-receita`.

**Pré-requisito no GitHub (`nova-receita`):**
- `actions/setup-node@v4` Node 22 + `npm install -g opencode-ai@latest` + `OPENCODE_API_KEY`.
- `OPENCODE_MODEL` secret/var `provider/model` = **`opencode/hy4-flash-free`** (modelo **free, `active`, custo 0**, recomendado; `opencode` provider; `OPENCODE_API_KEY`; `OPENCODE_DISABLE_FREE_MODELS` não setar). `OPENCODE_MODEL` vazio usa default/habilitado; `Model unavailable` ajusta. `OPENCODE_BIN` opcional `npx opencode-ai@latest` / `opencode`. `#variant`. `opencode.json`. `opencode auth`. `npx -y opencode-ai@latest`.
- **Não `GEMINI_API_KEY`; `nova-receita` não usa `recipe_agent.py`.** Provider nativo alternativo `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY`/`GITHUB_TOKEN` + `OPENCODE_MODEL` correspondente. `GITHUB_TOKEN` Actions automático `github.token` + `contents/issues/pull-requests: write`.
- `excluir-receita` **não precisa** OpenCode/Gemini.

**Como usar `nova-receita`:** abra `[Receita]: ...`, `[Receita - edição]: ...`, PR `receita`, ou `workflow_dispatch`; `**Operação:** CRIAR`/`EDITAR`. `porcoes`. `ci.yml` + `excluir-receita`.

**`.github/workflows/excluir-receita.yml` (`excluir-receita`, `🗑️`)**: `issues` `opened`/`edited`/`labeled`, `state=='open'`, `excluir-receita` ou `[Excluir receita]`, `workflow_dispatch target_file/target_slug`; `scripts/delete_recipe.py`, `git rm`, `validate_recipes.py`, `git commit/push`, `gh issue close`, `concurrency`. Só `recipes/*.json`; `nova-receita` não dispara.

**`.github/workflows/ci.yml`**: `python3 scripts/validate_recipes.py` + `python3 -m unittest discover -s tests`. `pages.yml`. `excluir`.

---

### Fluxo A — Semi-automático (Open Code Local)

Se preferir não usar GitHub Actions nem chave de API, processe receitas manualmente pelo agente Open Code:

```bash
python3 scripts/opencode_recipe_agent.py --save receita.json --source "Open Code"
```

O agente valida, calibra as porções com base no peso cozido e salva em `recipes/<slug>.json`. `opencode_recipe_agent.py` **não faz chamadas externas**; `mode=edit` `**Operação:** EDITAR`+`**Slug alvo**`+`**Arquivo alvo**`+`**Não criar nova receita**`. `opencode-flow.sh nova-receita <arquivo.json> [fonte]`, `opencode-flow.sh validar`, `calibrar`, `listar`, `iniciar`. `opencode-flow.sh` não substitui GitHub Actions; o wrapper local não exige `GITHUB_TOKEN`.

**Fluxo A `opencode-flow.sh`** não precisa `OPENCODE_API_KEY`, `OPENCODE_MODEL`, `GITHUB_TOKEN`, `GEMINI_API_KEY`; `opencode_recipe_agent` não faz chamadas externas. O provider OpenCode só é necessário para **estruturar** texto livre com OpenCode; no **Fluxo B** `nova-receita` usa `OPENCODE_API_KEY` + `OPENCODE_MODEL=opencode/hy4-flash-free`.

**Não use** `scripts/recipe_agent.py` original para novas receitas localmente; `recipe_agent.py` legado manual exige `GEMINI_API_KEY` ou `OPENAI_API_KEY`. Use `scripts/opencode_recipe_agent.py`. `EXCLUIR` Fluxo B `excluir-receita`.

---

### Adicionando Receitas (qualquer fluxo)

1. **Pela interface web**: Abra `recipes.html`, clique em **"+ Nova"** e preencha o formulário. Clicar em "Salvar" abrirá uma Issue no GitHub com os dados preenchidos.
2. **Manualmente**: Crie um arquivo `.json` na pasta `recipes/` seguindo a [estrutura de dados da Receita](#receita).
3. **Via Issue/PR (Fluxo B)**: Abra uma Issue ou PR no GitHub; o agente de IA processa automaticamente.

---

### Desenvolvendo e Validando

```bash
# Validar integridade de todas as receitas
python3 scripts/validate_recipes.py

# Re-calibrar porções com base no peso cozido e rendimento
python3 scripts/fix_portions.py

# Listar receitas (Open Code local)
python3 scripts/opencode_recipe_agent.py --list
```

**Convenções:**
- Nomes de arquivos de receitas em kebab-case: `frango-empanado.json`
- Título da receita com primeira letra maiúscula
- `tipo`: `proteina`, `acompanhamento` ou `complemento`
- `porcoes`: inteiro positivo
- Tags em letras minúsculas
- Código Python segue PEP 8
- Frontend em Vanilla JS/CSS (sem frameworks ou bundlers)
- Persistência exclusivamente via arquivos JSON locais (sem banco de dados)

---

### Fluxo de Contribuição (Fluxo B)

1. Abra uma Issue com o template "🍳 Cadastrar Nova Receita" ou um PR com label `receita`.
2. O GitHub Actions processa automaticamente com IA.
3. O bot commita a receita em `recipes/<slug>.json` e fecha a issue/comenta no PR.
4. O workflow `ci.yml` valida a integridade de todas as receitas em cada push/PR.

### Fluxo de Contribuição (Fluxo A - Open Code local)

1. Crie uma branch a partir de `main`
2. Adicione/edite receitas em `recipes/`
3. Teste localmente (abra `static/index.html` no navegador e `python3 scripts/validate_recipes.py`)
4. Abra um Pull Request com a descrição das mudanças
