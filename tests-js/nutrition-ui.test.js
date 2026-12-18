'use strict';

/**
 * UI da nutrição estimada: ordem dos scripts, markup e estilos (sem hex cru).
 * O cálculo em si é testado em nutrition.test.js (menu-core puro).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const index = read('static/index.html');
const script = read('static/script.js');
const css = read('static/app.css');

test('index.html carrega nutrition-data.js antes de menu-core.js e script.js', () => {
    const data = index.indexOf('nutrition-data.js');
    const core = index.indexOf('menu-core.js');
    const app = index.indexOf('script.js');
    assert.ok(data > -1, 'nutrition-data.js incluído');
    assert.ok(core > -1 && app > -1);
    assert.ok(data < core, 'dados antes do núcleo');
    assert.ok(core < app, 'núcleo antes do app');
});

test('script.js usa o núcleo puro e mostra estimativa com ≈ (sem %VD)', () => {
    assert.ok(script.includes('window.FoodMenuNutrition'), 'lê a base embutida');
    assert.ok(script.includes('nutritionForRecipe'), 'usa nutritionForRecipe do menu-core');
    assert.ok(script.includes('nutritionForMeal'), 'resumo por refeição');
    assert.ok(script.includes('Estimativa'), 'rótulo de estimativa');
    assert.ok(script.includes('≈'), 'símbolo de aproximação');
    assert.ok(script.includes('Fora da estimativa'), 'aviso de ingrediente fora da estimativa');
    assert.ok(script.includes('nutritionSummaryMarkup'), 'resumo no inspetor/acordeão');
    assert.ok(script.includes('refreshNutritionUI'), 'atualiza ao mudar gramas/k sem re-render');
    assert.ok(!script.includes('%VD'), 'sem %VD');
    assert.ok(!/alega[çc][ãa]o de sa[úu]de/i.test(script), 'sem alegação de saúde');
});

test('app.css tem bloco de nutrição usando tokens (sem hex cru)', () => {
    const marker = '/* ===== Nutrição estimada ===== */';
    const start = css.indexOf(marker);
    assert.ok(start > -1, 'bloco de nutrição no CSS');
    const block = css.slice(start, start + 1200);
    assert.ok(block.includes('.nutri-summary'));
    assert.ok(block.includes('.nutri-kcal'));
    assert.ok(block.includes('.nutri-macros'));
    assert.ok(block.includes('.nutri-note'));
    assert.ok(block.includes('font-variant-numeric: tabular-nums'));
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'sem cor hexadecimal crua no bloco');
});

test('mobile: acordeão inclui o resumo nutricional e a linha da refeição mostra kcal', () => {
    assert.ok(script.includes('${nutritionSummaryMarkup(ref)}'));
    assert.ok(script.includes('mealSubText'), 'kcal resumida na linha da refeição');
    assert.ok(script.includes('a-kcal'), 'kcal por receita no inspetor/acordeão');
    assert.ok(index.includes('id="tab-cardapio"'), 'aba mobile preservada');
});
