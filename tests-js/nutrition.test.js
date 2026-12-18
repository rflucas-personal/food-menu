'use strict';

/**
 * TDD — Nutrição estimada no núcleo puro (static/menu-core.js).
 * Espelha scripts/nutrition_store.py: chave normalizada, sinônimos, parte_comestivel,
 * a gosto/qtd=0 fora do total, desconhecido = null + aviso (nunca zero silencioso).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const MC = require('../static/menu-core.js');
const DATA = require('../static/nutrition-data.js');

function frangoRecipe() {
    return {
        id: 'frango.json', titulo: 'Frango', porcoes: 4, tipo: 'proteina',
        ingredientes: [{ nome: 'Peito de frango', quantidade: [{ quantidade: 1, unidade_de_medida: 'kg' }] }],
        modo_de_preparo: ['Assar.'], fonte: 'x'
    };
}

function ing(nome, quantidade, unidade) {
    return { nome: nome, quantidade: [{ quantidade: quantidade, unidade_de_medida: unidade || 'g' }] };
}

// ================= chave normalizada (paridade com python norm_key) =================
test('nutritionKey: minúscula, sem acento, pontuação vira espaço', () => {
    assert.equal(MC.nutritionKey('Pimenta-do-reino'), 'pimenta do reino');
    assert.equal(MC.nutritionKey('Açafrão (cúrcuma)'), 'acafrao curcuma');
    assert.equal(MC.nutritionKey('  Grão-de-bico  '), 'grao de bico');
    assert.equal(MC.nutritionKey('½ xícara'), '12 xicara');
    assert.equal(MC.nutritionKey(null), '');
});

// ================= resolução de nomes =================
test('resolveNutrition: nome exato e sinônimos', () => {
    for (const [nome, chave] of [
        ['Peito de frango', 'peito de frango'],
        ['frango peito', 'peito de frango'],
        ['peito de frango sem pele', 'peito de frango'],
        ['mandioquinha', 'batata baroa'],
        ['tomate', 'tomate'],
        ['tomate cereja', 'tomate cereja'],
        ['salmão', 'postas de salmao'],
        ['mussarela', 'queijo mucarela']
    ]) {
        const r = MC.resolveNutrition(nome, DATA);
        assert.equal(r.tipo, 'alimento', nome);
        assert.equal(r.chave, chave, nome);
        assert.ok(r.valor && r.valor.por_100g, nome);
    }
});

test('resolveNutrition: nomes descritivos das receitas', () => {
    for (const [nome, chave] of [
        ['Mandioquinha (batata-baroa) descascada e picada', 'batata baroa'],
        ['Pimentão vermelho picado', 'pimentao vermelho'],
        ['Tomate italiano maduro', 'tomate italiano'],
        ['Água suficiente para cobrir na panela + cerca de ½ xícara (chá) da água do cozimento reservada', 'agua']
    ]) {
        const r = MC.resolveNutrition(nome, DATA);
        assert.equal(r.tipo, 'alimento', nome);
        assert.equal(r.chave, chave, nome);
    }
});

test('resolveNutrition: ignorados e compostos não casam por prefixo', () => {
    assert.equal(MC.resolveNutrition('Chimichurri', DATA).tipo, 'ignorado');
    assert.equal(MC.resolveNutrition('Temperos a gosto', DATA).tipo, 'ignorado');
    assert.equal(MC.resolveNutrition('Temperos a gosto: cheiro-verde, pimenta-do-reino ou noz-moscada', DATA).tipo, 'ignorado');
    // "leite de coco" não pode virar "leite"; "óleo de soja" não pode virar azeite.
    assert.equal(MC.resolveNutrition('Leite de coco', DATA).tipo, null);
    assert.equal(MC.resolveNutrition('Óleo de soja', DATA).tipo, null);
    assert.equal(MC.resolveNutrition('', DATA).tipo, null);
});

test('resolveNutrition: usa globalThis.FoodMenuNutrition quando data é omitido', () => {
    assert.equal(MC.resolveNutrition('tomate').tipo, null);
    globalThis.FoodMenuNutrition = DATA;
    try {
        assert.equal(MC.resolveNutrition('tomate').tipo, 'alimento');
        const got = MC.nutritionForIngredients([ing('Peito de frango', 100)]);
        assert.equal(got.total.kcal, 119);
    } finally {
        delete globalThis.FoodMenuNutrition;
    }
});

// ================= gramas -> nutrientes =================
test('nutritionForGrams: calcula por 100 g e respeita parte_comestivel', () => {
    const frango = DATA.alimentos['peito de frango'];
    const got = MC.nutritionForGrams(frango, 200);
    assert.equal(got.kcal, 238);
    assert.equal(got.proteina_g, 43);
    assert.equal(got.sodio_mg, 112);

    // Banana-da-terra: 200 g com casca -> 140 g comestíveis (parte_comestivel 0,7).
    const banana = DATA.alimentos['banana da terra'];
    assert.equal(MC.nutritionForGrams(banana, 200).kcal, 179.2);
});

test('nutritionForGrams: zero, negativo e texto não somam', () => {
    const frango = DATA.alimentos['peito de frango'];
    for (const v of [0, -10, 'x', null, undefined]) {
        const got = MC.nutritionForGrams(frango, v);
        for (const k of MC.NUTRIENT_KEYS) assert.equal(got[k], 0, String(v) + ' / ' + k);
    }
});

// ================= receita / ingredientes =================
test('nutritionForIngredients: soma quantidades, ignora a gosto/qtd 0', () => {
    const got = MC.nutritionForIngredients([
        ing('Peito de frango', 1, 'kg'),
        ing('Sal', 0, 'a gosto')
    ], DATA);
    assert.equal(got.total.kcal, 1190);
    assert.equal(got.total.proteina_g, 215);
    assert.equal(got.total.sodio_mg, 560);
    assert.deepEqual(got.avisos, []);
    assert.deepEqual(got.sem_estimativa, []);
});

test('nutritionForIngredients: desconhecido vira null + aviso (nunca zero silencioso)', () => {
    const sozinho = MC.nutritionForIngredients([ing('Leite de coco', 200)], DATA);
    assert.equal(sozinho.total, null);
    assert.deepEqual(sozinho.avisos, [{ nome: 'Leite de coco', motivo: 'desconhecido', detalhe: '' }]);

    const misto = MC.nutritionForIngredients([ing('Peito de frango', 100), ing('Leite de coco', 100)], DATA);
    assert.equal(misto.total.kcal, 119);
    assert.equal(misto.avisos.length, 1);
    assert.equal(misto.avisos[0].nome, 'Leite de coco');
});

test('nutritionForIngredients: ignorado fica fora do total e entra em sem_estimativa/avisos', () => {
    const got = MC.nutritionForIngredients([
        ing('Peito de frango', 100),
        ing('Chimichurri', 1, 'colher de sopa')
    ], DATA);
    assert.equal(got.total.kcal, 119);
    assert.deepEqual(got.sem_estimativa, ['Chimichurri']);
    assert.deepEqual(got.avisos, [{
        nome: 'Chimichurri', motivo: 'ignorado',
        detalhe: DATA.ignorados.chimichurri
    }]);
});

test('nutritionForRecipe: aplica o fator de escala', () => {
    const recipe = frangoRecipe();
    const meia = MC.nutritionForRecipe(recipe, 0.5, DATA);
    assert.equal(meia.total.kcal, 595);
    assert.equal(meia.total.proteina_g, 107.5);
    const nada = MC.nutritionForRecipe(recipe, 0, DATA);
    assert.equal(nada.total, null);
    const nulo = MC.nutritionForRecipe(recipe, null, DATA);
    assert.equal(nulo.total, null);
});

// ================= cardápio =================
test('nutritionForCardapio: soma por pessoa e total, respeitando k (via ingredientes escalados)', () => {
    const state = {
        pessoas: [
            { id: 'p1', nome: 'Ana', refeicoes_por_pessoa: 2 },
            { id: 'p2', nome: 'Bia', refeicoes_por_pessoa: 2 }
        ],
        refeicoes: [
            { refeicao_id: 'r1', nome: 'Almoço', pessoa_id: 'p1', repeticoes: 2, receitas: [{ file_id: 'frango.json', gramas_por_refeicao: 350 }] },
            { refeicao_id: 'r2', nome: 'Janta', pessoa_id: 'p2', repeticoes: 1, receitas: [{ file_id: 'frango.json', gramas_por_refeicao: 175 }] }
        ]
    };
    const cardapio = MC.buildCardapioV3(state, () => frangoRecipe(), '2026-12-18T00:00:00.000Z');
    const got = MC.nutritionForCardapio(cardapio, DATA);

    // W frango = 1000*0.7 = 700. r1: (350*2)/700 = 1 -> 1190 kcal; r2: 175/700 = 0.25 -> 297.5 kcal.
    const ana = got.por_pessoa.find(p => p.pessoa_id === 'p1');
    const bia = got.por_pessoa.find(p => p.pessoa_id === 'p2');
    assert.equal(ana.nome, 'Ana');
    assert.equal(ana.nutrientes.kcal, 1190);
    assert.equal(bia.nutrientes.kcal, 297.5);
    assert.equal(got.total.kcal, 1487.5);
    assert.equal(got.total.proteina_g, 268.75);
    assert.deepEqual(got.avisos, []);
});

test('nutritionForCardapio: agrega avisos sem contar desconhecidos e é determinístico', () => {
    const cardapio = {
        versao: 3,
        pessoas: [{ id: 'p1', nome: 'Ana', refeicoes_por_pessoa: 1 }],
        refeicoes: [{
            refeicao_id: 'r1', nome: 'Almoço', pessoa_id: 'p1', repeticoes: 1,
            receitas: [{
                file_id: 'x.json', titulo: 'Mistura', tipo: 'proteina', porcoes: 1,
                ingredientes: [ing('Peito de frango', 100), ing('Leite de coco', 100)]
            }]
        }]
    };
    const a = MC.nutritionForCardapio(cardapio, DATA);
    const b = MC.nutritionForCardapio(cardapio, DATA);
    assert.deepEqual(a, b);
    assert.equal(a.por_pessoa[0].nutrientes.kcal, 119);
    assert.equal(a.total.kcal, 119);
    assert.deepEqual(a.avisos, [{ nome: 'Leite de coco', motivo: 'desconhecido', detalhe: '' }]);
});

test('nutritionForCardapio: retrocompatível com v1 (com e sem ingredientes)', () => {
    const v1 = [{
        nome: 'Refeição 1', porcoes_desejadas: 2,
        receitas: [{
            titulo: 'Frango', porcoes: 4,
            ingredientes: [ing('Peito de frango', 500)]
        }]
    }];
    const got = MC.nutritionForCardapio(v1, DATA);
    assert.equal(got.total.kcal, 595);
    assert.deepEqual(got.por_pessoa, []);

    const semIngredientes = MC.nutritionForCardapio([{
        nome: 'Refeição 1', porcoes_desejadas: 2,
        receitas: [{ titulo: 'Frango', porcoes: 4 }]
    }], DATA);
    assert.equal(semIngredientes.total, null);
    assert.deepEqual(semIngredientes.avisos, []);
});
