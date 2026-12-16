---
version: alpha
name: Food Menu
description: "Calm, warm, kitchen-readable design system for a static recipe consolidator and mobile-first meal planner."
colors:
  primary: "#B84A28"
  on-primary: "#FFFFFF"
  primary-hover: "#963918"
  secondary: "#366B4D"
  on-secondary: "#FFFFFF"
  tertiary: "#3849A5"
  on-tertiary: "#FFFFFF"
  surface: "#FFF8EF"
  surface-card: "#FFFDF8"
  surface-muted: "#F4EADB"
  on-surface: "#1F2933"
  on-surface-muted: "#5D6673"
  border: "#D8C9B6"
  border-strong: "#8F7C65"
  accent-surface: "#FFE7D9"
  success: "#246B49"
  on-success: "#FFFFFF"
  success-surface: "#E4F3EA"
  warning: "#A15C00"
  on-warning: "#1F2933"
  warning-surface: "#FFF4D6"
  danger: "#C8452D"
  on-danger: "#FFFFFF"
  danger-surface: "#FDE8E3"
  focus-ring: "#1D4ED8"
  print-bg: "#FFFFFF"
  print-fg: "#000000"
  meal-protein: "#C8452D"
  meal-protein-surface: "#FDE8E3"
  meal-side: "#246B49"
  meal-side-surface: "#E4F3EA"
  meal-complement: "#3849A5"
  meal-complement-surface: "#ECEFFF"
  status-over: "#C8452D"
  status-warning: "#A15C00"
  status-ok: "#246B49"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 2.5rem
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 1.5rem
    fontWeight: 700
    lineHeight: 1.25
  headline-md:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.3
  body-lg:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 1.125rem
    fontWeight: 400
    lineHeight: 1.55
  body-md:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.45
  label-md:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 0.9375rem
    fontWeight: 600
    lineHeight: 1.35
  label-sm:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 0.8125rem
    fontWeight: 600
    lineHeight: 1.3
  numeric:
    fontFamily: "Atkinson Hyperlegible, Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.2
rounded:
  sm: 4px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  xxxl: 48px
  touch: 44px
  container: 1200px
  gutter-mobile: 16px
  gutter-desktop: 24px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    height: "{spacing.touch}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    height: "{spacing.touch}"
  button-outline:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    height: "{spacing.touch}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-danger}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    height: "{spacing.touch}"
  input:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
    height: "{spacing.touch}"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  card-active:
    backgroundColor: "{colors.accent-surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  chip-meal-protein:
    backgroundColor: "{colors.meal-protein-surface}"
    textColor: "{colors.meal-protein}"
    rounded: "{rounded.full}"
    padding: "4px 8px"
  chip-meal-side:
    backgroundColor: "{colors.meal-side-surface}"
    textColor: "{colors.meal-side}"
    rounded: "{rounded.full}"
    padding: "4px 8px"
  chip-meal-complement:
    backgroundColor: "{colors.meal-complement-surface}"
    textColor: "{colors.meal-complement}"
    rounded: "{rounded.full}"
    padding: "4px 8px"
  progress-ok:
    backgroundColor: "{colors.status-ok}"
    textColor: "{colors.on-success}"
    rounded: "{rounded.full}"
  progress-warning:
    backgroundColor: "{colors.status-warning}"
    textColor: "{colors.on-warning}"
    rounded: "{rounded.full}"
  progress-over:
    backgroundColor: "{colors.status-over}"
    textColor: "{colors.on-danger}"
    rounded: "{rounded.full}"
---

# Design System: Food Menu

## Overview

**Creative North Star: "The Warm Kitchen Ledger"**

Food Menu should feel like a clear, calm kitchen notebook: warm enough to welcome home cooking, precise enough to trust for grams, porções, consolidated shopping, and printable preparation. The interface is **Operate** mode: success is finishing a meal plan quickly in a kitchen or grocery store, not marketing spectacle. Dense but not cluttered; every element serves the next action.

The product is **100% static** (GitHub Pages), **deterministic**, and **vanilla HTML/CSS/JS**. No AI calls in the browser. No React/Tailwind/shadcn runtime. The same design system applies to the recipe consolidator (`recipes.html`, recipe schema), meal planner (`index.html`, schema v3), print view (`print.html`), and PDF output. Existing `static/style.css` is incumbent; this `DESIGN.md` is the source of truth for the next UI application, not a claim that every current token has already been migrated.

**Key Characteristics:**
- Warm paper background + white/kitchen-linen cards, never cool blue-only chrome.
- High contrast for kitchen/grocery reading; `text-primary` near-black on warm light; WCAG AA 4.5:1 minimum; visible focus.
- Semantic meal colors separate proteína/acompanhamento/complemento and status ok/warning/over without color-only meaning.
- Mobile-first, 44×44px touch targets, no horizontal overflow, sticky mobile action bar for primary save/print.
- Calm motion; `prefers-reduced-motion` fully respected; print removes chrome.
- Culinary copy in PT-BR; no emoji-as-icon; no "AI" in client.

## Colors

Palette is warm paper + pantry ink + a single clay-orange accent, with green for success, amber for warning, red for danger. Colors are normative via YAML above; prose names explain use. Use `on-*` pairs; don't introduce raw hex in components.

### Primary
- **Clay Orange** (`{colors.primary}` `#B84A28`): primary actions, active meal, key links. Use sparingly; don't flood screens. `on-primary` `#FFFFFF`.
- **Primary Hover** (`{colors.primary-hover}` `#963918`): hover/pressed.

### Secondary
- **Pantry Green** (`{colors.secondary}` `#366B4D`; surface `#246B49` for success): secondary actions, positive progress, completed. `on-secondary` `#FFFFFF`.
- **Success** (`{colors.success}` `#246B49`, `success-surface`, `on-success`): allocated meals, valid recipes, saved.

### Tertiary
- **Ledger Indigo** (`{colors.tertiary}` `#3849A5`): complemento + secondary emphasis, not primary CTA.

### Neutral
- **Kitchen Paper** (`{colors.surface}` `#FFF8EF`): app background.
- **Linen Card** (`{colors.surface-card}` `#FFFDF8`): cards/panels/inputs surface variant.
- **Muted Paper** (`{colors.surface-muted}` `#F4EADB`): inputs, inactive chips.
- **Pantry Ink** (`{colors.on-surface}` `#1F2933`): body text, high contrast.
- **Muted Ink** (`{colors.on-surface-muted}` `#5D6673`): helper text/metadata; still AA on warm paper.
- **Border** (`{colors.border}` `#D8C9B6`; `border-strong` `#8F7C65` for inputs/focus areas).
- **Focus Ring** (`{colors.focus-ring}` `#1D4ED8`): 3px outline + 2px offset; never remove without replacement.

### Semantic meal + status
- **proteína** `meal-protein` `#C8452D` + `meal-protein-surface`.
- **acompanhamento** `meal-side` `#246B49` + `meal-side-surface`.
- **complemento** `meal-complement` `#3849A5` + `meal-complement-surface`.
- **status-ok** `#246B49`, **status-warning** `#A15C00`, **status-over** `#C8452D`. Pair with text/icon; not color-only.
- **warning** `#A15C00` + `warning-surface`; **danger** `#C8452D` + `danger-surface`.
- **print-bg** `#FFFFFF`; **print-fg** `#000000` for print/PDF.

**The No Raw Hex Rule.** Components reference tokens; raw hex only inside token definitions. **The Contrast Rule.** 4.5:1 normal, 3:1 large/UI; kitchen glare doesn't lower target. **The One Voice Rule.** Clay orange for primary; green/amber/red only semantic.

## Typography

**Display Font:** `Atkinson Hyperlegible` (with `Inter, system-ui, sans-serif` fallbacks)
**Body Font:** `Atkinson Hyperlegible` (same family; with `Inter, system-ui, sans-serif` fallbacks)
**Label Font:** `Atkinson Hyperlegible`; numbers `font-variant-numeric: tabular-nums`.
**Mono:** not required; do not add mono for UI. Current `Inter` in `style.css` is incumbent; `Atkinson Hyperlegible` is target for accessibility.

**Character:** readable, warm, sturdy, not playful; clear kitchen labels. Sentence case. `button { font-family: inherit; }`. `lang="pt-BR"`.

### Hierarchy
- **display** 700, `2.5rem`, line-height `1.12`, `letter-spacing -0.01em`; page title.
- **headline-lg** 700, `1.5rem`, `1.25`; section titles.
- **headline-md** 600, `1.25rem`, `1.3`; meal/person cards.
- **body-lg** 400, `1.125rem`, `1.55`; print/intro where helpful.
- **body-md** 400, `1rem`, `1.5`; body, recipe steps.
- **body-sm** 400, `0.875rem`, `1.45`; helper/meta; not below 12px.
- **label-md** 600, `0.9375rem`, `1.35`; labels/buttons.
- **label-sm** 600, `0.8125rem`, `1.3`; badges/status; sentence case (no all-caps requirement).
- **numeric** 600, `1rem`, `1.2`, tabular; grams/porções/scale.

Base `16px`; PT-BR; line length <80ch; print `body` `11pt`, headings no orphan; `@media print` black on white.

## Layout

**Mobile-first**; max content width `{spacing.container}` `1200px`; `margin-inline auto`; no fixed px widths that break; `max-width:100%`; `overflow-x` not used to hide broken layout. `box-sizing:border-box`. `viewport` meta; `touch-action: manipulation`. Safe-area insets on fixed bottom bar (`env(safe-area-inset-bottom)`).

Spacing scale: `2/4/8/12/16/24/32/48px`. Default card padding `16px`; panel `24px` desktop. `gutter-mobile 16px`; `gutter-desktop 24px`. `8px` min between touch targets.

### Aplicação compacta (`static/app.css`)

`index.html` e `recipes.html` carregam `app.css` **depois** de `style.css`. O `print.html` **não** carrega `app.css`: impressão/PDF continua governada por `style.css` + `print-render.js`. Os tokens abaixo são escopados em `body.app` e não substituem o YAML acima; são a camada operacional mais densa.

- **Layout desktop (`≥1024px`) 3 painéis:** `grid-template-columns: 268px minmax(0,1fr) 384px` → trilho (pessoas + refeições) · catálogo de receitas · inspetor da refeição selecionada. App shell de altura fixa (`100dvh`, `overflow:hidden`), cada painel com scroll próprio. Linha de receita `36px`; controles `32px`; sem scroll de página.
- **Mobile (`≤1023px`):** 2 abas (`Receitas` · `Cardápio`), alvo de toque `44px`, linha `~52–61px`, barra inferior separada com `Salvar cardápio` + `Imprimir` (não flutua sobre o conteúdo). Edição de nome/pessoa/k/gramas no acordeão da refeição.
- **Tokens compactos:** `--paper #F6F3EE`, `--panel #FFFFFF`, `--panel-2 #FBFAF7`, `--muted #EFEAE1`, `--ink #1A1E22`, `--ink-2 #5C646C`, `--line #DED7CB`, `--line-2 #B7AA97`, `--accent #A8431F` (`#8F3718` hover), `--accent-weak #F7E6DD`, `--ok #246B49`, `--danger #AC3A25`, `--focus #1D4ED8`; raio `--radius 6px`; altura de linha `--row 36px` / confortável `44px`.
- **Tipografia compacta:** base `14px` desktop / `15px` mobile (nunca abaixo de `12px`); Atkinson Hyperlegible; números tabulares; `1 porção ≈ g` e `(g×k)/W` sempre visíveis no inspetor.
- **Densidade:** toggle `#density` (`Compacto`/`Confortável`) persiste em `localStorage` (`food-menu:density`); não altera gramas nem schema.
- **A11y:** `:focus-visible` 2px `--focus`; `aria-current` na refeição ativa, `aria-pressed` nos filtros/adição, `aria-selected` nas abas, `aria-live` no resumo; `prefers-reduced-motion` zera animações; alvos `44px` no mobile.

### Core 3-step flow (max 3 clear steps)
1. **Selecionar receitas e quantidades** (`#meal-form`, `#recipe-search`, `#recipe-type-filters`, `#recipe-table` com scroll interno e `+` por linha; person `refeicoes_por_pessoa`, k optional). Mostra `1 porção ≈ g` por receita; `a gosto` não escala. Uma ação primária por tela.
2. **Revisar cardápio e preparações** (`#meal-list`, `.meal-group`, individualizado + `print-render` unified `consolidateRecipes`, `montagem`, `consolidateIngredients`). **Editar gramas** (`.assignment-qty-input`), nome e k inline; preview `(g×k)/W`; sem scroll escondido; estados vazio/over claros.
3. **Exportar PDF / lista consolidada** (`Salvar cardápio`, `Imprimir cardápio`, `Copiar link`, `print.html`, `window.print`, `@media print`, `@pdf`). No download required for `Salvar`; `localStorage` keeps an offline copy, and `Salvar` also builds a self-contained `print.html#d=gz.<base64url(gzip(JSON))>` share link (fragment, never sent to the server). PDF list + preparo unified; shopping separate.

### Responsive breakpoints
- **mobile** `<640px`: single column; compact cards; no horizontal scroll; sticky bottom action bar `position:sticky;bottom:0` with `Salvar cardápio` + `Imprimir`/`Lista`; min `390x844` verification; mobile `44px`.
- **sm** `640px`: `720px` app uses one column currently; allow two.
- **md** `768px` / `720px`: `meal-builder-container` 1fr 1fr; `recipes-layout` 1fr until 900.
- **lg** `900px+`: recipes sidebar + editor.
- **xl** `1024/1280px`: `max-width 1200`, `1280x800` verification.
Verify `390x844` + `1280x800`, zero console errors, zero horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`).

**Mobile patterns:** bottom nav ≤5; `+ Nova refeição` per pessoa; `meal-select`; `recipe-search`; cards compact + expandable details; `k` on meal; `gramas_por_refeicao` input `inputmode=decimal`; no hover-only; no reliance on color. `@media print` hides nav/controls.

## Elevation & Depth

Flat/tonal layering + thin borders, not heavy shadows. `surface` < `surface-card` < `surface-muted`. One shadow token for cards `0 1px 2px rgba(31,41,51,.06), 0 4px 12px rgba(31,41,51,.05)`; active meal adds `box-shadow 0 0 0 1px primary` + border. Modal `rgba(0,0,0,.45)`. **No glassmorphism required.** Print removes shadows/borders. Depth conveys hierarchy, not decoration.

## Shapes

Rounded `sm 4`, `md 8`, `lg 12`, `xl 16`, `full 9999`. Panels/cards `lg`; buttons/inputs `md`; badges/chips `full`. **Same radius family per view.** No sharp/zero mix. No decorative 3D. No emoji icons; use simple inline SVG (Lucide-style) or text; `aria-hidden` decorative. `X`/`+`/`−` controls have `aria-label`. `@media print` no radius/shadow.

## Motion & Micro-interaction

Motion quick, understated, meaningful; no scattered hover animations; no looping; no `0ms`. `state-change 150ms`, `surface-enter 200`, `surface-exit 120`; `ease-out`. Animate `transform/opacity`, not layout. Button press optional `scale(.98)`. `@media (prefers-reduced-motion: reduce) { *,*::before,*::after { animation-duration:.001ms!important; transition-duration:.001ms!important; scroll-behavior:auto!important; } }`. Print `animation:none;transition:none`. Loading feedback (`Salvando...`) + `aria-live`; no `CLS`. Focus visible.

## Voice & Content Strategy

- **Tone:** precise, calm, warm, culinary; not breathless; no marketing hype; no AI claims in client.
- **Capitalization:** sentence case PT-BR; no ALL-CAPS labels. `Salvar cardápio`, `Imprimir cardápio`, `+ Nova refeição`, `+ Adicionar medida`, `Gramas por refeição`, `porções`, `receita`, `refeição`, `pessoa`, `lista de compras`, `guia de preparação`, `montagem`.
- **Terminology:** use `Pessoa`, `refeição`, `receita`, `gramas_por_refeicao`, `k/repeticoes`, `porções`, `W`, `g×k/W`, `a gosto`, `proteina/acompanhamento/complemento`. Keep recipe `titulo`, `porcoes`, `tipo`, `ingredientes`, `modo_de_preparo`, `fonte`, `tags`. No synonym drift.
- **Buttons:** verb + outcome; `Salvar cardápio` no-download; `Imprimir cardápio`; `Copiar link`; `+ Nova refeição`; `+ Adicionar medida`; `Remover refeição`; `Remover receita`; `Salvar receita`. No `OK`.
- **Empty/loading/error:** empty says what belongs + next action; `Carregando receitas...`; `Nenhuma refeição...`; `Nenhuma receita encontrada.`; error states fact + recovery; `aria-live`. `Receita sem peso calculável`, `a gosto`, over-alocação **avisa não bloqueia**.
- **Numbers:** `pt-BR`; decimal comma display; `tabular-nums`; `2` casas; `g`, `kg`, `ml`, `l`, `xícara`, `colher de sopa`, `colher de chá`, `dentes`, `lata`, `maço`, `un`, `a gosto`; space num→unit; `W/porcoes`, `g×k/W`, `k≥1`. Not `porcao|g` toggle.
- **Print voice:** headings `Cardápio individualizado`, `Lista de Compras Consolidada`, `Guia de Preparação`, `Guia de Montagem`; concise.

## Components

**Library:** vanilla HTML/CSS/JS, no shadcn runtime. If future React/Tailwind, shadcn/ui may be used with these tokens; not required now. `@frontend-design`, `@ui-ux-pro-max`, `@impeccable`, `@web-design-guidelines`. Shared `style.css`.

### Buttons
- `button-primary` Clay Orange; `button-secondary`; `button-outline`; `button-danger`; `button-success` `#246B49`; `button-ghost`. `width:auto` inline; full-width on narrow if needed; `min-height 44px`; `font-family inherit`; disabled opacity + `aria-disabled`; loading label; focus ring. No `k` in add-recipe form; k on `.repeticoes-input`. No download on `Salvar cardápio`.
- `btn-remove`, `btn-remove-block`, `btn-close`, `step-btn`, `meal-select`, `.btn-add-meal-person` keyboard + label.

### Cards / meal
- `.glass-panel`, `.meal-card`, `.meal-card.active`, `.meal-group`, `.meal-group-head`, `.assignment`, `.assignment-qty-input`, `.meal-nome-input`, `.repeticoes-input`, `.meal-pessoa`. `recipe-card`, `person-block`, `person-meal`. `k` identical repeat shown; `meal-meta`. `progress-bar` `role=progressbar` + `aria-*`; `aria-live`; excedendo. `meal-list` no forced 400px scroll.
- **Saved meals (`localStorage`)**: `.saved-meals-modal` lists `.saved-meal-row` (`.saved-meal-info`, `.saved-meal-name`, `.saved-meal-meta`, `.saved-meal-actions`) with `Adicionar` and a danger icon to remove. `.save-meal-dialog` asks for a name with `.save-meal-summary`, `.save-meal-warning` for a name collision (`Substituir refeição`), and `.save-meal-error`. Applying a saved meal always creates a new meal with `k=1`; never overwrites the current one. Removal uses the toast action `Desfazer`. Desktop modal max `560px`; mobile bottom sheet with `44px` rows, select, and actions.

### Forms / input
- visible `label` `for`; helper text; `input`, `select`, `textarea` `font-family inherit`, `font-size≥16px`, `min-height44`; `required`, `novalidate` + JS; error near field + `aria-invalid` + `aria-describedby`; `placeholder` not label; `inputmode=decimal`; `step=any`. `#recipe-search` `type=search`; `#meal-select`. Escaped `.value`. `@media print` hide forms.
- recipes: `ingredient-block`, `ing-qtd`, `ing-un`, `+ Adicionar medida`, `step-text`, `+ Adicionar Passo`, `+ Adicionar Ingrediente`, `tags`, `porcoes`, `tipo`, `fonte`; no HTML injection.

### Navigation / modal / toast
- `.global-nav`, `.nav-link.active`, `no-print`; `viewer-modal`, `btn-close`, Esc, focus trap/restore; `toast` `role=status` + `aria-live`; no auto-print hide. print `no-print` + `@media print` `print-picker hidden`, `print-actions hidden`, `no-print display:none`. file-picker `print-file`.
- Saved-meal dialogs keep `aria-modal="true"`, labelled headings, Esc, focus trap, and focus restore. Toast sits above the dialog (`z-index`), so `Desfazer` stays reachable while the saved list is open. On mobile they behave as bottom sheets with `env(safe-area-inset-bottom)`.
- **Recipe issue dialog** (`#recipe-issue-dialog`, `.issue-dialog`): the static recipe manager cannot write to GitHub, so **Salvar** opens this confirmation before sending. `.issue-summary` shows título, operação, tipo, porções, conteúdo and arquivo; the primary action is a real `<a class="btn btn-success" target="_blank">` (never `window.open`), with `.btn-outline` **Copiar receita** (clipboard + fallback) and **Voltar ao formulário**. Mobile bottom sheet with 44 px actions; Esc closes and restores focus; print never includes it.

### Print / PDF component
- `print.html` + `print-render.js`; `@media print` `@page`; no `no-print`; `print-fg on print-bg`; `break-inside:avoid` for `.recipe-card`,`.person-block`,`.meal-card`, list item; `page-break-after` careful; no cut tables; `orphans/widows≥3`; hide links external targets in print; no animations; no horizontal overflow. PDF via `window.print()` → **Salvar como PDF**, `@pdf`. 
- **Print hierarchy:** title/meta; individualizado por pessoa; **Lista de Compras Consolidada**; **Guia de Preparação**; **Guia de Montagem**; clean page breaks; shopping list separate from preparo; not interactive. `print-source` `#d=gz.<base64url>` (self-contained share link, gzip in the fragment) | `?file|?data|?json|?base64|?src=localstorage|?src=last`; `Salvar` no download. `#print-share` **Copiar link** copies the current URL and is hidden for `localStorage` sources; broken links show a recovery message + file picker. `@page size:A4 margin:14mm`. `print-color-adjust:exact` optional. 
- `@media print` `.print-actions`,`.print-picker`,`.global-nav`,`.no-print`,`.modal`,`.toast`,`.btn-*` `display:none!important`.

## Do's and Don'ts

- **Do** inspect recipe schema + `DESIGN.md` + `AGENTS.md` before coding; use `@ui-ux-pro-max`, `@frontend-design`, `@impeccable`, `@web-design-guidelines`, `@pdf`, `@test-driven-development`; `context7` before external libs/PDF; `playwright` mobile+desktop.
- **Do** keep frontend static + deterministic; zero client AI; AI only `nova-receita`/`excluir-receita` GitHub Issues→Actions→commit `main`. `python3`. `Salvar` no download.
- **Do** TDD for calculation/porcoes/consolidação/scale `g×k/W`, `a gosto`, retro v1/v2/v3; run `node --test tests-js/*.test.js`, `python3 -m unittest discover -s tests`, `python3 scripts/validate_recipes.py`, `node --check`.
- **Do** Playwright verify `390x844`,`1280x800`, zero console, zero horizontal overflow, keyboard/focus, reduced motion; PDF print check. 
- **Do** preserve schema additive `peso_cozido_total_g`,`gramas_por_porcao`,`porcoes`,`porcoes_originais`,`porcoes_geradas`,`gramas_por_refeicao`,`escala`,`repeticoes`,`resumo_por_pessoa`,`total_refeicoes`; v1/v2/v3.
- **Don't** use emoji icons, all-caps labels, color-only status, placeholder-only labels, hover-only, tiny touch, horizontal scroll, hidden focus, autoplay, decorative motion, raw hex in components, `porcao|g` toggle, `k=Σx`, `k` in add form, non-deterministic client AI, `python`, `Gerar Arquivo JSON`, download on `Salvar`.
- **Don't** break `print.html?file=`, `#d=`, `?data`,`?json`,`?base64`,`?src=localstorage`,`?src=last`, file-picker, `@media print`, `print-source`, `menu-core`, `app.py` v1, `fix_portions` noop, `nova-receita`,`excluir-receita`, recipe validation.
- **Don't** introduce framework/shadcn unless explicit; current stack vanilla. `shadcn` MCP optional/disabled.
