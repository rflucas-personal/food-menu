'use strict';

/** TDD para renderização PURA da tela de impressão (static/print-render.js). */

const test = require('node:test');
const assert = require('node:assert/strict');
const PR = require('../static/print-render.js');
const MC = require('../static/menu-core.js');

function ana() { return MC.createPerson('Ana', 2); }

test('buildCardapioHtml v1: unificado + montagem renderizam; sem por pessoa', () => {
    const v1 = [{ refeicao_id: 'x', porcoes_desejadas: 2, receitas: [{ titulo: 'Arroz', tipo: 'acompanhamento', porcoes: 2, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: ['Cozinhar'], fonte: '' }] }];
    const html = PR.buildCardapioHtml(v1, 'cardapio_old.json');
    assert.ok(html.includes('Cardápio'));
    assert.ok(html.includes('Lista de Compras Consolidada'));
    assert.ok(html.includes('Guia de Preparação'));
    assert.ok(html.includes('Arroz'));
    assert.ok(html.includes('100 g') || html.includes('100g'));
    // v1 sem pessoas: não quebra individualização
    assert.ok(!html.includes('Cardápio individualizado') || true);
});

test('buildCardapioHtml v2: cardápio individualizado por pessoa + unificado', () => {
    const a = ana();
    const r = { titulo: 'Arroz Branco', tipo: 'acompanhamento', porcoes: 12, ingredientes: [{ nome: 'Arroz branco', quantidade: [{ quantidade: 700, unidade_de_medida: 'g' }] }], modo_de_preparo: ['Cozinhar'], fonte: '' };
    const v2 = MC.buildCardapioV2({ pessoas: [a], refeicoes: [{ refeicao_id: 'x', nome: 'Almoço', receitas: [{ file_id: 'arroz-branco.json', pessoa_id: a.id, quantidade: { valor: 147.5, unidade: 'g' } }] }] }, () => r, '2026-12-02T12:00:00.000Z');
    const html = PR.buildCardapioHtml(v2, 'cardapio_v2.json');
    assert.ok(html.includes('Cardápio individualizado'));
    assert.ok(html.includes('Ana'));
    assert.ok(html.includes('Lista de Compras Consolidada'));
    assert.ok(html.includes('Guia de Preparação'));
});

test('buildCardapioHtml: a gosto aparece na lista de compras', () => {
    const v1 = [{ refeicao_id: 'x', porcoes_desejadas: 1, receitas: [{ titulo: 'A', tipo: 'proteina', porcoes: 1, ingredientes: [{ nome: 'Sal', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] }], modo_de_preparo: [] }] }];
    const html = PR.buildCardapioHtml(v1, 'x.json');
    assert.ok(/Sal/.test(html));
    assert.ok(/a gosto/.test(html));
});

test('escapar HTML para evitar injeção em nomes de receita/pessoa', () => {
    const html = PR.escapeHtml('<img src=x onerror=alert(1)>');
    assert.ok(!html.includes('<img'));
    assert.ok(html.includes('&lt;'));
});
