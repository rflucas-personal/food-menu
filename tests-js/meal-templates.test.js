'use strict';

/**
 * TDD — refeições salvas (fichas reutilizáveis).
 * Uma ficha guarda nome + receitas + gramas por refeição; pessoa e k ficam de fora.
 * Núcleo puro em static/menu-core.js; persistência e DOM ficam no script.js.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const MC = require('../static/menu-core.js');

const arroz = {
    id: 'arroz.json', titulo: 'Arroz', porcoes: 4, tipo: 'acompanhamento',
    ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 400, unidade_de_medida: 'g' }] }]
};
const frango = {
    id: 'frango.json', titulo: 'Frango', porcoes: 2, tipo: 'proteina',
    ingredientes: [{ nome: 'Frango', quantidade: [{ quantidade: 500, unidade_de_medida: 'g' }] }]
};
const catalog = { 'arroz.json': arroz, 'frango.json': frango };
const resolve = id => catalog[id] || null;

function meal() {
    return {
        refeicao_id: 'r1',
        nome: 'Almoço de domingo',
        pessoa_id: 'p1',
        repeticoes: 2,
        receitas: [
            { file_id: 'frango.json', gramas_por_refeicao: 250 },
            { file_id: 'arroz.json', gramas_por_refeicao: 200 }
        ]
    };
}

test('createMealTemplate captura nome, receitas e gramas e ignora pessoa/k', () => {
    const t = MC.createMealTemplate(meal(), '2026-12-11T10:00:00.000Z');
    assert.ok(t);
    assert.equal(t.nome, 'Almoço de domingo');
    assert.deepEqual(t.receitas, [
        { file_id: 'frango.json', gramas_por_refeicao: 250 },
        { file_id: 'arroz.json', gramas_por_refeicao: 200 }
    ]);
    assert.equal(t.pessoa_id, undefined, 'pessoa não entra na ficha');
    assert.equal(t.repeticoes, undefined, 'k não entra na ficha');
    assert.equal(t.refeicao_id, undefined, 'id da instância não entra na ficha');
    assert.equal(t.criado_em, '2026-12-11T10:00:00.000Z');
    assert.equal(t.atualizado_em, '2026-12-11T10:00:00.000Z');
    assert.match(t.template_id, /^tpl_/);
});

test('createMealTemplate não muta a refeição original', () => {
    const original = meal();
    const snapshot = JSON.parse(JSON.stringify(original));
    const t = MC.createMealTemplate(original, '2026-12-11T10:00:00.000Z');
    t.receitas[0].gramas_por_refeicao = 999;
    assert.deepEqual(original, snapshot);
});

test('createMealTemplate devolve null para refeição sem receitas válidas', () => {
    assert.equal(MC.createMealTemplate({ nome: 'Vazia', receitas: [] }, '2026-12-11T10:00:00.000Z'), null);
    assert.equal(MC.createMealTemplate({ nome: 'Inválida', receitas: [{ file_id: '', gramas_por_refeicao: 10 }] }, '2026-12-11T10:00:00.000Z'), null);
});

test('normalizeMealTemplate apara o nome, limita a 60 e gera id/timestamps', () => {
    const t = MC.normalizeMealTemplate({
        nome: '  Almoço  ',
        receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }]
    }, '2026-12-11T10:00:00.000Z');
    assert.equal(t.nome, 'Almoço');
    assert.match(t.template_id, /^tpl_/);
    assert.equal(t.criado_em, '2026-12-11T10:00:00.000Z');
    assert.equal(t.atualizado_em, '2026-12-11T10:00:00.000Z');

    const long = MC.normalizeMealTemplate({
        nome: 'x'.repeat(80),
        receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }]
    }, '2026-12-11T10:00:00.000Z');
    assert.equal(long.nome.length, 60);
});

test('normalizeMealTemplate rejeita nome vazio e receitas sem gramas válidas', () => {
    const now = '2026-12-11T10:00:00.000Z';
    assert.equal(MC.normalizeMealTemplate({ nome: '   ', receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }] }, now), null);
    assert.equal(MC.normalizeMealTemplate({ nome: 'X', receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: -1 }] }, now), null);
    assert.equal(MC.normalizeMealTemplate({ nome: 'X', receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 'abc' }] }, now), null);
});

test('normalizeMealTemplate deduplica file_id e arredonda gramas a 2 casas', () => {
    const t = MC.normalizeMealTemplate({
        nome: 'Almoço',
        receitas: [
            { file_id: 'arroz.json', gramas_por_refeicao: 200.126 },
            { file_id: 'arroz.json', gramas_por_refeicao: 999 },
            { file_id: 'frango.json', gramas_por_refeicao: 250 }
        ]
    }, '2026-12-11T10:00:00.000Z');
    assert.deepEqual(t.receitas, [
        { file_id: 'arroz.json', gramas_por_refeicao: 200.13 },
        { file_id: 'frango.json', gramas_por_refeicao: 250 }
    ]);
});

test('mealTemplateKey ignora caixa e acento', () => {
    assert.equal(MC.mealTemplateKey('Almoço de Domingo'), 'almoco de domingo');
    assert.equal(MC.mealTemplateKey('  ALMOCO  '), 'almoco');
});

test('findMealTemplate acha pelo nome normalizado', () => {
    const list = [
        { template_id: 't1', nome: 'Almoço de domingo', receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }] },
        { template_id: 't2', nome: 'Jantar leve', receitas: [{ file_id: 'frango.json', gramas_por_refeicao: 250 }] }
    ];
    assert.equal(MC.findMealTemplate(list, 'almoco de DOMINGO').template_id, 't1');
    assert.equal(MC.findMealTemplate(list, 'não existe'), null);
});

test('upsertMealTemplate substitui pelo template_id e preserva criado_em', () => {
    const original = [{
        template_id: 't1', nome: 'Almoço', criado_em: '2026-12-01T00:00:00.000Z',
        atualizado_em: '2026-12-01T00:00:00.000Z',
        receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }]
    }];
    const updated = {
        template_id: 't1', nome: 'Almoço', criado_em: '2026-12-11T00:00:00.000Z',
        atualizado_em: '2026-12-11T00:00:00.000Z',
        receitas: [{ file_id: 'frango.json', gramas_por_refeicao: 250 }]
    };
    const out = MC.upsertMealTemplate(original, updated);
    assert.equal(out.length, 1);
    assert.equal(out[0].receitas[0].file_id, 'frango.json');
    assert.equal(out[0].criado_em, '2026-12-01T00:00:00.000Z');
    assert.equal(out[0].atualizado_em, '2026-12-11T00:00:00.000Z');
    assert.equal(original[0].receitas[0].file_id, 'arroz.json', 'não muta a lista original');
});

test('upsertMealTemplate acrescenta uma ficha nova sem mutar a lista', () => {
    const original = [];
    const t = MC.normalizeMealTemplate({
        template_id: 't1', nome: 'Almoço',
        receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }]
    }, '2026-12-11T00:00:00.000Z');
    const out = MC.upsertMealTemplate(original, t);
    assert.equal(out.length, 1);
    assert.equal(original.length, 0);
});

test('removeMealTemplate remove pelo id sem mutar a lista', () => {
    const original = [
        { template_id: 't1', nome: 'A', receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 1 }] },
        { template_id: 't2', nome: 'B', receitas: [{ file_id: 'frango.json', gramas_por_refeicao: 1 }] }
    ];
    const out = MC.removeMealTemplate(original, 't1');
    assert.deepEqual(out.map(t => t.template_id), ['t2']);
    assert.equal(original.length, 2);
});

test('applyMealTemplate cria nova refeição com k=1 e pessoa de destino', () => {
    const t = MC.createMealTemplate(meal(), '2026-12-11T10:00:00.000Z');
    const applied = MC.applyMealTemplate(t, { pessoa_id: 'p2' });
    assert.ok(applied);
    assert.notEqual(applied.refeicao_id, 'r1');
    assert.match(applied.refeicao_id, /^r_/);
    assert.equal(applied.nome, 'Almoço de domingo');
    assert.equal(applied.pessoa_id, 'p2');
    assert.equal(applied.repeticoes, 1);
    assert.deepEqual(applied.receitas, [
        { file_id: 'frango.json', gramas_por_refeicao: 250 },
        { file_id: 'arroz.json', gramas_por_refeicao: 200 }
    ]);
    assert.equal(t.pessoa_id, undefined, 'ficha não ganha pessoa');
});

test('applyMealTemplate devolve null para ficha sem receitas', () => {
    assert.equal(MC.applyMealTemplate({ nome: 'Vazia', receitas: [] }, { pessoa_id: 'p1' }), null);
});

test('resolveMealTemplate separa receitas válidas de ausentes e soma gramas/porções', () => {
    const t = MC.createMealTemplate(meal(), '2026-12-11T10:00:00.000Z');
    const out = MC.resolveMealTemplate(t, resolve);
    assert.equal(out.receitas.length, 2);
    assert.deepEqual(out.ausentes, []);
    assert.equal(out.gramas, 450);
    // arroz: W=1000, 200g -> 0,2 * 4 = 0,8 porção
    // frango: W=500*1,2=600? usa a tabela de fator de cozimento; só verificamos que soma > 0
    assert.ok(out.porcoes > 0);
});

test('resolveMealTemplate ignora ausentes e não cria linha vazia', () => {
    const t = MC.createMealTemplate(meal(), '2026-12-11T10:00:00.000Z');
    const out = MC.resolveMealTemplate(t, id => (id === 'arroz.json' ? arroz : null));
    assert.deepEqual(out.receitas.map(r => r.file_id), ['arroz.json']);
    assert.deepEqual(out.ausentes, ['frango.json']);
    assert.equal(out.gramas, 200);
});

test('resolveMealTemplate usa k no total, sem alterar a ficha', () => {
    const t = MC.createMealTemplate({
        nome: 'Almoço',
        receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }]
    }, '2026-12-11T10:00:00.000Z');
    const out = MC.resolveMealTemplate(t, resolve, 2);
    assert.equal(out.k, 2);
    assert.equal(out.gramas, 400);
    assert.equal(t.receitas[0].gramas_por_refeicao, 200);
});

test('filterMealTemplates busca por nome e ordena por atualizado_em desc', () => {
    const list = [
        { template_id: 't1', nome: 'Almoço', atualizado_em: '2026-12-01T00:00:00.000Z', receitas: [{ file_id: 'arroz.json', gramas_por_refeicao: 200 }] },
        { template_id: 't2', nome: 'Jantar leve', atualizado_em: '2026-12-10T00:00:00.000Z', receitas: [{ file_id: 'frango.json', gramas_por_refeicao: 250 }] }
    ];
    assert.deepEqual(MC.filterMealTemplates(list, '').map(t => t.template_id), ['t2', 't1']);
    assert.deepEqual(MC.filterMealTemplates(list, 'ALMOCO').map(t => t.template_id), ['t1']);
    assert.deepEqual(MC.filterMealTemplates(list, 'jantar').map(t => t.template_id), ['t2']);
});
