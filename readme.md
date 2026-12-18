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
4. Salva o cardápio (`localStorage`) **sem baixar arquivo** e gera um **link autocontido** que abre o mesmo cardápio em qualquer navegador/aparelho; também é possível abrir um JSON salvo na tela de impressão.

### Cardápio individualizado por pessoa (schema v3)

**Cardápio por pessoa, não idêntico:**

1. **Pessoas:** adicione pessoas + quantas **refeições por pessoa** no final (`refeicoes_por_pessoa`); total=Σ; progresso por pessoa; `localStorage`.
2. **Refeição = várias receitas**, direcionada a **uma pessoa**; **refeições semelhantes com quantidades diferentes** (não idênticas).
3. **Cada receita tem gramas por refeição** (`gramas_por_refeicao`, varia); **`k`=repeticoes** opcional (repetir instância idêntica; **não** k=Σx).
4. **Sem toggle porção/grama.** Escala automática `(g × k) / W`, `W`=peso total cozido (`portion_calculator.py`; `gramas_por_porcao`=`W/porcoes` informativo; `a gosto` não escala; 2 casas). `W` opcional `peso_cozido_total_g`; `gramas_por_porcao`.
5. **Saída dupla:** **cardápio individualizado** + **guia de preparação UNIFICADO** (lista de compras somada + receitas consolidadas somando todas as pessoas + repetições + montagem).

**Schema v3** `cardapio_*.json`: `{versao:3,gerado_em,pessoas[{id,nome,refeicoes_por_pessoa}],refeicoes[{refeicao_id,nome,pessoa_id,repeticoes,receitas[{file_id,gramas_por_refeicao,gramas_total,escala,titulo,tipo,peso_total_cozido_g,gramas_por_porcao,porcoes_originais,porcoes_geradas,porcoes,ingredientes,modo_de_preparo,fonte}]}],resumo_por_pessoa,total_refeicoes}`. **Retrocompatível v1 + v2.** `print.html?file=`.

**Usabilidade:** refeição editável; `#meal-select` alvo; `#recipe-search` receita buscável; agrupado por pessoa; `+ Nova refeição` por pessoa; quem come definido uma vez (sem `#pessoa-select`); k só no card; `renameMeal`/`filterRecipes`/`setMealRecipeGrams`/`removeRecipeAt`; `Salvar cardápio` sem download. Receitas `+ Adicionar medida`, a11y, passo escapado.

**Refeições salvas:** use **Salvar refeição** no inspetor (desktop) ou no acordeão (mobile) para guardar nome + receitas + gramas em `localStorage` (`food-menu:refeicoes-salvas`). **Reutilizar refeição** permite escolher a pessoa e criar uma nova refeição com `k=1`, sem sobrescrever a atual; receitas ausentes são ignoradas com aviso e a remoção oferece **Desfazer**.

**Salvar receita (celular):** o site é estático, então a receita é enviada como **issue** no GitHub. Ao tocar em **Salvar**, o app mostra o resumo e o botão **Abrir issue no GitHub** (em nova aba, fora de popup); se o GitHub pedir login, entre na conta e a issue volta preenchida. **Copiar receita** guarda o texto como alternativa e **Voltar ao formulário** mantém o preenchimento.

**Núcleo puro testável:** `static/menu-core.js` + `static/print-render.js`; **JS** `node --test "tests-js/*.test.js"` (`npm test`); **Python** `python3 -m unittest discover -s tests`; **receitas** `python3 scripts/validate_recipes.py`; **nutrição** `python3 scripts/validate_nutrition.py`. `app.py` Flask **v1**.

**Base de nutrição (primeira fase):** `nutrition/alimentos.json` traz a composição estimada por 100 g dos ingredientes das receitas (fonte primária **TACO 4ª ed.**, complemento **USDA FDC**, 80 alimentos + 2 ignorados), com sinônimos e citação da fonte. É um subconjunto curado para **estimativa** — sem `%VD`, sem alegação de saúde e sem IA no navegador. Receitas novas ganham a entrada automaticamente no fluxo `nova-receita`. O planejador exibe a estimativa no inspetor, no trilho/mobile e no acordeão (sem `%VD`); o print ainda não. Detalhes em [`nutrition/README.md`](nutrition/README.md).

#### Imprimir em produção (não depende de GitHub API)

Após **Salvar cardápio**, o cardápio é **salvo no navegador** (`localStorage`) e um **link autocontido** é gerado; **não baixa arquivo**; `cardapio_*.json` é só o nome registrado.

- Botão **Imprimir cardápio** → abre o **link compartilhável** (fallback `print.html?src=localstorage`).
- Botão **Copiar link** → copia o link para enviar a qualquer pessoa; quem abrir vê o mesmo cardápio, sem conta, GitHub ou `localStorage`.
- O link leva os dados no **fragmento** da URL (`print.html#d=gz.<base64url(gzip(JSON))>`), que **não é enviado ao servidor**; um cardápio típico ocupa ~2–3 KB.
- `print.html` → **Abrir cardápio salvo (JSON)** (file-picker) — funciona offline, sem commit.
- `print.html?file=<url>` (fetch) | `#d=`/`?d=` | `?data=`/`?json=` inline | `?base64=` | `?src=last`.
- Link inválido/corrompido mostra uma mensagem de recuperação + o seletor de arquivo.
- **Visualizar Meus Cardápios** funciona mesmo se a GitHub API falhar (rate-limit/offline): usa o salvo + melhor esforço no repo + abrir arquivo.
