// TDD — usabilidade: helpers PUROS para o construtor de refeições (sem DOM).
const test = require('node:test');
const assert = require('node:assert/strict');
const MC = require('../static/menu-core.js');

const arroz = { id: 'arroz-branco.json', titulo: 'Arroz Branco', tipo: 'acompanhamento', tags: ['arroz', 'base'] };
const frango = { id: 'frango-grelhado.json', titulo: 'Frango Grelhado', tipo: 'proteina', tags: ['frango', 'proteína'] };
const feijao = { id: 'feijao.json', titulo: 'Feijão', tipo: 'acompanhamento', tags: ['feijão'] };

// ---------- renameMeal ----------
test('renameMeal renomeia a refeição sem mutar a entrada', () => {
    const refeicoes = [{ refeicao_id: 'r1', nome: 'Refeição 1', pessoa_id: 'p1', repeticoes: 1, receitas: [] }];
    const out = MC.renameMeal(refeicoes, 'r1', 'Almoço');
    assert.equal(out[0].nome, 'Almoço');
    assert.equal(refeicoes[0].nome, 'Refeição 1', 'não muta');
    assert.notEqual(out, refeicoes);
});

test('renameMeal com nome vazio/espaços mantém nome padrão "Refeição"', () => {
    const refeicoes = [{ refeicao_id: 'r1', nome: 'Almoço', receitas: [] }];
    assert.equal(MC.renameMeal(refeicoes, 'r1', '   ')[0].nome, 'Almoço');
    assert.equal(MC.renameMeal(refeicoes, 'r1', '')[0].nome, 'Almoço');
});

test('renameMeal id inexistente retorna lista inalterada (nova referência)', () => {
    const refeicoes = [{ refeicao_id: 'r1', nome: 'X', receitas: [] }];
    const out = MC.renameMeal(refeicoes, 'nope', 'Y');
    assert.deepEqual(out, refeicoes);
});

// ---------- setMealRecipeGrams ----------
test('setMealRecipeGrams atualiza gramas de uma receita sem mutar', () => {
    const ref = { refeicao_id: 'r1', receitas: [{ file_id: 'a', gramas_por_refeicao: 100 }, { file_id: 'b', gramas_por_refeicao: 50 }] };
    const out = MC.setMealRecipeGrams(ref, 1, 75);
    assert.equal(out.receitas[1].gramas_por_refeicao, 75);
    assert.equal(out.receitas[0].gramas_por_refeicao, 100);
    assert.equal(ref.receitas[1].gramas_por_refeicao, 50, 'não muta');
});

test('setMealRecipeGrams gramas negativas viram 0; não-número vira 0; índice inválido inaltera', () => {
    const ref = { receitas: [{ file_id: 'a', gramas_por_refeicao: 100 }] };
    assert.equal(MC.setMealRecipeGrams(ref, 0, -5).receitas[0].gramas_por_refeicao, 0);
    assert.equal(MC.setMealRecipeGrams(ref, 0, 'abc').receitas[0].gramas_por_refeicao, 0);
    assert.equal(MC.setMealRecipeGrams(ref, 5, 10).receitas[0].gramas_por_refeicao, 100);
});

test('setMealRecipeGrams aceita string numérica', () => {
    const ref = { receitas: [{ file_id: 'a', gramas_por_refeicao: 100 }] };
    assert.equal(MC.setMealRecipeGrams(ref, 0, '150').receitas[0].gramas_por_refeicao, 150);
});

// ---------- removeRecipeAt ----------
test('removeRecipeAt remove receita pelo índice sem mutar', () => {
    const ref = { receitas: [{ file_id: 'a' }, { file_id: 'b' }, { file_id: 'c' }] };
    const out = MC.removeRecipeAt(ref, 1);
    assert.deepEqual(out.receitas.map(r => r.file_id), ['a', 'c']);
    assert.equal(ref.receitas.length, 3, 'não muta');
});

test('removeRecipeAt índice inválido mantém receitas', () => {
    const ref = { receitas: [{ file_id: 'a' }] };
    assert.deepEqual(MC.removeRecipeAt(ref, 9).receitas.map(r => r.file_id), ['a']);
    assert.deepEqual(MC.removeRecipeAt(ref, -1).receitas.map(r => r.file_id), ['a']);
});

// ---------- filterRecipes ----------
test('filterRecipes vazio retorna todas ordenadas (tipo, título pt-BR)', () => {
    const out = MC.filterRecipes([arroz, frango, feijao], '');
    assert.deepEqual(out.map(r => r.titulo), ['Frango Grelhado', 'Arroz Branco', 'Feijão']);
});

test('filterRecipes busca por título case-insensitive + acentos', () => {
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'arroz').map(r => r.titulo), ['Arroz Branco']);
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'FEIJAO').map(r => r.titulo), ['Feijão']);
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'feijão').map(r => r.titulo), ['Feijão']);
});

test('filterRecipes busca por tag e tipo', () => {
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'proteina').map(r => r.titulo), ['Frango Grelhado']);
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'frango').map(r => r.titulo), ['Frango Grelhado']);
});

test('filterRecipes sem resultados retorna []', () => {
    assert.deepEqual(MC.filterRecipes([arroz, frango], 'zzzz'), []);
});

test('filterRecipes filtra por tipo (proteina/acompanhamento/complemento)', () => {
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], '', 'proteina').map(r => r.titulo), ['Frango Grelhado']);
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], '', 'acompanhamento').map(r => r.titulo), ['Arroz Branco', 'Feijão']);
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], '', 'complemento'), []);
});

test('filterRecipes combina query + tipo', () => {
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'feijao', 'acompanhamento').map(r => r.titulo), ['Feijão']);
    assert.deepEqual(MC.filterRecipes([arroz, frango, feijao], 'arroz', 'proteina'), []);
});

test('filterRecipes tipo vazio, "todos" ou acentuado não quebra a busca', () => {
    assert.deepEqual(MC.filterRecipes([arroz, frango], '', '').map(r => r.titulo), ['Frango Grelhado', 'Arroz Branco']);
    assert.deepEqual(MC.filterRecipes([arroz, frango], '', 'todos').map(r => r.titulo), ['Frango Grelhado', 'Arroz Branco']);
    assert.deepEqual(MC.filterRecipes([arroz, frango], '', 'Proteína').map(r => r.titulo), ['Frango Grelhado']);
});

// ---------- findRecipeByTitle ----------
test('findRecipeByTitle casa título exato case-insensitive + acentos', () => {
    assert.equal(MC.findRecipeByTitle([arroz, frango, feijao], 'arroz branco').titulo, 'Arroz Branco');
    assert.equal(MC.findRecipeByTitle([arroz, frango, feijao], 'FRANGO GRELHADO').titulo, 'Frango Grelhado');
    assert.equal(MC.findRecipeByTitle([arroz, frango, feijao], 'Feijao').titulo, 'Feijão');
    assert.equal(MC.findRecipeByTitle([arroz, frango, feijao], 'inexistente'), null);
    assert.equal(MC.findRecipeByTitle([arroz, frango, feijao], ''), null);
});
