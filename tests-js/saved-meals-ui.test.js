'use strict';

// TDD — contrato de UI das refeições salvas (HTML/CSS/JS + print intacto).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const index = read('static/index.html');
const css = read('static/app.css');
const script = read('static/script.js');
const print = read('static/print.html');

test('index.html expõe salvar e reutilizar com diálogos acessíveis', () => {
    assert.ok(index.includes('id="btn-saved-meals"'), 'entrada para reutilizar');
    assert.ok(script.includes('data-save-meal'), 'botão salvar refeição (render dinâmico)');
    assert.ok(index.includes('id="saved-meals-modal"'), 'modal de refeições salvas');
    assert.ok(index.includes('id="save-meal-dialog"'), 'diálogo de salvar');
    assert.ok(/id="saved-meals-modal"[\s\S]*aria-modal="true"/.test(index), 'modal aria-modal');
    assert.ok(/id="save-meal-dialog"[\s\S]*aria-modal="true"/.test(index), 'diálogo aria-modal');
    assert.ok(index.includes('id="save-meal-name"'), 'campo de nome');
    assert.ok(index.includes('id="saved-meal-person"'), 'seletor de pessoa');
});

test('print.html permanece sem app.css e sem os diálogos de refeições salvas', () => {
    assert.ok(!print.includes('app.css'), 'print não carrega app.css');
    assert.ok(!print.includes('saved-meals-modal'), 'print sem modal de salvas');
    assert.ok(!print.includes('save-meal-dialog'), 'print sem diálogo de salvar');
});

test('app.css define lista de refeições salvas, folha mobile e alvos de 44px', () => {
    assert.ok(/\.saved-meal-row/.test(css), 'linha da lista');
    assert.ok(/\.saved-meals-modal/.test(css) || /\.saved-modal/.test(css), 'modal de salvas');
    assert.ok(/\.save-meal-dialog/.test(css) || /\.save-dialog/.test(css), 'diálogo de salvar');
    assert.ok(/@media \(max-width: 1023px\)[\s\S]*saved-meal-row[\s\S]*44px/.test(css), 'toque 44px');
});

test('script.js persiste as fichas na chave local correta', () => {
    assert.ok(script.includes("'food-menu:refeicoes-salvas'"), 'chave localStorage');
    assert.ok(script.includes('createMealTemplate'), 'usa o núcleo puro');
    assert.ok(script.includes('applyMealTemplate'), 'aplica a ficha');
    assert.ok(script.includes('resolveMealTemplate'), 'resolve receitas ausentes');
});
