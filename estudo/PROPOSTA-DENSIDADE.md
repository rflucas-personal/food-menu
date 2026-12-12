# Estudo de densidade e sobriedade — Food Menu

**Status:** proposta (não implementada no app). Protótipo navegável em `estudo/densidade.html`.
**Data:** 2026-12-11
**Escopo:** telas de planejamento (`index.html`) e, por consequência, a linguagem visual compartilhada com `recipes.html`. Impressão/PDF (`print.html`) fica fora do redesenho: consome os mesmos dados e mantém a hierarquia atual.

---

## 1. Resumo executivo

O app atual é claro e acolhedor, mas **gasta a primeira tela em explicação, não em trabalho**. No mobile, a primeira receita só aparece depois de **1.350 px** (1,6 telas). No desktop, o construtor de refeições começa **abaixo da dobra** e cada linha da tabela tem **81 px** — só 4,4 das 64 receitas ficam visíveis.

A proposta é o **Ledger compacto**: mesma identidade “caderno de cozinha”, porém organizada como uma **ferramenta de operação** — três painéis independentes no desktop, duas abas no mobile, linhas de 36–52 px, números tabulares e uma única cor de ação. O protótipo entrega, na mesma tela de 1280×800, **14 receitas + 6 refeições + a refeição em edição**; no mobile 390×844, **9 receitas** já na primeira tela, com alvos de toque de 44 px.

| Métrica | Hoje | Proposta |
|---|---:|---:|
| Mobile: altura até a primeira receita | 1.350 px | **281 px** (−79%) |
| Mobile: linhas de receita visíveis de imediato | 0 | **9** |
| Desktop: construtor visível sem rolar | não | **sim** |
| Desktop: linhas de receita visíveis | 4,4 | **14** |
| Altura da linha de receita (desktop) | 81 px | **36 px** (44 px confortável) |
| Altura da linha de receita (mobile) | 81 px | **61 px** (toque 44 px) |
| Rolagem horizontal | zero | zero |

---

## 2. Diagnóstico medido

Medições feitas com Playwright no app atual, com as 64 receitas carregadas.

### Mobile 390×844

| Elemento | Altura |
|---|---:|
| Cabeçalho (h1 40 px + parágrafo + 3 cartões de passo + botão) | 480 px |
| Painel “Pessoas” (lista + progresso + dicas) | 684 px |
| **Total antes do construtor** | **1.350 px** |
| Página inteira (sem refeições) | 2.682 px |

### Desktop 1280×800

| Elemento | Altura |
|---|---:|
| Cabeçalho | 266 px |
| Painel “Pessoas” | 540 px |
| Início do construtor | y = 943 px (fora da tela) |
| Linha da tabela de receitas | 81 px (4,4 visíveis) |
| Página inteira | 1.883 px |

### Causas

1. **Prosa e cartões de passo** ocupam o topo; o fluxo de 3 passos já é óbvio pelo próprio construtor.
2. **Tudo é cartão**: padding 24 px, raio 12–16 px, sombra, borda e `gap` 24 px repetidos em cada bloco.
3. **Pessoas e progresso** têm altura de formulário, mas são contexto, não a tarefa.
4. **Linhas de tabela altas**: título + tags + tipo + botão de 44 px em cada linha.
5. **Desktop com 1 coluna de trabalho**: 1200 px de largura usados como duas colunas de 570 px, sem painel persistente de contexto.
6. **Mobile empilhado**: tudo (cabeçalho, pessoas, construtor, resumo) vira uma página longa; nenhuma ação fica à mão.

---

## 3. Direções consideradas

| Direção | Ideia | Prós | Contras |
|---|---|---|---|
| **A. Ledger compacto** ✅ | 3 painéis fixos no desktop; 2 abas + barra inferior no mobile; linhas densas | ganho máximo de informação; contexto sempre visível; mantém a identidade | exige reestruturar `index.html`/`script.js`; rolagem interna por painel |
| B. Command palette | busca central, teclado primeiro, lista única | excelente para usuário avançado | ruim no toque; esconde o cardápio; pouco ganho de leitura |
| C. Documento contínuo | uma folha com toolbar fixa e blocos colapsáveis | menor risco de implementação | ganho de densidade pequeno; volta ao problema atual no mobile |

**Recomendação: A.** É a única que ataca a causa (layout), não só o acabamento.

---

## 4. Estrutura proposta

### Desktop (≥ 1024 px)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Food Menu   Planejar  Receitas                    [Compacto] [Imprimir] [Salvar] │ 52
├──────────────────────────────────────────────────────────────────────────────┤
│ 3 pessoas · 6 refeições · 5 alocadas  ▓▓▓▓▓▓▓░░  Editar pessoas             │ 38
├───────────────┬──────────────────────────────────┬───────────────────────────┤
│ Cardápio 5/6  │ Buscar receita…   [Todos][Prot]… │ Almoço            ›       │
│ Pessoas ▸     │ ──────────────────────────────── │ Pessoa [Ana]  k [1]       │
│ Ana 2/2       │ Receita        Tipo      1 porção│ ───────────────────────── │
│ ▸ Almoço   3  │ Frango empanado  Proteína  260 g⊕│ Frango empanado 260g 1,0p │
│   Jantar   2  │ Arroz integral   Acomp.    160 g✓│ Arroz integral  160g 1,0p │
│ Bruno 2/2     │ Feijão preto     Acomp.    200 g⊕│ Brócolis        120g 1,0p │
│ ...           │ ...                              │ ───────────────────────── │
│ + Nova refeição│ 14 receitas · 14 exibidas       │ 540 g total   3,0 porções │
└───────────────┴──────────────────────────────────┴───────────────────────────┘
      268 px                  flexível                        384 px
```

- Cada painel rola **independentemente**; a página não rola.
- O painel direito é o **inspetor da refeição selecionada** (nome, pessoa, k, gramas, totais).
- O trilho esquerdo é o **índice do cardápio** por pessoa.
- O centro é o **catálogo**, sempre visível enquanto se edita.

### Mobile (< 1024 px)

```
┌──────────────────────────────┐
│ Food Menu        [Salvar]    │ 52
├──────────────────────────────┤
│ 6 refeições · 5 alocadas ▓▓░ │ 38
├──────────────────────────────┤
│    Receitas  │  Cardápio 5   │ 44
├──────────────────────────────┤
│ ▎Adicionando a Almoço · Ana  Trocar │ 44
├──────────────────────────────┤
│ Buscar receita…              │ 44
│ [Todos][Proteína][Acomp.][Compl.]   │ 34
├──────────────────────────────┤
│ Frango empanado       260 g  ✓│ 61
│ ● Proteína                    │
│ Arroz integral        160 g  ⊕│
│ ● Acompanhamento              │
│ … 9 linhas visíveis …         │
├──────────────────────────────┤
│ [Imprimir]  [Salvar cardápio] │ 61
└──────────────────────────────┘
```

- **Receitas** e **Cardápio** são abas; nunca empilhados.
- A barra “Adicionando a …” mostra o alvo e leva ao cardápio.
- No cardápio, cada refeição é um **acordeão** com as mesmas linhas de gramas do inspetor.
- A barra inferior é fixa e só aparece no cardápio; na aba Receitas o salvamento fica no topo.

---

## 5. Tokens propostos

A identidade “The Warm Kitchen Ledger” permanece; o que muda é **saturação, raio, sombra e escala**.

### Cor

| Token | Hoje | Proposta | Motivo |
|---|---|---|---|
| `surface` | `#FFF8EF` | `#F6F3EE` | menos amarelo, mais papel |
| `surface-card` | `#FFFDF8` | `#FFFFFF` | separação por borda, não por tom |
| `surface-muted` | `#F4EADB` | `#EFEAE1` | neutro |
| `on-surface` | `#1F2933` | `#1A1E22` | mais contraste |
| `on-surface-muted` | `#5D6673` | `#5C646C` | 5,4:1 sobre `surface` |
| `border` | `#D8C9B6` | `#DED7CB` | 1 px discreto |
| `border-strong` | `#8F7C65` | `#B7AA97` | hierarquia sem peso |
| `primary` | `#B84A28` | `#A8431F` | terracota mais fundo; 6,0:1 |
| `accent-surface` | `#FFE7D9` | `#F7E6DD` | só alvo/“já adicionado” |

Permanecem: verde de sucesso, âmbar de aviso, vermelho de perigo e as três cores semânticas de tipo. **Status nunca só por cor** — sempre ponto + rótulo textual.

### Tipo

| Papel | Hoje | Proposta |
|---|---|---|
| Título da página | 2,5 rem / 700 | **1,5 rem / 700** (mobile 1,25) |
| Rótulo de painel | 1,5 rem | **0,8125 rem / 700** |
| Nome de refeição (inspetor) | 1,25 rem | **1 rem / 700** |
| Corpo / linha | 1 rem | **0,875 rem** |
| Metadado | 0,875 rem | **0,75 rem** (mínimo 12 px) |
| Números | proporcional | **tabular-nums** |

Fonte mantida: **Atkinson Hyperlegible** (acessibilidade e legibilidade em cozinha). Sem fonte mono.

### Espaço, raio e elevação

- Espaçamento interno de painel: `12 px`; entre grupos: `8–12 px` (era 16–24).
- Raio: `6 px` em controles, `8 px` em cartões (era 8/12/16).
- **Sombra de cartão removida**; hierarquia por borda de 1 px e fundo. A única sombra é a do menu/overlay.
- Botão/entrada: altura `32 px` com ponteiro fino, `44 px` em toque; botão-ícone `32 px` com área de toque estendida, `44 px` em toque.

---

## 6. Componentes

### Barra superior (52 px)
Marca + navegação + ações globais. Uma única ação primária: **Salvar cardápio**. “Compacto/Confortável” é preferência local (não é dado do cardápio).

### Faixa de contexto (38 px)
`3 pessoas · 6 refeições · 5 alocadas` + barra fina + **Editar pessoas**. Substitui o painel “Pessoas” aberto por um `<details>` no trilho. Over-alocação continua **avisando, não bloqueando**.

### Catálogo
- Busca + filtros em uma linha; no mobile, rótulos curtos (`Acomp.`, `Compl.`) com `aria-label` completo.
- Linha: título (1 linha, `title` para o completo) · tipo (ponto + rótulo) · `1 porção` à direita · `+`.
- “Já adicionado” = fundo levíssimo + ícone de check + `aria-pressed="true"`.
- Cabeçalho fixo e rodapé com contagem; rolagem só no corpo.

### Inspetor da refeição
Nome editável inline, pessoa, `k`, e as receitas com `gramas por refeição`. Cada linha mostra `W · porções · g/porção` e o resultado `(g × k) / W` em porções. Totais no rodapé. Ações: **Duplicar refeição** e **Remover** (texto de perigo). Não há “Salvar” local: a edição é viva; o salvamento é global.

### Mobile
- Abas `Receitas`/`Cardápio`; alvo atual sempre visível na faixa “Adicionando a…”.
- Refeição em acordeão: toque abre as gramas no lugar, sem trocar de tela.
- `+` de 44 px; entradas de gramas de 44 px; barra inferior fixa.

---

## 7. Densidade sem perder acessibilidade

| Situação | Linha | Controle | Regra |
|---|---:|---:|---|
| Desktop, ponteiro fino | 36 px | 32 px | compacto; área de toque ampliada por padding |
| Desktop, “Confortável” | 44 px | 36 px | preferência do usuário |
| Toque / mobile | 52–61 px | **44 px** | mínimo de toque preservado |

- **Contraste:** texto principal ~15:1; secundário 5,4:1; primário 6,0:1.
- **Foco:** anel azul de 2 px + offset, inclusive em campos que removem o contorno padrão.
- **Sem overflow horizontal:** filtros mobile somam 285 px em 370 px disponíveis; nada de rolagem lateral.
- **Movimento:** só transições de 120–150 ms em cor/fundo; `prefers-reduced-motion` zera tudo.
- **Teclado:** `/` foca a busca, `n` cria refeição, `Esc` sai do campo; a barra inferior e os acordeões são botões nativos.
- **Leitor de tela:** `aria-pressed` no `+`, `aria-current` na refeição, `aria-expanded` no acordeão, `aria-live` para adição/remoção e `role="progressbar"` no progresso.

---

## 8. O que muda no código (plano incremental)

Nada em `menu-core.js` muda: o núcleo puro (`consolidateIngredients`, `escala`, `porcoesGeradas`, etc.) continua sendo a fonte de verdade. `print.html`, `print-render.js` e `print-source.js` não são tocados.

1. **Tokens e componentes** (`static/style.css`)
   - Adicionar as variáveis de densidade (`--row`, `--ctl`) e os componentes `.appbar`, `.contextbar`, `.rail`, `.catalog`, `.inspector`, `.mobile-tabs`, `.target-bar`, `.bottom-bar`.
   - Manter as classes antigas durante a transição para não quebrar `recipes.html` e o print.
2. **Estrutura desktop** (`static/index.html` + `script.js`)
   - Envolver o conteúdo em `.workspace` de 3 painéis; mover “Pessoas” para `<details>`; transformar o resumo em inspetor da refeição selecionada.
   - Reaproveitar `renderMeals`/`renderMealList` existentes, mudando apenas o contêiner e a marcação da linha.
3. **Mobile**
   - Abas e acordeão; reaproveitar o markup de `.assignment` no inline (mesmos handlers de gramas).
4. **Testes**
   - Unitários de densidade não fazem sentido; testar o que é regra: `filterRecipes`, `setMealRecipeGrams`, `renameMeal`, `addRecipeToMeal` (já cobertos em `tests-js/usability.test.js`).
   - Visual: Playwright em `390×844` e `1280×800`, zero erro de console, zero overflow, foco visível, `prefers-reduced-motion`, e uma impressão de conferência.
5. **`DESIGN.md`**
   - Só depois da aprovação: atualizar tokens/typography/layout para a versão compacta. O documento atual continua sendo a verdade até lá.

### Riscos

| Risco | Mitigação |
|---|---|
| Rolagem aninhada no mobile | uma única área rolável por aba; barra inferior fora do scroll |
| Perder o contexto do alvo no mobile | faixa “Adicionando a…” sempre visível |
| `recipes.html` quebrar com os novos tokens | migração aditiva; classes antigas preservadas |
| Print afetado | não alterar `print.html`/`print-render.js`; validar `@media print` |
| Densidade demais para toque | `@media (pointer: coarse)` e mobile forçam 44 px |

---

## 9. Skill/plugin recomendado para este tipo de estudo

| Skill | Papel neste estudo | Veredito |
|---|---|---|
| **`@ui-ux-pro-max`** | dial de densidade 9/10, estilo *Minimalism & Swiss*, regras de tabela/scroll/44 px | **usar** — foi a base dos números de densidade |
| **`@impeccable`** | fluxo de redesenho (`shape`, `critique`, `polish`), detector mecânico, verificação visual | **usar** — é o mais adequado para conduzir o redesenho ponta a ponta |
| **`@frontend-design`** | direção visual, tipografia e contenção cromática | complementar |
| **`@web-design-guidelines`** | auditoria final de acessibilidade/UX | complementar, na etapa de revisão |
| **`@pdf`** | conferência do PDF/print | só na etapa de impressão |

Observações honestas:

- O `@ui-ux-pro-max` sugeriu um padrão “Enterprise Gateway” e uma paleta azul, **fora do contexto**. Aproveitei o que era útil (densidade, Swiss/minimal, regras de tabela e toque) e **descartei a paleta**, porque `DESIGN.md` é a fonte de verdade e a identidade quente é intencional.
- O `@impeccable` exige `PRODUCT.md` para um redesenho completo. Como o projeto ainda não tem esse arquivo, o estudo foi conduzido como intervenção escopada sobre o código existente. Antes de implementar, vale rodar `/impeccable init` para registrar produto, público e critérios de sucesso — isso evita que a próxima iteração rediscuta o que já foi decidido.

**Combinação recomendada:** `@impeccable` para conduzir (init → shape → implementação → critique/polish) + `@ui-ux-pro-max` para calibrar densidade e checar regras + `@web-design-guidelines` no portão final.

---

## 10. Próximo passo

O protótipo está em `estudo/densidade.html` e não é publicado pelo GitHub Pages (o deploy usa `static/`).

Decisão necessária:

1. **Aprovar a direção A** e implementar no app real de forma incremental (tokens → desktop → mobile), mantendo o print intacto; ou
2. **Ajustar antes**: paleta mais/menos quente, linhas ainda mais densas, outra organização de painéis; ou
3. **Manter só como estudo** e não tocar no app.

Se a direção for aprovada, o primeiro incremento seguro é só de tokens + barra superior + linhas da tabela: já reduz a altura da linha de 81 px para 36–44 px sem mexer na estrutura de 3 painéis.
