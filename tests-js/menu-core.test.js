'use strict';

/**
 * Testes TDD para static/menu-core.js — núcleo PURO (sem DOM, sem fetch).
 * Cada teste nomeia a quebra que pega. Expectativas literais derivadas à mão.
 * (@test-driven-development + writing-good-tests.md)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const MC = require('../static/menu-core.js');

// ----- fixtures reais (espelham recipes/*.json) -----
function arrozBranco() {
    return {
        id: 'arroz-branco.json',
        titulo: 'Arroz Branco',
        porcoes: 12,
        tipo: 'acompanhamento',
        ingredientes: [
            { nome: 'Arroz branco', quantidade: [{ quantidade: 700, unidade_de_medida: 'g' }] },
            { nome: 'Alho', quantidade: [{ quantidade: 4, unidade_de_medida: 'dentes' }] },
            { nome: 'Óleo ou Azeite', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] },
            { nome: 'Sal', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] }
        ],
        modo_de_preparo: ['Refogar.', 'Cozinhar.'],
        fonte: ''
    };
}
function frangoSimples() {
    return {
        id: 'frango.json',
        titulo: 'Frango',
        porcoes: 4,
        tipo: 'proteina',
        ingredientes: [{ nome: 'Peito de frango', quantidade: [{ quantidade: 1, unidade_de_medida: 'kg' }] }],
        modo_de_preparo: ['Assar.'],
        fonte: 'x'
    };
}

// ================= round2 =================
test('round2 arredonda a 2 casas (quebra: perder precisão ou NaN)', () => {
    assert.equal(MC.round2(1.005), 1.0); // float 1.00499.. -> 1.0 (JS); não exige half-up de binário
    assert.equal(MC.round2(1.2345), 1.23);
    assert.equal(MC.round2(1.2355), 1.24);
    assert.equal(MC.round2(0.1 + 0.2), 0.3);
    assert.equal(MC.round2(2), 2);
});

// ================= unitToGrams (espelho de portion_calculator.parse_unit_to_grams) =================
test('unitToGrams: kg/g -> gramas', () => {
    assert.deepEqual(MC.unitToGrams('kg', 1, 'X'), { gramas: 1000, recognized: true });
    assert.deepEqual(MC.unitToGrams('g', 250, 'X'), { gramas: 250, recognized: true });
    assert.deepEqual(MC.unitToGrams('kg', 1.5, 'X'), { gramas: 1500, recognized: true });
});
test('unitToGrams: ml/l ~ água 1g/ml', () => {
    assert.equal(MC.unitToGrams('ml', 100, 'X').gramas, 100);
    assert.equal(MC.unitToGrams('l', 1, 'X').gramas, 1000);
    assert.equal(MC.unitToGrams('litro', 2, 'X').gramas, 2000);
});
test('unitToGrams: xícara/colheres/dentes/lata/maço (tabela UNIT_MAP)', () => {
    assert.equal(MC.unitToGrams('xícara', 1, 'X').gramas, 150);
    assert.equal(MC.unitToGrams('xicara', 2, 'X').gramas, 300);
    assert.equal(MC.unitToGrams('colher de sopa', 1, 'X').gramas, 15);
    assert.equal(MC.unitToGrams('colher', 1, 'X').gramas, 15); // colher -> colher de sopa
    assert.equal(MC.unitToGrams('colher de chá', 1, 'X').gramas, 5);
    assert.equal(MC.unitToGrams('colher de sobremesa', 1, 'X').gramas, 10);
    assert.equal(MC.unitToGrams('dentes', 4, 'Alho').gramas, 20); // dente=5
    assert.equal(MC.unitToGrams('lata', 1, 'X').gramas, 400);
    assert.equal(MC.unitToGrams('maço', 1, 'X').gramas, 150);
});
test('unitToGrams: rasa/cheia removidas + "e meia" x1.5', () => {
    assert.equal(MC.unitToGrams('colher de sopa rasa', 1, 'X').gramas, 15);
    assert.equal(MC.unitToGrams('xícara cheia', 1, 'X').gramas, 150);
    assert.equal(MC.unitToGrams('colher de sopa e meia', 1, 'X').gramas, 22.5);
});
test('unitToGrams: "a gosto"/q.b./qtd=0 -> 0 reconhecido; não escala', () => {
    assert.deepEqual(MC.unitToGrams('a gosto', 0, 'Sal'), { gramas: 0, recognized: true });
    assert.deepEqual(MC.unitToGrams('q.b.', 5, 'Sal'), { gramas: 0, recognized: true });
    assert.deepEqual(MC.unitToGrams('g', 0, 'Sal'), { gramas: 0, recognized: true });
});
test('unitToGrams: "(400 g)" / "kg (...)" no rótulo da unidade', () => {
    assert.equal(MC.unitToGrams('lata (400 g)', 1, 'X').gramas, 400);
    assert.equal(MC.unitToGrams('kg (10 filés)', 1, 'X').gramas, 1000);
});
test('unitToGrams: "un" -> peso estimado por ingrediente', () => {
    assert.equal(MC.unitToGrams('un', 1, 'Ovo').gramas, 60);
    assert.equal(MC.unitToGrams('unidade', 2, 'Cebola').gramas, 300);
    assert.equal(MC.unitToGrams('un', 1, 'Desconhecido XYZ').gramas, 120); // default
});
test('unitToGrams: unidade desconhecida -> 0 NÃO reconhecido', () => {
    assert.deepEqual(MC.unitToGrams('pitada mágica', 3, 'X'), { gramas: 0, recognized: false });
    assert.deepEqual(MC.unitToGrams('', 3, 'X'), { gramas: 0, recognized: false });
});

// ================= cookingFactor (espelho de get_cooking_factor) =================
test('cookingFactor: grãos 2.5, carnes 0.7, legumes 0.8, resto 1.0', () => {
    assert.equal(MC.cookingFactor('Arroz branco'), 2.5);
    assert.equal(MC.cookingFactor('Lentilha'), 2.5);
    assert.equal(MC.cookingFactor('Peito de frango'), 0.7);
    assert.equal(MC.cookingFactor('Carne moída'), 0.7);
    assert.equal(MC.cookingFactor('Cenoura'), 0.8);
    assert.equal(MC.cookingFactor('Sal'), 1.0);
    assert.equal(MC.cookingFactor('Azeite'), 1.0);
});

// ================= totalCookedGrams + gramsPerPortion =================
test('totalCookedGrams: soma bruto×fator; ignora 0/a gosto; multi-quantidade', () => {
    // arroz 700g*2.5=1750 + alho 4 dentes*5*1=20 + 0 + 0 = 1770
    assert.equal(MC.totalCookedGrams(arrozBranco()), 1770);
    assert.equal(MC.totalCookedGrams(frangoSimples()), 700); // 1000g*0.7
    assert.equal(MC.totalCookedGrams({ ingredientes: [] }), 0);
});
test('gramasPorPorcao: totalCooked/porcoes; ex arroz 1770/12=147.5', () => {
    assert.equal(MC.gramasPorPorcao(arrozBranco()), 147.5);
    assert.equal(MC.gramasPorPorcao(frangoSimples()), 175); // 700/4
});
test('gramasPorPorcao: cadeia de fallback persistido -> calculado -> tipo -> null', () => {
    const persisted = { ...arrozBranco(), gramas_por_porcao: 999 };
    assert.equal(MC.gramasPorPorcao(persisted), 999); // persistido vence
    const totalPersisted = { ...arrozBranco(), peso_cozido_total_g: 2400 };
    delete totalPersisted.gramas_por_porcao;
    assert.equal(MC.gramasPorPorcao(totalPersisted), 200); // 2400/12
    // sem ingredientes pesáveis -> fallback por tipo
    assert.equal(MC.gramasPorPorcao({ porcoes: 4, tipo: 'proteina', ingredientes: [] }), 150);
    assert.equal(MC.gramasPorPorcao({ porcoes: 4, tipo: 'acompanhamento', ingredientes: [] }), 150);
    assert.equal(MC.gramasPorPorcao({ porcoes: 4, tipo: 'complemento', ingredientes: [] }), 120);
    // sem nada e tipo desconhecido -> null (gramas desabilitada)
    assert.equal(MC.gramasPorPorcao({ porcoes: 4, tipo: 'x', ingredientes: [] }), null);
});
test('gramasPorPorcao: porcoes<=0 tratado como 1 (não divide por zero)', () => {
    assert.equal(MC.gramasPorPorcao({ ...frangoSimples(), porcoes: 0 }), 700);
});

// ================= scaleFactor =================
test('scaleFactor porção: valor/porcoesOriginais', () => {
    const a = { quantidade: { valor: 2, unidade: 'porcao' } };
    assert.equal(MC.scaleFactor(a, arrozBranco()), 2 / 12);
    assert.equal(MC.scaleFactor({ quantidade: { valor: 12, unidade: 'porcao' } }, arrozBranco()), 1);
});
test('scaleFactor grama: (valor/gpp)/porcoes == valor/totalCooked', () => {
    const recipe = arrozBranco(); // gpp=147.5 porcoes=12 totalCooked=1770
    const a = { quantidade: { valor: 147.5, unidade: 'g' } };
    assert.equal(MC.round2(MC.scaleFactor(a, recipe)), MC.round2(1 / 12)); // 1 porção em gramas
    assert.equal(MC.round2(MC.scaleFactor({ quantidade: { valor: 1770, unidade: 'g' } }, recipe)), 1); // prato inteiro
    // peso total desconhecido + sem fallback... sempre há fallback tipo; construir tipo inválido
    assert.equal(MC.scaleFactor({ quantidade: { valor: 100, unidade: 'g' } }, { porcoes: 4, tipo: 'x', ingredientes: [] }), null);
});
test('scaleFactor: valor<=0 ou inválido -> 0; porcoesOriginal<=0 -> 1', () => {
    assert.equal(MC.scaleFactor({ quantidade: { valor: 0, unidade: 'porcao' } }, arrozBranco()), 0);
    assert.equal(MC.scaleFactor({ quantidade: { valor: -5, unidade: 'g' } }, arrozBranco()), 0);
    assert.equal(MC.scaleFactor({ quantidade: { valor: 'abc', unidade: 'g' } }, arrozBranco()), 0);
    assert.equal(MC.scaleFactor({ quantidade: { valor: 1, unidade: 'porcao' } }, { ...arrozBranco(), porcoes: 0 }), 1);
});

// ================= scaleIngredients =================
test('scaleIngredients: número×fator 2dp; não-número passthrough; a gosto não escala; multi-quantidade; unidade preservada', () => {
    const ing = [
        { nome: 'Arroz', quantidade: [{ quantidade: 700, unidade_de_medida: 'g' }] },
        { nome: 'Sal', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] },
        { nome: 'Pimenta', quantidade: [{ quantidade: 'a gosto', unidade_de_medida: 'a gosto' }] },
        { nome: 'Molho', quantidade: [{ quantidade: 100, unidade_de_medida: 'ml' }, { quantidade: 1, unidade_de_medida: 'colher de sopa' }] }
    ];
    const out = MC.scaleIngredients(ing, 0.5);
    assert.equal(out[0].quantidade[0].quantidade, 350);
    assert.equal(out[0].quantidade[0].unidade_de_medida, 'g');
    assert.equal(out[1].quantidade[0].quantidade, 0); // a gosto não escala
    assert.equal(out[1].quantidade[0].unidade_de_medida, 'a gosto');
    assert.equal(out[2].quantidade[0].quantidade, 'a gosto'); // não-número passthrough
    // 'a gosto' com quantidade numérica >0 NUNCA escala (unidade manda)
    const ag = MC.scaleIngredients([{ nome: 'Sal', quantidade: [{ quantidade: 3, unidade_de_medida: 'a gosto' }] }], 5);
    assert.equal(ag[0].quantidade[0].quantidade, 3);
    assert.equal(out[3].quantidade[0].quantidade, 50); // multi-quantidade escala cada
    assert.equal(out[3].quantidade[1].quantidade, 0.5);
    assert.equal(out[3].quantidade[1].unidade_de_medida, 'colher de sopa');
    // entrada não mutada
    assert.equal(ing[0].quantidade[0].quantidade, 700);
});
test('scaleIngredients: arredonda 2 casas', () => {
    const out = MC.scaleIngredients([{ nome: 'X', quantidade: [{ quantidade: 1, unidade_de_medida: 'g' }] }], 1 / 3);
    assert.equal(out[0].quantidade[0].quantidade, 0.33);
});

// ================= porcoesGeradas / porcoesEquivalentes =================
test('porcoesGeradas: porcoesOriginal×fator 2dp', () => {
    assert.equal(MC.porcoesGeradas(arrozBranco(), 0.5), 6);
    assert.equal(MC.porcoesGeradas(arrozBranco(), 1 / 12), 1);
});
test('porcoesEquivalentes: porção->valor; grama->valor/gpp; progresso', () => {
    const r = arrozBranco(); // gpp=147.5
    assert.equal(MC.porcoesEquivalentes({ quantidade: { valor: 2, unidade: 'porcao' } }, r), 2);
    assert.equal(MC.porcoesEquivalentes({ quantidade: { valor: 147.5, unidade: 'g' } }, r), 1);
    assert.equal(MC.porcoesEquivalentes({ quantidade: { valor: 295, unidade: 'g' } }, r), 2);
});

// ================= Pessoas =================
test('Pessoa: create/normalize porcoes int>0 + nome; ids únicos', () => {
    const p = MC.createPerson('Ana', 2);
    assert.equal(p.nome, 'Ana');
    assert.equal(p.porcoes, 2);
    assert.ok(p.id);
    const q = MC.createPerson('  ', 0);
    assert.equal(q.nome, 'Pessoa'); // default
    assert.equal(q.porcoes, 1); // clamp >=1
    assert.notEqual(p.id, q.id);
});
test('Pessoas: add/remove/rename/setPortions imutável; totalMeta', () => {
    let list = [];
    list = MC.addPerson(list, MC.createPerson('Ana', 2));
    list = MC.addPerson(list, MC.createPerson('Beto', 1));
    assert.equal(MC.totalMeta(list), 3);
    const anaId = list[0].id;
    const renamed = MC.renamePerson(list, anaId, 'Ana Paula');
    assert.equal(renamed[0].nome, 'Ana Paula');
    assert.equal(list[0].nome, 'Ana'); // imutável
    const more = MC.setPersonPortions(list, anaId, 5);
    assert.equal(MC.totalMeta(more), 6);
    const removed = MC.removePerson(list, anaId);
    assert.equal(removed.length, 1);
    assert.equal(removed[0].nome, 'Beto');
});

// ================= progressoPorPessoa =================
test('progressoPorPessoa: alocado vs meta; porção + grama->equivalente; over-alocação avisa (não bloqueia)', () => {
    const ana = MC.createPerson('Ana', 2);
    const beto = MC.createPerson('Beto', 1);
    const pessoas = [ana, beto];
    const r = arrozBranco(); // gpp=147.5
    const recipeById = { 'arroz-branco.json': r };
    const resolve = (id) => recipeById[id];
    const atribuicoes = [
        { pessoa_id: ana.id, file_id: 'arroz-branco.json', quantidade: { valor: 1, unidade: 'porcao' } },
        { pessoa_id: ana.id, file_id: 'arroz-branco.json', quantidade: { valor: 147.5, unidade: 'g' } }, // +1 porção
        { pessoa_id: beto.id, file_id: 'arroz-branco.json', quantidade: { valor: 1, unidade: 'porcao' } }
    ];
    const prog = MC.progressoPorPessoa(pessoas, atribuicoes, resolve);
    const pAna = prog.porPessoa.find(p => p.pessoa_id === ana.id);
    const pBeto = prog.porPessoa.find(p => p.pessoa_id === beto.id);
    assert.equal(pAna.alocado, 2); // 1 porção + 147.5g = 1
    assert.equal(pAna.meta, 2);
    assert.equal(pAna.excedendo, false);
    assert.equal(pBeto.alocado, 1);
    assert.equal(prog.totalAlocado, 3);
    assert.equal(prog.totalMeta, 3);
    // over-allocation
    const over = MC.progressoPorPessoa([MC.createPerson('Ana', 1)], [{ pessoa_id: pessoas[0].id, file_id: 'arroz-branco.json', quantidade: { valor: 5, unidade: 'porcao' } }], resolve);
    // (pessoa_id não bate na lista nova -> ignorado); construir caso correto:
    const ana1 = MC.createPerson('Ana', 1);
    const over2 = MC.progressoPorPessoa([ana1], [{ pessoa_id: ana1.id, file_id: 'arroz-branco.json', quantidade: { valor: 5, unidade: 'porcao' } }], resolve);
    assert.equal(over2.porPessoa[0].excedendo, true);
    assert.ok(over2.avisos.length >= 1);
});

// ================= buildCardapioV2 =================
test('buildCardapioV2: versao 2; pessoas; refeições; receita escalada POR atribuição; pessoa_id; quantidade; resumo', () => {
    const ana = MC.createPerson('Ana', 2);
    const beto = MC.createPerson('Beto', 1);
    const r = arrozBranco();
    const resolve = (id) => (id === 'arroz-branco.json' ? r : null);
    const refeicoes = [
        {
            refeicao_id: 'refeicao_1',
            nome: 'Almoço',
            receitas: [
                { atribuicao_id: 'a1', file_id: 'arroz-branco.json', pessoa_id: ana.id, quantidade: { valor: 1, unidade: 'porcao' } },
                { atribuicao_id: 'a2', file_id: 'arroz-branco.json', pessoa_id: beto.id, quantidade: { valor: 147.5, unidade: 'g' } }
            ]
        }
    ];
    const out = MC.buildCardapioV2({ pessoas: [ana, beto], refeicoes }, resolve, '2026-12-02T12:00:00.000Z');
    assert.equal(out.versao, 2);
    assert.equal(out.gerado_em, '2026-12-02T12:00:00.000Z');
    assert.equal(out.pessoas.length, 2);
    const ref = out.refeicoes[0];
    assert.equal(ref.refeicao_id, 'refeicao_1');
    assert.equal(ref.receitas.length, 2);
    const a1 = ref.receitas[0];
    assert.equal(a1.pessoa_id, ana.id);
    assert.equal(a1.quantidade.unidade, 'porcao');
    assert.equal(a1.porcoes_geradas, 1); // 12 * (1/12)
    assert.equal(a1.porcoes, 1); // compat
    assert.equal(a1.porcoes_originais, 12);
    assert.equal(a1.titulo, 'Arroz Branco');
    assert.equal(a1.tipo, 'acompanhamento');
    assert.ok(Array.isArray(a1.modo_de_preparo));
    // arroz escalado para 1 porção: 700/12=58.33
    assert.equal(a1.ingredientes[0].quantidade[0].quantidade, 58.33);
    // Beto em gramas: 147.5g == 1 porção
    assert.equal(ref.receitas[1].porcoes_geradas, 1);
    // porcoes_desejadas = soma porções-equivalentes
    assert.equal(ref.porcoes_desejadas, 2);
    // resumo por pessoa
    const rAna = out.resumo_por_pessoa.find(p => p.pessoa_id === ana.id);
    assert.equal(rAna.alocado, 1);
    assert.equal(rAna.meta, 2);
    assert.equal(out.porcoes_totais, 2);
});

// ================= normalizeCardapio / migrateV1toV2 =================
test('normalizeCardapio: v1 array (escalado, sem pessoa) -> normalized; unificado funciona; porcoes lido', () => {
    const v1 = [
        {
            refeicao_id: 'refeicao_x',
            porcoes_desejadas: 2,
            receitas: [{ titulo: 'Arroz Branco', tipo: 'acompanhamento', porcoes: 2, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: ['x'], fonte: '' }]
        }
    ];
    const norm = MC.normalizeCardapio(v1);
    assert.equal(norm.versao, 1);
    assert.equal(norm.pessoas.length, 0);
    const rec = norm.refeicoes[0].receitas[0];
    assert.equal(rec.porcoes, 2);
    assert.equal(rec.porcoes_geradas, 2);
    assert.equal(rec.pessoa_id, null);
    // consolidação unificada funciona em v1
    const cons = MC.consolidateIngredients(norm);
    const arroz = cons.find(c => c.nome === 'Arroz');
    assert.equal(arroz.units.find(u => u.unidade === 'g').sum, 100);
});
test('normalizeCardapio: v2 round-trip preserva pessoas/atribuições', () => {
    const ana = MC.createPerson('Ana', 2);
    const r = arrozBranco();
    const v2 = MC.buildCardapioV2({ pessoas: [ana], refeicoes: [{ refeicao_id: 'x', receitas: [{ file_id: 'arroz-branco.json', pessoa_id: ana.id, quantidade: { valor: 1, unidade: 'porcao' } }] }] }, () => r, '2026-12-02T12:00:00.000Z');
    const norm = MC.normalizeCardapio(v2);
    assert.equal(norm.versao, 2);
    assert.equal(norm.pessoas[0].nome, 'Ana');
    assert.equal(norm.refeicoes[0].receitas[0].pessoa_id, ana.id);
});
test('migrateV1toV2: v1 -> v2 sem pessoas; preserva receitas escaladas', () => {
    const v1 = [{ refeicao_id: 'x', porcoes_desejadas: 3, receitas: [{ titulo: 'X', tipo: 'proteina', porcoes: 3, ingredientes: [], modo_de_preparo: [] }] }];
    const v2 = MC.migrateV1toV2(v1, '2026-12-02T12:00:00.000Z');
    assert.equal(v2.versao, 2);
    assert.equal(v2.pessoas.length, 0);
    assert.equal(v2.refeicoes[0].receitas[0].porcoes, 3);
    assert.equal(v2.refeicoes[0].porcoes_desejadas, 3);
});

// ================= consolidação unificada =================
test('consolidateIngredients: somar TODAS as pessoas; nome/unidade normalizados; a gosto aparece; não-número->texto', () => {
    const ana = MC.createPerson('Ana', 1);
    const beto = MC.createPerson('Beto', 1);
    const norm = MC.normalizeCardapio({
        versao: 2,
        pessoas: [ana, beto],
        refeicoes: [{
            refeicao_id: 'x',
            receitas: [
                { pessoa_id: ana.id, titulo: 'A', tipo: 'proteina', porcoes: 1, ingredientes: [{ nome: ' Sal ', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] }, { nome: 'Arroz', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: [] },
                { pessoa_id: beto.id, titulo: 'B', tipo: 'acompanhamento', porcoes: 1, ingredientes: [{ nome: 'arroz', quantidade: [{ quantidade: 50, unidade_de_medida: ' g ' }] }, { nome: 'Sal', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] }], modo_de_preparo: [] }
            ]
        }]
    });
    const cons = MC.consolidateIngredients(norm);
    const arroz = cons.find(c => c.nome.trim().toLowerCase() === 'arroz');
    assert.equal(arroz.units.find(u => u.unidade === 'g').sum, 150); // 100+50, nome case-insensitive, unidade trim
    const sal = cons.find(c => c.nome.trim().toLowerCase() === 'sal');
    assert.ok(sal); // a gosto aparece
    assert.ok(sal.units.find(u => u.unidade === 'a gosto'));
});
test('consolidateRecipes: somar porcoes + ingredientes ENTRE pessoas; chave titulo; ordem tipo', () => {
    const ana = MC.createPerson('Ana', 1);
    const beto = MC.createPerson('Beto', 1);
    const norm = MC.normalizeCardapio({
        versao: 2, pessoas: [ana, beto],
        refeicoes: [{
            refeicao_id: 'x', receitas: [
                { pessoa_id: ana.id, titulo: 'Arroz', tipo: 'acompanhamento', porcoes: 1, porcoes_geradas: 1, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 50, unidade_de_medida: 'g' }] }], modo_de_preparo: ['Cozinhar'] },
                { pessoa_id: beto.id, titulo: 'Arroz', tipo: 'acompanhamento', porcoes: 1, porcoes_geradas: 1, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 50, unidade_de_medida: 'g' }] }], modo_de_preparo: ['Cozinhar'] }
            ]
        }]
    });
    const recs = MC.consolidateRecipes(norm);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].porcoes_geradas, 2);
    assert.equal(recs[0].ingredientes[0].quantidade[0].quantidade, 100); // 50+50
    assert.deepEqual(recs[0].modo_de_preparo, ['Cozinhar']); // único
});
test('consolidateRecipes: ordem proteina->acompanhamento->complemento', () => {
    const norm = MC.normalizeCardapio([{ refeicao_id: 'x', porcoes_desejadas: 1, receitas: [
        { titulo: 'C', tipo: 'complemento', porcoes: 1, ingredientes: [], modo_de_preparo: [] },
        { titulo: 'P', tipo: 'proteina', porcoes: 1, ingredientes: [], modo_de_preparo: [] },
        { titulo: 'A', tipo: 'acompanhamento', porcoes: 1, ingredientes: [], modo_de_preparo: [] }
    ] }]);
    const recs = MC.consolidateRecipes(norm);
    assert.deepEqual(recs.map(r => r.tipo), ['proteina', 'acompanhamento', 'complemento']);
});

// ================= resumoPorPessoa + montagem =================
test('resumoPorPessoa: por pessoa meta/alocado; montagem por refeição', () => {
    const ana = MC.createPerson('Ana', 2);
    const r = arrozBranco();
    const v2 = MC.buildCardapioV2({ pessoas: [ana], refeicoes: [{ refeicao_id: 'x', nome: 'Almoço', receitas: [{ file_id: 'arroz-branco.json', pessoa_id: ana.id, quantidade: { valor: 1, unidade: 'porcao' } }] }] }, () => r, '2026-12-02T12:00:00.000Z');
    const resumo = MC.resumoPorPessoa(v2);
    assert.equal(resumo[0].nome, 'Ana');
    assert.equal(resumo[0].meta, 2);
    assert.equal(resumo[0].alocado, 1);
    const mont = MC.montagem(v2);
    assert.equal(mont.length, 1);
    assert.equal(mont[0].nome, 'Almoço');
});

// ================= CARACTERIZAÇÃO v1 (paridade com static/script.js atual) =================
test('CARACTERIZAÇÃO v1: scale_factor=porcoes/(porcoes||1); shape receita escalada; porcoes=refeição', () => {
    const recipe = { titulo: 'X', tipo: 'proteina', porcoes: 4, ingredientes: [{ nome: 'A', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: ['s'], fonte: 'f' };
    const porcoesRefeicao = 2;
    const factor = porcoesRefeicao / (recipe.porcoes || 1);
    assert.equal(factor, 0.5);
    const scaled = MC.scaleIngredients(recipe.ingredientes, factor);
    assert.equal(scaled[0].quantidade[0].quantidade, 50);
    assert.equal(porcoesRefeicao, 2); // v1 porcoes = porcoes da refeição
});
