# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS (vanilla), no build step and no client-side framework. Deployed by GitHub Pages from `static/`. Recipe data lives as JSON files in `recipes/`; the browser reads them through the GitHub API + raw content. A legacy Flask app (`app.py`) remains for compatibility but is not required.

## Users

Home cooks and households planning several days of meals for more than one person, usually in Brazilian Portuguese. They plan at a desk, then consult the shopping list and preparation guide on a phone in the kitchen or at the market. They need to know, per person and per meal, how much of each recipe to cook, and they need a printable summary they can trust.

## Product Purpose

Turn a versioned recipe collection into an individualized meal plan: choose recipes, assign grams per meal and person, repeat meals when useful, and export a consolidated shopping list, a unified preparation guide, and a meal assembly guide as PDF/print. Success means finishing the plan quickly, cooking the right amount, and shopping without redoing arithmetic.

## Positioning

The planner is deterministic and fully static: the same inputs always produce the same grams, servings, and consolidated list. It treats each meal as several recipes for one person (not an identical menu copied across people), scales every recipe by `(g × k) / W`, and keeps preparation unified across all people. Neighboring recipe apps either plan by servings only or require a backend/AI call; this one runs from GitHub Pages with no server and no AI in the client.

## Operating Context

- Recipes are versioned JSON files (`titulo`, `porcoes`, `tipo`, `ingredientes[]`, `modo_de_preparo`, `fonte`, plus additive weight fields).
- New recipes arrive through GitHub Issues → GitHub Actions → commit to `main`; deletion has its own workflow.
- The meal plan is saved to `localStorage` and printed through `print.html`; no download is required to print.
- Saving also produces a self-contained share link (`print.html#d=gz.<base64url(gzip(cardapio))>`), so another person or device opens the same menu with no `localStorage`, account, or server.
- Screens: planner (`index.html`), recipe manager (`recipes.html`), print/PDF (`print.html`), plus a design study in `estudo/`.
- The app is used on a 390×844 phone and a 1280×800 desktop; printing is A4.

## Capabilities and Constraints

- Schema v3: `pessoas[{id,nome,refeicoes_por_pessoa}]`, `refeicoes[{refeicao_id,nome,pessoa_id,repeticoes,receitas[]}]`, `receitas[{file_id,gramas_por_refeicao}]`.
- Saved meals live in `localStorage` (`food-menu:refeicoes-salvas`, `{versao:1,refeicoes:[]}`). A saved meal is a named snapshot of recipes plus grams per meal; it carries no person, repetitions, or meal id. Reusing one creates a new meal with `k=1` for the chosen person, skips recipes that no longer exist, and never overwrites an existing meal. Renaming collision warns before replacing; removal offers undo.
- Scaling: `fator = (gramas_por_refeicao × repeticoes) / W`; `W` is the cooked weight, mirrored by `scripts/portion_calculator.py`.
- `a gosto` / quantity `0` / non-numeric quantities never scale.
- Share links carry the whole cardápio inside the URL fragment, gzip + base64url encoded (`#d=gz.…`, with an uncompressed `#d=u.…` fallback when `CompressionStream` is missing). The fragment is never sent to a server; `#d=`/`?d=` is read by `print-source.js` alongside the legacy sources.
- Consolidated ingredients and recipes sum all people and repetitions; assembly is separate from shopping.
- Backward compatible with cardápio v1 (array) and v2, and with the legacy Flask app.
- No client-side AI, no server requirement, no framework. Vanilla CSS tokens in `style.css` / `app.css`; print styles must keep working.
- `python3` is the interpreter; tests run with `node --test` and `python3 -m unittest`.

## Brand Commitments

- Name: **Food Menu**.
- Voice: precise, calm, warm, culinary; Brazilian Portuguese; sentence case; no marketing hype and no AI claims in the client.
- Visual identity: **The Warm Kitchen Ledger** — warm paper, white linen cards, a single clay accent, semantic meal colors, Atkinson Hyperlegible.
- Accessibility is part of the identity: high contrast, visible focus, 44×44 px touch targets, reduced-motion support, no horizontal scrolling, no color-only meaning.
- No emoji as icons; simple inline SVG or text controls.

## Evidence on Hand

- 64 validated recipes in `recipes/` with the schema above.
- Calculation and consolidation rules in `static/menu-core.js`, mirrored by Python utilities and covered by `tests-js/` and `tests/`.
- Print hierarchy in `static/print-render.js` (`Cardápio individualizado`, `Lista de Compras Consolidada`, `Guia de Preparação`, `Guia de Montagem`).
- Measured compact-layout study and prototype in `estudo/PROPOSTA-DENSIDADE.md` and `estudo/densidade.html`.
- Do not invent customers, testimonials, prices, nutritional claims, or benchmarks.

## Product Principles

1. **Operate, don't present.** The first screen belongs to the task: choose recipes, assign grams, review, print.
2. **Deterministic arithmetic.** Grams, servings, and consolidated lists must be reproducible and testable; the client never guesses.
3. **Per person, per meal.** A meal is several recipes for one person; similar meals are not identical across people.
4. **Density with dignity.** Show more per screen without shrinking touch targets, contrast, or focus.
5. **One static artifact.** No backend or AI in the browser; GitHub Pages is the deployment target.

## Accessibility & Inclusion

WCAG 2.2 AA: 4.5:1 text contrast, 3:1 for large text and UI, visible focus, logical headings, labels tied to inputs, `aria-live` for additions/removals, `aria-pressed`/`aria-expanded`/`aria-current` for state, keyboard shortcuts with visible affordances, 44×44 px touch targets on coarse pointers, and `prefers-reduced-motion` respected. Portuguese is the only UI language today.
