'use strict';

/**
 * TDD v3 — static/menu-core.js (núcleo PURO). Modelo corrigido:
 * Pessoa.refeicoes_por_pessoa; Refeição=várias receitas, direcionada a pessoa, NÃO idêntica;
 * gramas_por_refeicao por receita; k=repeticoes opcional; escala=(g×k)/W; sem toggle porção/grama;
 * individualizado + unificado; `a gosto` não escala; 2dp; retrocompat v1/v2.
 * Expectativas literais. (@test-driven-development + writing-good-tests.md)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const MC = require('../static/menu-core.js');

function arrozBranco() {
    return {
        id: 'arroz-branco.json', titulo: 'Arroz Branco', porcoes: 12, tipo: 'acompanhamento',
        ingredientes: [
            { nome: 'Arroz branco', quantidade: [{ quantidade: 700, unidade_de_medida: 'g' }] },
            { nome: 'Alho', quantidade: [{ quantidade: 4, unidade_de_medida: 'dentes' }] },
            { nome: 'Óleo ou Azeite', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] },
            { nome: 'Sal', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] }
        ], modo_de_preparo: ['Refogar.', 'Cozinhar.'], fonte: ''
    };
}
function frangoSimples() {
    return { id: 'frango.json', titulo: 'Frango', porcoes: 4, tipo: 'proteina', ingredientes: [{ nome: 'Peito de frango', quantidade: [{ quantidade: 1, unidade_de_medida: 'kg' }] }], modo_de_preparo: ['Assar.'], fonte: 'x' };
}
// W arroz = 700*2.5 + 4*5*1 = 1770 ; gpp=147.5
// W frango = 1000*0.7 = 700 ; gpp=175

// ================= round2 =================
test('round2 arredonda 2 casas', () => { assert.equal(MC.round2(1.2345), 1.23); assert.equal(MC.round2(1.2355), 1.24); assert.equal(MC.round2(0.1 + 0.2), 0.3); assert.equal(MC.round2(2), 2); });

// ================= unidades / peso (inalterado, espelho python) =================
test('unitToGrams: ervas, pimentões e raspas não usam 120g por "un"', () => {
    assert.equal(MC.unitToGrams('un', 8, 'Salsinha').gramas, 40);
    assert.equal(MC.unitToGrams('un', 4, 'Hortelã').gramas, 20);
    assert.equal(MC.unitToGrams('un', 1, 'Raspas de limão').gramas, 5);
    assert.equal(MC.unitToGrams('un', 3, 'Pimentões variados (vermelho, amarelo, verde)').gramas, 600);
    assert.equal(MC.unitToGrams('ramo', 8, 'Salsinha').gramas, 40);
    assert.equal(MC.unitToGrams('folha', 2, 'Folhas de louro').gramas, 6);
    assert.equal(MC.unitToGrams('pote', 1, 'Iogurte natural').gramas, 170);
});
test('unitToGrams: kg/g/ml/l/xícara/colher/dentes/lata/maço; a gosto/0; (g)/(kg); un; desconhecida', () => {
    assert.deepEqual(MC.unitToGrams('kg', 1, 'X'), { gramas: 1000, recognized: true });
    assert.equal(MC.unitToGrams('g', 250, 'X').gramas, 250);
    assert.equal(MC.unitToGrams('l', 1, 'X').gramas, 1000);
    assert.equal(MC.unitToGrams('xícara', 1, 'X').gramas, 150);
    assert.equal(MC.unitToGrams('colher de sopa', 1, 'X').gramas, 15);
    assert.equal(MC.unitToGrams('colher', 1, 'X').gramas, 15);
    assert.equal(MC.unitToGrams('dentes', 4, 'Alho').gramas, 20);
    assert.equal(MC.unitToGrams('lata', 1, 'X').gramas, 400);
    assert.deepEqual(MC.unitToGrams('a gosto', 0, 'Sal'), { gramas: 0, recognized: true });
    assert.deepEqual(MC.unitToGrams('a gosto', 5, 'Sal'), { gramas: 0, recognized: true });
    assert.equal(MC.unitToGrams('lata (400 g)', 1, 'X').gramas, 400);
    assert.equal(MC.unitToGrams('un', 1, 'Ovo').gramas, 60);
    assert.deepEqual(MC.unitToGrams('pitada mágica', 3, 'X'), { gramas: 0, recognized: false });
});
test('cookingFactor: grãos 2.5; carnes 0.7; legumes 0.8; resto 1.0', () => {
    assert.equal(MC.cookingFactor('Arroz branco'), 2.5); assert.equal(MC.cookingFactor('Peito de frango'), 0.7); assert.equal(MC.cookingFactor('Cenoura'), 0.8); assert.equal(MC.cookingFactor('Sal'), 1.0);
});
test('totalCookedGrams W; arroz=1770; frango=700; vazio=0', () => { assert.equal(MC.totalCookedGrams(arrozBranco()), 1770); assert.equal(MC.totalCookedGrams(frangoSimples()), 700); assert.equal(MC.totalCookedGrams({ ingredientes: [] }), 0); });
test('gramasPorPorcao informativo: arroz 147.5; frango 175; persistido; fallback tipo; null', () => {
    assert.equal(MC.gramasPorPorcao(arrozBranco()), 147.5); assert.equal(MC.gramasPorPorcao(frangoSimples()), 175);
    assert.equal(MC.gramasPorPorcao({ ...arrozBranco(), gramas_por_porcao: 999 }), 999);
    assert.equal(MC.gramasPorPorcao({ porcoes: 4, tipo: 'proteina', ingredientes: [] }), 150);
    assert.equal(MC.gramasPorPorcao({ porcoes: 4, tipo: 'x', ingredientes: [] }), null);
});
test('recipeTotalWeight W: 1770; persistido; fallback gpp×porcoes; null', () => {
    assert.equal(MC.recipeTotalWeight(arrozBranco()), 1770);
    assert.equal(MC.recipeTotalWeight({ ...arrozBranco(), peso_cozido_total_g: 2400 }), 2400);
    assert.equal(MC.recipeTotalWeight({ porcoes: 4, tipo: 'proteina', ingredientes: [] }), 600); // 150*4
    assert.equal(MC.recipeTotalWeight({ porcoes: 4, tipo: 'x', ingredientes: [] }), null);
});

// ================= ESCALA = (g × k) / W =================
test('scaleFactor = (g × k) / W', () => {
    const r = arrozBranco(); // W=1770
    assert.equal(MC.round2(MC.scaleFactor(r, 177, 1)), 0.1); // 177/1770
    assert.equal(MC.round2(MC.scaleFactor(r, 177, 10)), 1); // k multiplica
    assert.equal(MC.round2(MC.scaleFactor(r, 1770, 1)), 1); // prato inteiro
    // grams-por-refeição default = 1 porção-da-receita (gpp=147.5): scale = 147.5/1770 = 1/12
    assert.equal(MC.round2(MC.scaleFactor(r, MC.defaultGramsPerMeal(r), 1)), MC.round2(1 / 12));
});
test('scaleFactor: g inválido->0; W desconhecido->null; k<=0->1', () => {
    assert.equal(MC.scaleFactor(arrozBranco(), -5, 1), 0);
    assert.equal(MC.scaleFactor(arrozBranco(), NaN, 1), 0);
    assert.equal(MC.scaleFactor({ porcoes: 4, tipo: 'x', ingredientes: [] }, 100, 1), null);
    assert.equal(MC.round2(MC.scaleFactor(arrozBranco(), 177, 0)), 0.1); // k=1
});
test('NÃO há toggle porção/grama: g sempre gramas-por-refeição', () => {
    // não existe mais unidade porcao|g; g numérico = gramas
    const r = arrozBranco();
    assert.equal(MC.round2(MC.scaleFactor(r, 147.5, 1)), MC.round2(1 / 12)); // 147.5g == 1 porção-da-receita == /W
});
test('scaleIngredients: número×fator 2dp; a gosto/0 NÃO escalam; não-número passthrough; multi-quantidade; não muta', () => {
    const ing = [
        { nome: 'Arroz', quantidade: [{ quantidade: 700, unidade_de_medida: 'g' }] },
        { nome: 'Sal', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] },
        { nome: 'Sal2', quantidade: [{ quantidade: 3, unidade_de_medida: 'a gosto' }] },
        { nome: 'Pimenta', quantidade: [{ quantidade: 'a gosto', unidade_de_medida: 'a gosto' }] },
        { nome: 'Molho', quantidade: [{ quantidade: 100, unidade_de_medida: 'ml' }, { quantidade: 1, unidade_de_medida: 'colher de sopa' }] }
    ];
    const out = MC.scaleIngredients(ing, 0.5);
    assert.equal(out[0].quantidade[0].quantidade, 350);
    assert.equal(out[1].quantidade[0].quantidade, 0); assert.equal(out[1].quantidade[0].unidade_de_medida, 'a gosto');
    assert.equal(out[2].quantidade[0].quantidade, 3); // a gosto numérico NÃO escala
    assert.equal(out[3].quantidade[0].quantidade, 'a gosto');
    assert.equal(out[4].quantidade[0].quantidade, 50); assert.equal(out[4].quantidade[1].quantidade, 0.5);
    assert.equal(ing[0].quantidade[0].quantidade, 700);
    assert.equal(MC.scaleIngredients([{ nome: 'X', quantidade: [{ quantidade: 1, unidade_de_medida: 'g' }] }], 1 / 3)[0].quantidade[0].quantidade, 0.33);
});
test('porcoesGeradas = porcoesOriginal × fator', () => { assert.equal(MC.porcoesGeradas(arrozBranco(), 0.5), 6); assert.equal(MC.porcoesGeradas(arrozBranco(), 1 / 12), 1); });

// ================= PESSOAS =================
test('Pessoa: create x=refeicoes_por_pessoa int>0 + nome; ids únicos; retro porcoes', () => {
    const p = MC.createPerson('Ana', 2); assert.equal(p.nome, 'Ana'); assert.equal(p.refeicoes_por_pessoa, 2); assert.ok(p.id);
    const q = MC.createPerson(' ', 0); assert.equal(q.nome, 'Pessoa'); assert.equal(q.refeicoes_por_pessoa, 1); assert.notEqual(p.id, q.id);
    assert.equal(MC.normalizePerson({ id: 'x', nome: 'B', porcoes: 3 }).refeicoes_por_pessoa, 3); // retro v2
});
test('Pessoas imutáveis: add/remove/rename/setPersonMeals; totalMeta', () => {
    let list = MC.addPerson([], MC.createPerson('Ana', 2)); list = MC.addPerson(list, MC.createPerson('Beto', 1));
    assert.equal(MC.totalMeta(list), 3);
    const id = list[0].id;
    const renamed = MC.renamePerson(list, id, 'Ana Paula'); assert.equal(renamed[0].nome, 'Ana Paula'); assert.equal(list[0].nome, 'Ana');
    assert.equal(MC.totalMeta(MC.setPersonMeals(list, id, 5)), 6); assert.equal(MC.removePerson(list, id).length, 1);
});

// ================= REFEIÇÃO = várias receitas; direcionada; não idêntica; k =================
test('createMeal + addRecipeToMeal + createMealRecipe; validate', () => {
    let m = MC.createMeal({ nome: 'Almoço', pessoa_id: 'p1', repeticoes: 1, receitas: [] });
    m = MC.addRecipeToMeal(m, 'arroz-branco.json', 100); m = MC.addRecipeToMeal(m, 'frango.json', 150);
    assert.equal(m.receitas.length, 2); assert.equal(m.receitas[0].gramas_por_refeicao, 100); assert.equal(m.pessoa_id, 'p1');
    assert.deepEqual(MC.validateMealRecipe(MC.createMealRecipe({ file_id: 'x', gramas_por_refeicao: 100 }), arrozBranco()), []);
    assert.ok(MC.validateMealRecipe(MC.createMealRecipe({ file_id: 'x', gramas_por_refeicao: -1 }), arrozBranco()).length >= 1);
    assert.ok(MC.validateMealRecipe(MC.createMealRecipe({ file_id: null, gramas_por_refeicao: 1 }), arrozBranco()).length >= 1);
});
test('mealCount k opcional >=1; NÃO k=Σx', () => { assert.equal(MC.mealCount({ repeticoes: 3 }), 3); assert.equal(MC.mealCount({}), 1); assert.equal(MC.mealCount({ repeticoes: 0 }), 1); });

// ================= progresso POR PESSOA em REFEIÇÕES =================
test('progressoPorPessoa conta REFEIÇÕES (não recipe-porções); k; excedendo avisa não bloqueia', () => {
    const ana = MC.createPerson('Ana', 2); const beto = MC.createPerson('Beto', 1);
    const refeicoes = [
        { pessoa_id: ana.id, repeticoes: 1, receitas: [{ file_id: 'a' }, { file_id: 'b' }] }, // refeição com várias receitas conta 1
        { pessoa_id: ana.id, repeticoes: 1, receitas: [{ file_id: 'c' }] },
        { pessoa_id: beto.id, repeticoes: 1, receitas: [{ file_id: 'a' }] }
    ];
    const prog = MC.progressoPorPessoa([ana, beto], refeicoes);
    const pA = prog.porPessoa.find(p => p.pessoa_id === ana.id); const pB = prog.porPessoa.find(p => p.pessoa_id === beto.id);
    assert.equal(pA.alocado, 2); assert.equal(pA.meta, 2); assert.equal(pA.excedendo, false);
    assert.equal(pB.alocado, 1); assert.equal(prog.totalAlocado, 3); assert.equal(prog.totalMeta, 3);
    // repeticoes k
    const progK = MC.progressoPorPessoa([MC.createPerson('A', 5, 'a')], [{ pessoa_id: 'a', repeticoes: 3, receitas: [] }]);
    assert.equal(progK.porPessoa[0].alocado, 3);
    // excedendo
    const over = MC.progressoPorPessoa([MC.createPerson('A', 1, 'a')], [{ pessoa_id: 'a', repeticoes: 1, receitas: [] }, { pessoa_id: 'a', repeticoes: 1, receitas: [] }]);
    assert.equal(over.porPessoa[0].excedendo, true); assert.ok(over.avisos.length >= 1);
});

// ================= buildCardapioV3 =================
test('buildCardapioV3: versao3; pessoas; refeições; várias receitas; pessoa_id; k; g por receita; escala g×k/W; unificado', () => {
    const ana = MC.createPerson('Ana', 2, 'pa'); const beto = MC.createPerson('Beto', 1, 'pb');
    const arroz = arrozBranco(); const frango = frangoSimples();
    const resolve = id => (id === 'arroz-branco.json' ? arroz : id === 'frango.json' ? frango : null);
    const refeicoes = [
        { refeicao_id: 'r1', nome: 'Almoço', pessoa_id: 'pa', repeticoes: 1, receitas: [{ file_id: 'arroz-branco.json', gramas_por_refeicao: 177 }, { file_id: 'frango.json', gramas_por_refeicao: 175 }] },
        { refeicao_id: 'r2', nome: 'Almoço', pessoa_id: 'pb', repeticoes: 1, receitas: [{ file_id: 'arroz-branco.json', gramas_por_refeicao: 88.5 }, { file_id: 'frango.json', gramas_por_refeicao: 87.5 }] } // similar, menor
    ];
    const out = MC.buildCardapioV3({ pessoas: [ana, beto], refeicoes }, resolve, '2026-12-02T12:00:00.000Z');
    assert.equal(out.versao, 3); assert.equal(out.gerado_em, '2026-12-02T12:00:00.000Z'); assert.equal(out.pessoas.length, 2);
    // Ana arroz 177/1770=0.1 ; frango 175/700=0.25
    const ra = out.refeicoes[0].receitas.find(r => r.titulo === 'Arroz Branco');
    assert.equal(ra.escala, 0.1); assert.equal(ra.gramas_por_refeicao, 177); assert.equal(ra.pessoa_id, undefined); // receita dentro; pessoa na refeição
    assert.equal(out.refeicoes[0].pessoa_id, 'pa'); assert.equal(out.refeicoes[1].pessoa_id, 'pb');
    assert.equal(ra.porcoes_geradas, 1.2); // 12*0.1
    // arroz escalado 70g p/ Ana (700*0.1)
    assert.equal(ra.ingredientes[0].quantidade[0].quantidade, 70);
    // Beto similar mas metade -> metade ingredientes
    const rb = out.refeicoes[1].receitas.find(r => r.titulo === 'Arroz Branco'); assert.equal(rb.ingredientes[0].quantidade[0].quantidade, 35);
    // refeições semelhantes NÃO idênticas
    assert.notEqual(ra.ingredientes[0].quantidade[0].quantidade, rb.ingredientes[0].quantidade[0].quantidade);
    // total refeições
    assert.equal(out.total_refeicoes, 2); assert.equal(out.resumo_por_pessoa.find(p => p.pessoa_id === 'pa').alocado, 1);
    // UNIFICADO soma todas as pessoas: arroz 70 + 35 = 105
    const cons = MC.consolidateRecipes(out); const arrozC = cons.find(r => r.titulo === 'Arroz Branco');
    assert.equal(arrozC.ingredientes[0].quantidade[0].quantidade, 105);
});
test('buildCardapioV3: k repeticoes multiplica escala e total; grams default=1 porção se g ausente', () => {
    const ana = MC.createPerson('A', 3, 'pa'); const arroz = arrozBranco(); const resolve = () => arroz;
    const out = MC.buildCardapioV3({ pessoas: [ana], refeicoes: [{ refeicao_id: 'r', pessoa_id: 'pa', repeticoes: 3, receitas: [{ file_id: 'arroz-branco.json', gramas_por_refeicao: 177 }] }] }, resolve, '2026-12-02T12:00:00.000Z');
    const ra = out.refeicoes[0].receitas[0];
    assert.equal(ra.escala, 0.3); // 177×3/1770
    assert.equal(ra.ingredientes[0].quantidade[0].quantidade, 210); // 700*0.3
    assert.equal(out.total_refeicoes, 3);
    // g ausente -> default 1 porção-da-receita (gpp=147.5); escala=147.5/1770=1/12
    const out2 = MC.buildCardapioV3({ pessoas: [ana], refeicoes: [{ refeicao_id: 'r', pessoa_id: 'pa', repeticoes: 1, receitas: [{ file_id: 'arroz-branco.json' }] }] }, resolve, '2026-12-02T12:00:00.000Z');
    assert.equal(out2.refeicoes[0].receitas[0].escala, MC.round2(1 / 12));
});

// ================= retrocompat v1 + v2 + v3 =================
test('normalizeCardapio v1 array (escalado, sem pessoa) -> unificado funciona', () => {
    const v1 = [{ refeicao_id: 'x', porcoes_desejadas: 2, receitas: [{ titulo: 'Arroz', tipo: 'acompanhamento', porcoes: 2, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: ['x'], fonte: '' }] }];
    const norm = MC.normalizeCardapio(v1);
    assert.equal(norm.versao, 1); assert.equal(norm.pessoas.length, 0); assert.equal(norm.refeicoes[0].receitas[0].porcoes, 2); assert.equal(norm.refeicoes[0].receitas[0].pessoa_id, null);
    const arroz = MC.consolidateIngredients(norm).find(c => c.nome === 'Arroz'); assert.equal(arroz.units.find(u => u.unidade === 'g').sum, 100);
});
test('normalizeCardapio v2 retro: porcoes->refeicoes_por_pessoa; pessoa_id; receitas escaladas', () => {
    const v2 = { versao: 2, pessoas: [{ id: 'p1', nome: 'Ana', porcoes: 2 }], refeicoes: [{ refeicao_id: 'x', porcoes_desejadas: 1, receitas: [{ titulo: 'A', tipo: 'proteina', porcoes: 1, porcoes_geradas: 1, pessoa_id: 'p1', ingredientes: [], modo_de_preparo: [] }] }] };
    const norm = MC.normalizeCardapio(v2);
    assert.equal(norm.pessoas[0].refeicoes_por_pessoa, 2); assert.equal(norm.refeicoes[0].receitas[0].pessoa_id, 'p1');
});
test('normalizeCardapio v3 round-trip; migrateV1toV2', () => {
    const ana = MC.createPerson('Ana', 2, 'pa'); const arroz = arrozBranco();
    const v3 = MC.buildCardapioV3({ pessoas: [ana], refeicoes: [{ refeicao_id: 'x', nome: 'Almoço', pessoa_id: 'pa', repeticoes: 1, receitas: [{ file_id: 'a', gramas_por_refeicao: 177 }] }] }, () => arroz, '2026-12-02T12:00:00.000Z');
    const norm = MC.normalizeCardapio(v3); assert.equal(norm.versao, 3); assert.equal(norm.pessoas[0].nome, 'Ana'); assert.equal(norm.refeicoes[0].pessoa_id, 'pa');
    const v1 = [{ refeicao_id: 'x', porcoes_desejadas: 3, receitas: [{ titulo: 'X', tipo: 'proteina', porcoes: 3, ingredientes: [], modo_de_preparo: [] }] }];
    assert.equal(MC.migrateV1toV2(v1).refeicoes[0].receitas[0].porcoes, 3);
});

// ================= consolidação UNIFICADA =================
test('consolidateIngredients: somar TODAS pessoas + k; nome/unidade normalizados; a gosto aparece', () => {
    const norm = MC.normalizeCardapio({ versao: 3, pessoas: [], refeicoes: [
        { refeicao_id: 'a', pessoa_id: 'p1', repeticoes: 1, receitas: [{ titulo: 'A', tipo: 'proteina', porcoes: 1, ingredientes: [{ nome: ' Sal ', quantidade: [{ quantidade: 0, unidade_de_medida: 'a gosto' }] }, { nome: 'Arroz', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: [] }] },
        { refeicao_id: 'b', pessoa_id: 'p2', repeticoes: 1, receitas: [{ titulo: 'B', tipo: 'acompanhamento', porcoes: 1, ingredientes: [{ nome: 'arroz', quantidade: [{ quantidade: 50, unidade_de_medida: ' g ' }] }], modo_de_preparo: [] }] }
    ] });
    const arroz = MC.consolidateIngredients(norm).find(c => c.nome.trim().toLowerCase() === 'arroz'); assert.equal(arroz.units.find(u => u.unidade === 'g').sum, 150);
    assert.ok(MC.consolidateIngredients(norm).find(c => c.nome.trim().toLowerCase() === 'sal').units.find(u => u.unidade === 'a gosto'));
});
test('consolidateRecipes: somar entre pessoas; ordem tipo', () => {
    const norm = MC.normalizeCardapio({ versao: 3, pessoas: [], refeicoes: [
        { refeicao_id: 'a', pessoa_id: 'p1', receitas: [{ titulo: 'Arroz', tipo: 'acompanhamento', porcoes: 1, porcoes_geradas: 1, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 50, unidade_de_medida: 'g' }] }], modo_de_preparo: ['C'] }] },
        { refeicao_id: 'b', pessoa_id: 'p2', receitas: [{ titulo: 'Arroz', tipo: 'acompanhamento', porcoes: 1, porcoes_geradas: 1, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 50, unidade_de_medida: 'g' }] }], modo_de_preparo: ['C'] }, { titulo: 'Frango', tipo: 'proteina', porcoes: 1, porcoes_geradas: 1, ingredientes: [], modo_de_preparo: [] }] }
    ] });
    const recs = MC.consolidateRecipes(norm); const arroz = recs.find(r => r.titulo === 'Arroz');
    assert.equal(arroz.porcoes_geradas, 2); assert.equal(arroz.ingredientes[0].quantidade[0].quantidade, 100); assert.deepEqual(recs.map(r => r.tipo), ['proteina', 'acompanhamento']);
});
test('resumoPorPessoa + montagem v3', () => {
    const ana = MC.createPerson('Ana', 2, 'pa'); const arroz = arrozBranco();
    const v3 = MC.buildCardapioV3({ pessoas: [ana], refeicoes: [{ refeicao_id: 'x', nome: 'Almoço', pessoa_id: 'pa', repeticoes: 1, receitas: [{ file_id: 'a', gramas_por_refeicao: 177 }] }] }, () => arroz, '2026-12-02T12:00:00.000Z');
    const resumo = MC.resumoPorPessoa(v3); assert.equal(resumo[0].nome, 'Ana'); assert.equal(resumo[0].alocado, 1); assert.equal(resumo[0].meta, 2);
    const mont = MC.montagem(v3); assert.equal(mont[0].nome, 'Almoço'); assert.equal(mont[0].pessoa_nome, 'Ana'); assert.equal(mont[0].itens[0].gramas_por_refeicao, 177);
});

// ================= CARACTERIZAÇÃO v1 (paridade) =================
test('CARACTERIZAÇÃO v1: escala por porcoes-refeição; shape; a gosto; porcoes=refeição', () => {
    const recipe = { titulo: 'X', tipo: 'proteina', porcoes: 4, ingredientes: [{ nome: 'A', quantidade: [{ quantidade: 100, unidade_de_medida: 'g' }] }], modo_de_preparo: ['s'], fonte: 'f' };
    assert.equal(0.5, 2 / (recipe.porcoes || 1));
    assert.equal(MC.scaleIngredients(recipe.ingredientes, 0.5)[0].quantidade[0].quantidade, 50);
});
