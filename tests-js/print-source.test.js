'use strict';

/** TDD — static/print-source.js: resolução PURA da origem do cardápio para impressão em produção. */

const test = require('node:test');
const assert = require('node:assert/strict');
const PS = require('../static/print-source.js');

test('?file= / ?url= -> kind url', () => {
    assert.deepEqual(PS.parsePrintRequest('?file=cardapios/cardapio_x.json', null), { kind: 'url', url: 'cardapios/cardapio_x.json' });
    assert.equal(PS.parsePrintRequest('?url=https%3A%2F%2Fraw.githubusercontent.com%2Fa%2Fb%2Fmain%2Fx.json', null).kind, 'url');
    assert.equal(PS.parsePrintRequest('?file=https%3A%2F%2Fraw.githubusercontent.com%2Fa%2Fb%2Fmain%2Fx.json', null).url, 'https://raw.githubusercontent.com/a/b/main/x.json');
});

test('?data= / ?json= JSON inline -> kind inline (JSON puro + URL-encoded)', () => {
    const cardapio = { versao: 3, pessoas: [], refeicoes: [] };
    assert.deepEqual(PS.parsePrintRequest('?data=' + JSON.stringify(cardapio), null), { kind: 'inline', cardapio, source: 'inline' });
    const enc = encodeURIComponent(JSON.stringify(cardapio));
    assert.equal(PS.parsePrintRequest('?json=' + enc, null).kind, 'inline');
    assert.deepEqual(PS.parsePrintRequest('?data=' + enc, null).cardapio, cardapio);
    // v1 array inline
    assert.deepEqual(PS.parsePrintRequest('?data=' + encodeURIComponent('[{"receitas":[]}]'), null).cardapio, [{ receitas: [] }]);
});

test('?base64= JSON inline base64 (URL-safe) -> kind inline', () => {
    const cardapio = { versao: 3, pessoas: [{ id: 'p', nome: 'Ana', refeicoes_por_pessoa: 1 }], refeicoes: [] };
    const b64 = Buffer.from(JSON.stringify(cardapio), 'utf8').toString('base64');
    assert.equal(PS.parsePrintRequest('?base64=' + encodeURIComponent(b64), null).kind, 'inline');
    assert.deepEqual(PS.parsePrintRequest('?base64=' + encodeURIComponent(b64), null).cardapio, cardapio);
    // URL-safe variant
    const safe = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    assert.equal(PS.parsePrintRequest('?base64=' + safe, null).kind, 'inline');
});

test('inline inválido -> kind invalid (não quebra)', () => {
    assert.equal(PS.parsePrintRequest('?data=not-json{{{', null).kind, 'invalid');
});

test('?src=localstorage / ?src=last / ?local=1 / ?key= -> kind local', () => {
    assert.deepEqual(PS.parsePrintRequest('?src=localstorage', null), { kind: 'local', key: 'food-menu:last-print' });
    assert.equal(PS.parsePrintRequest('?src=last', null).key, 'food-menu:last-print');
    assert.equal(PS.parsePrintRequest('?local=1', null).kind, 'local');
    assert.equal(PS.parsePrintRequest('?key=minha-key', null).key, 'minha-key');
    assert.equal(PS.parsePrintRequest('?src=localstorage&key=foo', null).key, 'foo');
});

test('sem params -> kind none', () => { assert.equal(PS.parsePrintRequest('', null).kind, 'none'); assert.equal(PS.parsePrintRequest('?x=1', null).kind, 'none'); });

test('readLocal lê storage; fallback key; JSON inválido -> !ok; sem storage -> !ok', () => {
    const store = { getItem(k) { if (k === 'food-menu:last-print') return JSON.stringify({ versao: 3 }); if (k === 'food-menu:last-cardapio') return JSON.stringify({ versao: 3, alt: true }); return null; } };
    assert.deepEqual(PS.readLocal('food-menu:last-print', store), { ok: true, value: { versao: 3 } });
    assert.equal(PS.readLocal('food-menu:last-print', { getItem() { return 'not json'; } }).ok, false);
    assert.equal(PS.readLocal('x', null).ok, false);
});

test('DEFAULT_LOCAL_KEY food-menu:last-print', () => { assert.equal(PS.DEFAULT_LOCAL_KEY, 'food-menu:last-print'); });
