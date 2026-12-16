'use strict';

/**
 * TDD — link compartilhável autocontido para impressão:
 *   print.html#d=gz.<base64url(gzip(JSON))>
 * O fragmento nunca vai ao servidor; gzip mantém o link curto.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const PS = require('../static/print-source.js');

const ROOT = path.join(__dirname, '..');

const cardapio = {
    versao: 3,
    gerado_em: '2026-12-15T12:00:00.000Z',
    pessoas: [{ id: 'p1', nome: 'Ana — Ação', refeicoes_por_pessoa: 2 }],
    refeicoes: [{
        refeicao_id: 'r1', nome: 'Almoço', pessoa_id: 'p1', repeticoes: 1,
        receitas: [{
            file_id: 'frango.json', gramas_por_refeicao: 300, gramas_total: 300,
            titulo: 'Frango à Parmegiana', tipo: 'proteina',
            ingredientes: [{ nome: 'Frango', quantidade: [{ quantidade: 1, unidade_de_medida: 'kg' }] }],
            modo_de_preparo: ['Tempere.', 'Asse.']
        }]
    }]
};

const hasCompression = typeof CompressionStream === 'function' && typeof Response === 'function';

test('encode/decode gzip round-trip preserva acentos e estrutura v3', { skip: !hasCompression }, async () => {
    const enc = await PS.encodeSharePayload(cardapio);
    assert.equal(enc.codec, 'gzip');
    assert.ok(enc.payload.startsWith('gz.'), 'prefixo gz.');
    assert.ok(enc.bytes < enc.jsonBytes, 'gzip menor que o JSON');

    const dec = await PS.decodeSharePayload(enc.payload);
    assert.equal(dec.ok, true);
    assert.deepEqual(dec.value, cardapio);
    assert.equal(dec.value.pessoas[0].nome, 'Ana — Ação');
});

test('fallback u.<base64url> funciona sem CompressionStream', async () => {
    const enc = await PS.encodeSharePayload(cardapio, { compress: false });
    assert.equal(enc.codec, 'utf8');
    assert.ok(enc.payload.startsWith('u.'));
    const dec = await PS.decodeSharePayload(enc.payload);
    assert.equal(dec.ok, true);
    assert.deepEqual(dec.value, cardapio);
});

test('fragmento #d= vira kind share e resolvePrintRequest decodifica', async () => {
    const enc = await PS.encodeSharePayload(cardapio);
    const req = PS.parsePrintRequest('', null, '#d=' + enc.payload);
    assert.deepEqual(req, { kind: 'share', payload: enc.payload, source: 'hash' });

    const resolved = await PS.resolvePrintRequest('', null, '#d=' + enc.payload);
    assert.equal(resolved.kind, 'inline');
    assert.deepEqual(resolved.cardapio, cardapio);
});

test('?d= na query também é aceito (compatibilidade)', async () => {
    const enc = await PS.encodeSharePayload(cardapio);
    const resolved = await PS.resolvePrintRequest('?d=' + encodeURIComponent(enc.payload), null, '');
    assert.equal(resolved.kind, 'inline');
    assert.deepEqual(resolved.cardapio, cardapio);
});

test('gzip sem prefixo é reconhecido pela assinatura 1f 8b', async () => {
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(cardapio), 'utf8'));
    const payload = gz.toString('base64url');
    const dec = await PS.decodeSharePayload(payload);
    assert.equal(dec.ok, true);
    assert.deepEqual(dec.value, cardapio);
});

test('link corrompido/truncado retorna invalid sem lançar', async () => {
    const bad = await PS.resolvePrintRequest('', null, '#d=gz.abc');
    assert.equal(bad.kind, 'invalid');
    assert.match(bad.error, /inválido|incompleto|base64/i);

    const empty = await PS.resolvePrintRequest('', null, '#d=gz.');
    assert.equal(empty.kind, 'invalid');
});

test('link antigo ?base64= continua inline e ?src=localstorage continua local', async () => {
    const b64 = Buffer.from(JSON.stringify(cardapio), 'utf8').toString('base64');
    assert.equal(PS.parsePrintRequest('?base64=' + encodeURIComponent(b64), null).kind, 'inline');
    assert.deepEqual(PS.parsePrintRequest('?src=localstorage', null), { kind: 'local', key: 'food-menu:last-print' });
});

test('buildShareUrl aponta para print.html#d= e cabe em <8 KB no cardápio real', async () => {
    const file = path.join(ROOT, 'cardapios', 'cardapio_20260426_172433.json');
    const real = JSON.parse(fs.readFileSync(file, 'utf8'));
    const info = await PS.buildShareUrl('https://rflucas-personal.github.io/food-menu/index.html', real);
    assert.ok(info.url.startsWith('https://rflucas-personal.github.io/food-menu/print.html#d='));
    assert.ok(info.payload.startsWith('gz.'));
    assert.ok(info.length < 8192, `link com ${info.length} bytes`);
});
