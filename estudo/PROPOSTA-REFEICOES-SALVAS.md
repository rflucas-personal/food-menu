# Refeições salvas — estudo de produto e experiência

**Status:** proposta (não implementada no app).
**Data:** 2026-12-11
**Escopo:** planejador (`static/index.html` + `static/script.js` + `static/app.css`). O gerenciador de receitas, o schema v3 do cardápio e a impressão/PDF (`print.html`, `print-render.js`, `print-source.js`) ficam fora do incremento.

---

## Resposta curta

Hoje uma refeição só existe dentro do planejamento atual. **Duplicar refeição** repete no mesmo cardápio, mas não sobrevive a um recomeço nem permite reconstruir um “almoço de domingo” em outro planejamento.

A proposta é uma **refeição salva**: um retrato nomeado de **receitas + gramas por refeição**, guardado no navegador e reaplicável como uma nova refeição em qualquer cardápio. Pessoa e `k` **não** fazem parte do retrato: são decisões do cardápio e continuam sendo escolhidas na hora de usar.

O encaixe é pequeno e conservador:

- **Salvar:** ação secundária no inspetor (desktop) e no rodapé do acordeão (mobile), com um diálogo curto para confirmar o nome.
- **Reutilizar:** botão no trilho que abre um modal com a lista de refeições salvas; escolher a pessoa de destino e tocar em **Adicionar**.
- **Persistência:** `localStorage` (`food-menu:refeicoes-salvas`), no mesmo padrão de `food-menu:pessoas` e `food-menu:density`.
- **Nada muda** no schema v3, no `menu-core` de cálculo, no print ou no fluxo de receitas.

Custo de interação: **1 clique + 1 confirmação** para salvar; **2 cliques** para reutilizar. Nenhuma tela nova, nenhuma rota nova, nenhuma chamada de rede.

---

## 1. O problema, em termos de uso

| Situação real | Hoje | Com refeições salvas |
|---|---|---|
| Montar “Almoço de domingo” de novo na semana seguinte | Escolher receita por receita e reajustar gramas | Abrir **Reutilizar refeição** → **Adicionar** |
| Repetir a mesma refeição para outra pessoa | Duplicar e trocar a pessoa, uma a uma | Reutilizar direto na pessoa de destino |
| Manter uma refeição boa enquanto testa outro cardápio | Anotar fora do app | Salvar e reaplicar quando quiser |
| Começar um planejamento depois de recarregar a página | Recomeçar do zero | A biblioteca continua disponível |

O planejador não persiste o cardápio em edição; ele só grava o último cardápio gerado. Isso torna a biblioteca de refeições o primeiro artefato persistente de **montagem** do app — e o que mais reduz retrabalho.

---

## 2. O que é (e o que não é) uma refeição salva

**Modelo mental:** uma refeição salva é uma **ficha de montagem reutilizável**, não um cardápio e não uma receita.

| Entra no retrato | Fica de fora | Motivo |
|---|---|---|
| `nome` | `refeicao_id` | O id é da instância no cardápio; a cópia recebe um novo |
| `receitas[].file_id` | `pessoa_id` | A mesma refeição pode ser da Ana ou do Bruno |
| `receitas[].gramas_por_refeicao` | `repeticoes` (`k`) | `k` é uma decisão de planejamento; ao reutilizar, entra `k = 1` |
| `template_id`, `criado_em`, `atualizado_em` | cardápio, pessoas, resumo | A biblioteca é independente do cardápio |

### Por que gramas absolutas, e não “porções” ou multiplicador

O app já pensa em **gramas por refeição**: é o valor que a pessoa edita, que entra em `(g × k) / W` e que aparece no inspetor. Salvar `250 g` preserva a intenção (“quero 250 g de frango nesta refeição”) mesmo se o peso cozido `W` da receita for recalibrado depois. As porções continuam sendo **calculadas na hora**, com a receita atual.

- Receita recalibrada: as gramas permanecem; as porções geradas mudam. É o comportamento previsível e determinístico.
- Receita com `a gosto`: `0` + `a gosto` continua sem escalar, como hoje.
- Receita removida do repositório: a ficha mantém o `file_id`; ao aplicar, a receita indisponível é **ignorada com aviso**, sem criar linha vazia.

### O nome é a identidade

O nome que a pessoa já deu à refeição (“Almoço de domingo”, “Jantar leve”) é o nome da ficha. O diálogo de salvar parte desse nome, permite ajustá-lo e usa **nome normalizado (caixa/acento)** para detectar colisão. Não há nomes duplicados na biblioteca; salvar de novo com o mesmo nome **substitui** a ficha, com aviso explícito.

---

## 3. Decisões de experiência

### 3.1 Salvar é um ato deliberado, não um autosave

**Recomendado:** diálogo curto com o nome preenchido e o resumo da refeição.

Alternativa descartada: salvar direto com o nome atual, em um clique. É mais rápido, mas produz fichas “Refeição 1”, não dá chance de nomear e torna a colisão um evento silencioso. Como salvar é pouco frequente, o clique extra compra clareza.

### 3.2 Reutilizar **adiciona**, não substitui

O botão da lista é **Adicionar**. A ficha é copiada para uma nova refeição, com novo `refeicao_id`, no grupo da pessoa escolhida. A refeição atual do cardápio não é alterada. Isso evita perda de trabalho e mantém a operação reversível (basta remover a refeição).

### 3.3 Pessoa é escolhida no momento do uso

A biblioteca é global, mas o destino não é. O modal mostra **“Adicionar ao cardápio de [pessoa]”**, com a pessoa da refeição selecionada como padrão. Trocar no seletor é suficiente; não é preciso selecionar uma refeição daquela pessoa antes.

### 3.4 `k` volta a 1

A ficha guarda a composição, não a repetição. Ao aplicar, `k = 1`; se a pessoa quiser repetir, ajusta no inspetor/acordeão como já faz hoje. Isso evita que uma ficha criada para “2 jantares” infle o novo cardápio sem intenção.

### 3.5 Nada acontece escondido

- Colisão de nome: aviso no próprio diálogo e botão **Substituir**.
- Receitas ausentes ao aplicar: aviso “1 receita indisponível foi ignorada” e a refeição é criada só com as válidas.
- Nenhuma receita válida: **não cria refeição**; mostra o motivo.
- Remoção de ficha: **Desfazer** no toast (ou confirmação em linha, se o toast com ação não entrar no MVP).
- Falha de `localStorage`: aviso “não foi possível salvar neste navegador”; a biblioteca continua em memória na sessão.

### 3.6 A biblioteca é um modal, não uma terceira aba

O fluxo de 3 passos continua: **selecionar → revisar → exportar**. A biblioteca é uma ação de apoio ao passo 1. Uma terceira aba competiria com `Receitas`/`Cardápio`, quebraria o modelo de duas abas no mobile e sugeriria uma navegação que não existe.

---

## 4. Onde entra na interface

### Desktop (≥ 1024 px)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Food Menu   Planejar  Receitas                    [Compacto] [Imprimir] [Salvar] │
├──────────────────────────────────────────────────────────────────────────────┤
│ 3 pessoas · 6 refeições · 5 alocadas  ▓▓▓▓▓▓▓░░  Editar pessoas             │
├───────────────┬──────────────────────────────────┬───────────────────────────┤
│ Cardápio 5/6  │ Buscar receita…   [Todos][Prot]… │ Almoço de domingo         │
│ Pessoas ▸     │ ──────────────────────────────── │ Pessoa [Ana]  k [1]       │
│ Ana 2/2       │ Receita        Tipo      1 porção│ ───────────────────────── │
│ ▸ Almoço   3  │ Frango empanado  Proteína  260 g⊕│ Frango empanado 260g 1,0p │
│   Jantar   2  │ Arroz integral   Acomp.    160 g✓│ Arroz integral  160g 1,0p │
│ Bruno 2/2     │ Feijão preto     Acomp.    200 g⊕│ Brócolis        120g 1,0p │
│ ...           │ ...                              │ ───────────────────────── │
│               │                                  │ 540 g total  3,0 porções   │
│ + Nova refeição                                  │ [Salvar refeição]          │
│ ↺ Reutilizar refeição                            │ [Duplicar]     [Remover]   │
└───────────────┴──────────────────────────────────┴───────────────────────────┘
```

- **Salvar refeição** entra no rodapé do inspetor, como ação secundária (ícone de bookmark, sem cor de destaque). A ação primária da tela continua sendo **Salvar cardápio**.
- **Reutilizar refeição** entra abaixo de **+ Nova refeição**, no fim do trilho. É uma ação de montagem, no lugar onde se criam refeições.
- No inspetor, a ordem sugerida é: `Salvar refeição` · `Duplicar refeição` · `Remover`. Em 340 px (tablet), os três podem quebrar em duas linhas; `Salvar` fica na primeira.

### Mobile (< 1024 px)

```
┌──────────────────────────────┐
│ Food Menu        [Salvar]    │ 52
├──────────────────────────────┤
│ 6 refeições · 5 alocadas ▓▓░ │ 38
├──────────────────────────────┤
│    Receitas  │  Cardápio 5   │ 44
├──────────────────────────────┤
│ Almoço de domingo        ×1  │ 56
│ 3 receitas · 540 g           │
│ ┌──────────────────────────┐ │
│ │ Frango empanado    260 g │ │
│ │ Arroz integral     160 g │ │
│ │ Brócolis           120 g │ │
│ │ 540 g total · 3,0 porções│ │
│ │ [Salvar refeição]        │ │
│ └──────────────────────────┘ │
│ ...                          │
│ + Nova refeição              │ 44
│ ↺ Reutilizar refeição        │ 44
├──────────────────────────────┤
│ [Imprimir]  [Salvar cardápio]│ 61
└──────────────────────────────┘
```

- O inspetor não aparece no mobile; por isso **Salvar refeição** precisa estar no rodapé do acordeão.
- **Reutilizar refeição** fica no trilho, com alvo de 44 px, acima da barra inferior.
- O modal de reutilização vira uma folha inferior (mesma linguagem do modal atual, ancorada embaixo), com `max-height: 85dvh`, `safe-area-inset-bottom` e lista rolável. O diálogo de salvar também sobe de baixo, com o campo já focado.
- Observação fora do escopo: o acordeão mobile hoje não expõe **Duplicar** nem **Remover** (o inspetor fica oculto). O rodapé de ações do acordeão é o lugar natural para, no futuro, agrupar `Salvar` / `Duplicar` / `Remover`; este incremento adiciona só **Salvar refeição** para não misturar correções.

### O que evitar

| Anti-padrão | Por quê |
|---|---|
| Terceira aba “Refeições salvas” | Quebra as 2 abas e transforma apoio em navegação |
| Guardar dentro de “Meus cardápios” | Mistura exportação de cardápio com biblioteca de montagem |
| Menu “⋯” no inspetor | Ação escondida; má descoberta no toque |
| Salvar automaticamente a cada edição | Cria fichas sem intenção e nomes genéricos |
| “Salvar refeição” dentro de “Salvar cardápio” | São escopos diferentes: cardápio ≠ ficha reutilizável |
| Renomear a refeição ao aplicar | A pessoa pode querer “Almoço” em várias pessoas |

---

## 5. Fluxos

### 5.1 Salvar uma refeição

1. A pessoa seleciona uma refeição com pelo menos uma receita.
2. Toca em **Salvar refeição** (inspetor no desktop; rodapé do acordeão no mobile).
3. Abre o diálogo **Salvar refeição**:
   - resumo: `3 receitas · 540 g · 3,0 porções`;
   - campo **Nome** preenchido com o nome atual, texto selecionado;
   - ajuda: “Fica disponível em Refeições salvas neste navegador.”
4. Se o nome já existe, aparece o aviso e o botão principal muda para **Substituir**.
5. Confirmar → ficha criada/atualizada, toast e foco de volta ao botão de origem.
6. A refeição no cardápio **não muda** (o nome do diálogo é o nome da ficha; para renomear a refeição, o campo do inspetor continua sendo o lugar).

> Decisão de detalhe: o nome editado no diálogo **não renomeia** a refeição atual. Isso evita um efeito colateral silencioso. Se a pessoa quiser o mesmo nome nos dois lugares, edita o nome da refeição antes; o diálogo já vem preenchido com ele.

**Estados do diálogo**

| Estado | Comportamento |
|---|---|
| Refeição sem receitas | Botão de salvar desabilitado com título “Adicione receitas para salvar” |
| Nome vazio | Botão principal desabilitado |
| Nome novo | Botão **Salvar refeição** |
| Nome existente | Aviso + botão **Substituir refeição** |
| Receita indisponível na refeição | Aviso discreto; salva mesmo assim, com o `file_id` preservado |
| `localStorage` cheio/indisponível | Toast de erro; ficha permanece em memória |

### 5.2 Reutilizar uma refeição

1. Toca em **Reutilizar refeição** no trilho.
2. Abre o modal **Refeições salvas**:
   - topo: **“Adicionar ao cardápio de [Ana ▾]”**;
   - lista ordenada por `atualizado_em` (mais recente primeiro);
   - cada linha: nome, `3 receitas · 540 g · 3,0 porções`, **Adicionar**, remover.
3. Escolhe a pessoa de destino, se necessário.
4. Toca em **Adicionar**.
5. A refeição é criada no grupo daquela pessoa, com novo id, `k = 1`; vira a refeição selecionada. No mobile, a aba **Cardápio** abre e o acordeão da nova refeição fica expandido.
6. Toast: “Refeição adicionada ao cardápio de Ana.” A biblioteca permanece aberta? **Não**: fecha e leva o foco à nova refeição (ou ao botão **Reutilizar refeição**, se a refeição não puder ser criada), para não prender a pessoa em um modal após a ação.

**Estado vazio**

> **Nenhuma refeição salva ainda.**
> Monte uma refeição no cardápio e use **Salvar refeição** para reutilizá-la depois.
> [Salvar refeição atual] (se houver refeição com receitas)

**Muitas fichas**

A busca aparece a partir de 8 fichas. Filtra por nome (caixa/acento-insensível), no mesmo padrão de `filterRecipes`. Com poucas fichas, a lista fica limpa e sem campo extra.

### 5.3 Atualizar uma ficha

Salvar com o mesmo nome normalizado → aviso no diálogo → **Substituir** mantém o `template_id`, atualiza composição/gramas e `atualizado_em`. Nenhuma refeição já adicionada ao cardápio é alterada; a ficha é uma cópia, não um vínculo.

### 5.4 Remover uma ficha

Ícone de lixeira na linha, com `aria-label` “Remover refeição salva Almoço de domingo”. **Recomendado:** remover na hora e mostrar toast com **Desfazer** por 5 s. Se o toast com ação não entrar no MVP, a linha pede confirmação em dois toques (“Remover?” / “Cancelar”). Nenhuma refeição do cardápio é afetada.

### 5.5 Erros e limites

| Situação | Resposta |
|---|---|
| Nenhuma receita válida ao aplicar | “Não foi possível adicionar: as receitas desta ficha não estão disponíveis.” Nada é criado |
| Algumas receitas ausentes | Cria com as válidas + toast “1 receita indisponível foi ignorada” |
| Nome só com espaços | Botão desabilitado; erro “Dê um nome à refeição” |
| Nome muito longo | `maxlength=60`; exibição com reticências e `title` |
| Duas abas abertas | Última gravação vence; opcional ouvir `storage` para atualizar a lista |
| Navegador privado / cota | Toast claro; nunca quebrar o planejador |

---

## 6. Especificação dos componentes

### 6.1 Diálogo “Salvar refeição”

```
┌────────────────────────────────────────────┐
│ Salvar refeição                       [×]  │
├────────────────────────────────────────────┤
│ 3 receitas · 540 g · 3,0 porções           │
│                                            │
│ Nome                                       │
│ [Almoço de domingo                      ]  │
│ Fica disponível em Refeições salvas neste  │
│ navegador.                                 │
│                                            │
│ Já existe uma refeição salva com este nome.│
│ Salvar vai substituí-la.                   │
│                                            │
│                     [Cancelar] [Salvar]    │
└────────────────────────────────────────────┘
```

- Largura `420 px` no desktop; no mobile, folha inferior com largura total.
- Campo com `label` visível, `maxlength=60`, `autocomplete="off"`, foco e texto selecionado ao abrir.
- Resumo em faixa `--muted`, números tabulares.
- Aviso de colisão em `--warn` + texto; nunca só cor.
- Botão principal `--accent`; **Cancelar** fantasma.
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` no título, `aria-describedby` na ajuda/erro.
- `Esc` fecha; foco preso; foco devolvido ao botão que abriu.

### 6.2 Modal “Refeições salvas”

```
┌────────────────────────────────────────────────────┐
│ Refeições salvas                              [×]  │
│ Adicionar ao cardápio de [Ana ▾]                   │
├────────────────────────────────────────────────────┤
│ [Buscar refeição salva…]            (a partir de 8)│
│ ────────────────────────────────────────────────── │
│ Almoço de domingo                     [Adicionar]  │
│ 3 receitas · 540 g · 3,0 porções            [🗑]   │
│ ────────────────────────────────────────────────── │
│ Jantar leve                           [Adicionar]  │
│ 2 receitas · 380 g · 2,1 porções            [🗑]   │
│ ────────────────────────────────────────────────── │
│ ...                                                │
├────────────────────────────────────────────────────┤
│ [Exportar] [Importar]                     [Fechar] │
└────────────────────────────────────────────────────┘
```

- Herda a casca do modal atual (`.modal`, `.modal-content`, `.modal-header`, `.modal-body`).
- Lista com rolagem própria; cabeçalho e rodapé fixos.
- Linha desktop `56 px`; mobile `64 px`. **Adicionar** `32 px` no desktop e `44 px` no toque; lixeira idem.
- Nome em uma linha com reticências no desktop; até 2 linhas no mobile.
- Metadados em `12 px` `--ink-2`, números tabulares.
- **Adicionar** é fantasma com ícone de mais; não é a ação primária global, então não usa `--accent` cheio. No hover/foco, fundo `--muted`.
- O seletor de pessoa é um `select` nativo com `label` visível (“Adicionar ao cardápio de”). No mobile, altura 44 px.
- **Exportar/Importar** ficam no rodapé, como ações secundárias; se não entrarem no MVP, o rodapé mostra só **Fechar**.

### 6.3 Botões de entrada

| Local | Rótulo | Ícone | Estilo |
|---|---|---|---|
| Inspetor (desktop) | **Salvar refeição** | bookmark | `.btn.ghost` |
| Acordeão (mobile) | **Salvar refeição** | bookmark | `.btn.ghost`, 44 px |
| Trilho | **Reutilizar refeição** | arquivo/retorno | `.btn.ghost`, 44 px no mobile |

- Sem emoji; SVG inline no sprite existente (`i-bookmark`, `i-archive`).
- `aria-label` completo quando o texto for abreviado.
- Não adicionar atalho global novo no MVP (`/` e `n` continuam sendo o mapa de teclado). O diálogo responde a `Esc`.

### 6.4 Cores e tipografia

Nenhum token novo. Reutilizar:

- superfície do modal: `--panel`;
- borda: `--line`;
- texto secundário: `--ink-2`;
- aviso: `--warn`;
- perigo: `--danger`;
- primário: `--accent`;
- raio: `--radius` (6 px), consistente com o app;
- tipografia: Atkinson Hyperlegible, base 14 px desktop / 15 px mobile, nada abaixo de 12 px.

---

## 7. Modelo de dados e API pura

### 7.1 Chave e formato

Chave: **`food-menu:refeicoes-salvas`**

```json
{
  "versao": 1,
  "refeicoes": [
    {
      "template_id": "tpl_7f3a1c2b9d4e5f60",
      "nome": "Almoço de domingo",
      "receitas": [
        { "file_id": "frango-assado.json", "gramas_por_refeicao": 240 },
        { "file_id": "arroz-integral.json", "gramas_por_refeicao": 160 }
      ],
      "criado_em": "2026-12-11T14:02:11.000Z",
      "atualizado_em": "2026-12-11T14:02:11.000Z"
    }
  ]
}
```

Regras de normalização:

- `versao === 1`; versão desconhecida é ignorada (não sobrescrever dados).
- `nome`: `trim`, obrigatório, máximo 60 caracteres.
- `receitas`: array; cada item exige `file_id` string e `gramas_por_refeicao` finito `>= 0`; duplicatas de `file_id` são reduzidas à primeira.
- `template_id`: gerado se ausente (`uid('tpl')`).
- Timestamps ISO opcionais; a normalização recebe o instante (`now`) por parâmetro para continuar determinística nos testes.
- JSON inválido → biblioteca vazia + aviso no console; nunca derrubar a tela.

### 7.2 Funções puras (novas em `static/menu-core.js`)

```js
createMealTemplate(meal, now)          // {template_id, nome, receitas, criado_em, atualizado_em}
normalizeMealTemplate(t, now)          // valida e devolve o formato canônico
mealTemplateKey(nome)                  // nome normalizado (caixa/acento)
findMealTemplate(list, nome)           // por nome normalizado
upsertMealTemplate(list, template)     // por template_id; devolve nova lista
removeMealTemplate(list, id)           // devolve nova lista
filterMealTemplates(list, query)       // busca por nome
applyMealTemplate(template, opts)      // {refeicao_id, nome, pessoa_id, repeticoes:1, receitas}
resolveMealTemplate(template, resolveRecipe, k)
                                       // {receitas, ausentes, gramas, porcoes} com k padrão 1
```

`applyMealTemplate` **não** resolve receitas e **não** valida o catálogo: só copia a composição e gera um novo `refeicao_id`. `resolveMealTemplate` é quem separa `receitas` válidas de `ausentes`, usando o `resolveRecipe` injetado — mesmo padrão determinístico de `buildCardapioV3`.

### 7.3 Testes (TDD antes do código)

`tests-js/meal-templates.test.js`:

1. `createMealTemplate` ignora pessoa e `k`.
2. Copia `file_id` e gramas, sem mutar a refeição original.
3. `normalizeMealTemplate` rejeita nome vazio e gramas negativas.
4. Deduplica `file_id` repetido.
5. `mealTemplateKey` ignora caixa e acento.
6. `findMealTemplate` acha “almoço” para “Almoço”.
7. `upsertMealTemplate` substitui pelo `template_id` e preserva `criado_em`.
8. `removeMealTemplate` não muta a lista original.
9. `applyMealTemplate` gera novo `refeicao_id`, `k = 1`, pessoa de destino.
10. `resolveMealTemplate` separa ausentes e soma só as válidas.
11. Ficha sem receitas válidas → `receitas.length === 0` e `ausentes.length > 0`.
12. `filterMealTemplates` casa nome com acento/caixa e ignora espaços.

Testes de contrato em `tests-js/redesign.test.js` (ou novo arquivo de UI):

- `index.html` contém os botões e diálogos com `aria-modal`, `aria-labelledby` e `no-print`.
- CSS tem alvo de 44 px no mobile para as novas ações e nenhuma cor crua fora dos tokens.
- `print.html` continua sem `app.css` e sem os novos diálogos.

### 7.4 Integração no `script.js`

- Estado: `let mealTemplates = []`; `loadMealTemplates()` no `DOMContentLoaded`.
- Persistência: `saveMealTemplates()` com `try/catch`.
- Salvar: `openSaveMealDialog()` / `confirmSaveMeal()`.
- Reutilizar: `openSavedMeals()` / `applySavedMeal(id)`.
- Destino: `targetPessoaId` inicializado com a pessoa da refeição atual.
- Ao aplicar: usar o mesmo caminho de `addRefeicao` para estender `refeicoes_por_pessoa` e selecionar a nova refeição.
- `renderSavedMeals()` e `renderSavedMealRow()`; `renderAll()` não precisa re-renderizar a biblioteca se ela estiver fechada.
- Toasts e `live()` para anúncios.

---

## 8. Persistência: opções e recomendação

| Opção | Como | Prós | Contras | Veredito |
|---|---|---|---|---|
| **A. `localStorage`** | `food-menu:refeicoes-salvas` | zero backend; imediato; privado; mesmo padrão de pessoas/densidade | só neste navegador; some ao limpar dados; sem compartilhamento | **MVP** |
| **B. Arquivos no repositório** | `refeicoes/*.json` lidos via GitHub Raw, criados por Issue/Action | compartilhado e versionado; sobrevive a troca de dispositivo | latência; novo workflow; curadoria; não é edição instantânea | depois, se “casa toda” for requisito |
| **C. Exportar/importar JSON** | download/upload de `refeicoes-salvas.json` | portátil; backup; compartilha por arquivo | manual; precisa de validação | **fase 2** |

**Recomendação:** A no MVP, C na fase 2. B só se o uso real pedir uma biblioteca compartilhada da casa; nesse caso, o caminho seguro é o mesmo das receitas (Issue → Action → commit), nunca escrita direta do cliente no GitHub.

### O que “outro cardápio” significa aqui

- **Mesmo navegador, outro planejamento:** funciona no MVP. Recarregar a página, montar outra semana ou trocar as pessoas mantém a biblioteca.
- **Outro dispositivo/navegador:** não funciona no MVP; C resolve com exportar/importar.
- **Outro cardápio salvo:** a biblioteca é independente dos arquivos de cardápio; não é necessário abrir o JSON antigo para reaproveitar uma refeição.

---

## 9. Casos de borda

| Caso | Decisão |
|---|---|
| Refeição vazia | Não salva; botão desabilitado com explicação |
| Nome genérico “Refeição 1” | Permitido, mas o diálogo convida a nomear; não bloquear |
| Nome duplicado | Aviso; **Substituir** ou mudar o nome |
| Ficha com receita removida | Aplicar ignora a ausente e avisa |
| Ficha com todas as receitas removidas | Não cria refeição; explica |
| Receita com `W` recalculado | Gramas mantidas; porções recalculadas |
| Receita com `a gosto` | Mantém `0` + `a gosto`; não escala |
| Pessoa removida enquanto o modal está aberto | Atualiza o seletor; se o destino sumir, usa a primeira pessoa |
| Pessoa já no limite de refeições | Adiciona e estende `refeicoes_por_pessoa`, como **Nova refeição**; o aviso de over-alocação continua |
| Duas fichas com o mesmo nome por importação | Importação mantém a mais recente e informa quantas foram substituídas |
| `localStorage` cheio | Toast; mantém em memória; não perde o cardápio |
| Navegação com teclado | Foco preso no diálogo; `Esc`; retorno ao gatilho |
| `prefers-reduced-motion` | Sem animação de entrada/saída; só troca de estado |

---

## 10. Plano de implementação incremental

### Fase 1 — MVP (recomendada)

1. **Núcleo** (`static/menu-core.js`): funções puras + export no final do módulo.
2. **Testes** (`tests-js/meal-templates.test.js`): 12 casos acima; rodar em vermelho antes.
3. **Estado e persistência** (`static/script.js`): carregar/salvar, salvar ficha, aplicar ficha, remover.
4. **Estrutura** (`static/index.html`): dois diálogos, botões, sprite `i-bookmark` / `i-archive`; tudo `no-print` e `hidden` por padrão.
5. **Estilo** (`static/app.css`): lista, linhas, diálogo de salvar, folha inferior mobile, rodapé do acordeão, foco.
6. **Docs**: `DESIGN.md` (componentes e padrões), `AGENTS.md` (seção de usabilidade), `PRODUCT.md` (capacidade, depois de implementado).
7. **Validação**: `node --check`, `node --test`, `python3 -m unittest`, `validate_recipes.py`, Playwright.

### Fase 2 — portabilidade

- Exportar/importar `refeicoes-salvas.json` (schema `versao: 1`).
- Busca na biblioteca a partir de 8 fichas.
- Desfazer remoção no toast.
- Sincronização entre abas via evento `storage` (opcional).

### Fase 3 — biblioteca compartilhada (opcional)

- `refeicoes/` no repositório + workflow de Issue, se houver necessidade real de compartilhar entre dispositivos.
- Reaproveitar a validação e a UI; a leitura seria GitHub Raw, como as receitas.

### Arquivos tocados (MVP)

| Arquivo | Mudança |
|---|---|
| `static/menu-core.js` | funções puras de ficha |
| `static/script.js` | estado, persistência, diálogos, aplicar |
| `static/index.html` | botões, diálogos, símbolos SVG |
| `static/app.css` | componentes e responsivo |
| `tests-js/meal-templates.test.js` | novos testes |
| `tests-js/redesign.test.js` | contrato de UI/print |
| `DESIGN.md`, `AGENTS.md` | documentação |

**Não tocar:** `static/print.html`, `static/print-render.js`, `static/print-source.js`, `static/recipes.html`, `static/recipes.js`, schema v3, `app.py`.

---

## 11. Critérios de aceite

- [ ] Salvar “Almoço de domingo” com 3 receitas e gramas; recarregar a página; a ficha continua na biblioteca.
- [ ] Reutilizar em outra pessoa: nova refeição com o mesmo nome, mesmas receitas e gramas, `k = 1`, selecionada.
- [ ] Salvar de novo com o mesmo nome: aviso de substituição; nenhuma duplicata.
- [ ] Remover receita do catálogo: aplicar a ficha ignora a ausente, avisa e não cria linha vazia.
- [ ] Refeição vazia: ação de salvar desabilitada com explicação.
- [ ] Desktop 1280×800: 3 painéis intactos, nenhum overflow, inspetor com as 3 ações.
- [ ] Mobile 390×844: salvar no acordeão, reutilizar no trilho, alvos de 44 px, modal como folha inferior, sem overflow.
- [ ] Teclado: foco preso, `Esc`, retorno ao gatilho; `aria-live` anuncia salvar/aplicar/remover.
- [ ] `prefers-reduced-motion`: sem animação.
- [ ] Print/PDF: `print.html` sem `app.css`, sem os novos diálogos; cardápio v3 idêntico.
- [ ] `node --test`, `python3 -m unittest`, `validate_recipes.py` verdes; zero erro de console no Playwright.

---

## 12. Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| `localStorage` limpo / modo privado | perda das fichas | aviso “neste navegador”; exportar/importar na fase 2 |
| Receita renomeada/removida | ficha incompleta | ignorar ausente com aviso; manter `file_id` estável |
| Nomes genéricos acumulados | biblioteca confusa | diálogo com nome; busca; remoção fácil |
| “Salvar refeição” confundido com “Salvar cardápio” | expectativa errada | textos distintos, ajuda no diálogo, escopos separados |
| Excesso de modais | fadiga | dois diálogos pequenos, sem nova tela; biblioteca fecha após adicionar |
| Ações demais no inspetor | quebra de densidade | `Salvar` fantasma; `Duplicar`/`Remover` na segunda linha se necessário |
| Print afetado | regressão crítica | diálogos `no-print`; não carregar `app.css` no print; teste de impressão |

---

## 13. Decisões abertas

1. **Salvar em diálogo ou em um clique?** Recomendo diálogo; o nome é a identidade e evita fichas “Refeição 1”.
2. **Remover com desfazer ou confirmação em linha?** Recomendo desfazer no toast; se o toast com ação não entrar no MVP, confirmação em dois toques.
3. **Exportar/importar já no MVP?** Recomendo fase 2; o MVP já entrega o caso “outro cardápio neste navegador”.
4. **Salvar `k`?** Recomendo não; `k` é decisão do cardápio.
5. **Biblioteca no repositório?** Recomendo não agora; só se compartilhar entre dispositivos for requisito real.
6. **Busca a partir de quantas fichas?** Recomendo 8; abaixo disso, a lista é curta e o campo só adiciona ruído.

---

## 14. Próximo passo

Se a direção for aprovada, o primeiro incremento seguro é a **fase 1 sem exportar/importar**: funções puras + testes, diálogo de salvar, modal de reutilização e os dois pontos de entrada. Isso já resolve o retrabalho real e mantém intactos o schema v3, o print e o gerenciador de receitas.

Se houver dúvida sobre o desenho antes de codar, o passo intermediário é um protótipo navegável em `estudo/` com dados falsos, no mesmo formato do estudo de densidade — sem tocar em `static/`.
