/**
 * menu-core.js (v3) — núcleo PURO do cardápio individualizado (sem DOM, sem fetch).
 *
 * MODELO CORRIGIDO:
 *  - Pessoa { id, nome, refeicoes_por_pessoa: x }   // x refeições por pessoa no final; total = Σx
 *  - Refeição = VÁRIAS receitas; direcionada a UMA pessoa; NÃO é idêntica entre pessoas.
 *  - Refeições semelhantes ≠ idênticas: mesmas receitas, quantidades (gramas) diferentes.
 *  - Cada receita tem gramas_por_refeicao (g) POR REFEIÇÃO; g VARIA por refeição/pessoa.
 *  - k = repeticoes OPCIONAL: repetir UMA instância idêntica k vezes; NÃO k=Σx.
 *  - Escala de cada receita = (g × k) / W ; W = peso total cozido da receita.
 *  - NÃO há toggle "porção vs grama". Seleciona-se gramas-por-refeição-por-receita + refeições-por-pessoa.
 *  - "X g por porção" da receita (W / recipe.porcoes) é só informação; não é a unidade selecionada.
 *  - Saída individualizada por pessoa + guia de preparação UNIFICADO (somando todos).
 *  - `a gosto`/`qtd=0`/não-número NÃO escalam; 2 casas; schema aditivo + retrocompat v1/v2.
 *  - Peso espelha scripts/portion_calculator.py. Sem framework. UMD.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.MenuCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var ROUND = 2;
    var GRAMS_PER_PORTION = { proteina: 150, acompanhamento: 150, complemento: 120 }; // fallback informativo
    var TIPOS = ['proteina', 'acompanhamento', 'complemento'];
    var TYPE_ORDER = { proteina: 1, acompanhamento: 2, complemento: 3 };

    var UNIT_MAP = {
        kg: 1000, g: 1, ml: 1, l: 1000, litro: 1000, litros: 1000,
        'xícara': 150, 'xícaras': 150, xicara: 150, xicaras: 150,
        'colher de sopa': 15, 'colher de chá': 5, 'colher de sobremesa': 10,
        dente: 5, dentes: 5, ramo: 5, ramos: 5, folha: 3, folhas: 3,
        lata: 400, latas: 400, pacote: 500, pacotes: 500, 'sachê': 50, 'sachês': 50,
        pitada: 1, pitadas: 1, 'maço': 150, 'maços': 150, caixa: 200, caixas: 200, fatia: 30, fatias: 30,
        pote: 170, potes: 170
    };
    var A_GOSTO_UNITS = ['a gosto', 'q.b.', 'q.b', 'pitada a gosto'];
    var UN_UNITS = ['un', 'unidade', 'unidades', 'unid'];

    // ---------- helpers ----------
    function isNum(n) { return typeof n === 'number' && isFinite(n); }
    function num(n, def) { if (n == null || n === '') return (def === undefined ? 0 : def); var v = Number(n); return isFinite(v) ? v : (def === undefined ? 0 : def); }
    function round2(n) { return Math.round(num(n) * 100) / 100; }
    function clampIntPositive(n, def) { var v = Math.round(Number(n)); return isFinite(v) && v >= 1 ? v : (def === undefined ? 1 : def); }
    function normStr(s) { return (s == null ? '' : String(s)).trim(); }
    function normKey(s) { return normStr(s).toLowerCase(); }
    /** chave de comparação sem acentos + minúscula + trim (busca). */
    function searchKey(s) { return normKey(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function uid(prefix) {
        var rnd = (typeof crypto !== 'undefined' && crypto.getRandomValues)
            ? Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) { return b.toString(16).padStart(2, '0'); }).join('')
            : (Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2)).slice(0, 16);
        return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + rnd;
    }
    function clone(o) { return JSON.parse(JSON.stringify(o)); }

    // ---------- peso / unidades (espelho portion_calculator.py) ----------
    var HERB_KEYWORDS = ['salsinha', 'hortelã', 'hortela', 'coentro', 'cebolinha', 'manjericão', 'manjericao', 'alecrim', 'tomilho', 'orégano', 'oregano', 'estragão', 'estragao', 'louro', 'ervas', 'erva-doce', 'erva doce'];

    function estimateUnitWeight(nome) {
        var n = normKey(nome);
        function has(w) { return n.indexOf(w) !== -1; }
        // Ervas aromáticas: 1 "un" (ramo/folha) pesa poucos gramas, nunca 120g.
        if (HERB_KEYWORDS.some(has)) return 5;
        // Raspas de cítricos: só a casca, não a fruta inteira.
        if (has('raspa')) return 5;
        if (has('filé') || has('file') || has('sobrecoxa') || has('coxa') || has('peito')) return 150;
        if (has('ovo')) return 60;
        if (has('hambúrguer') || has('hamburguer')) return 120;
        if (has('linguiça') || has('linguica')) return 100;
        if (has('salmão') || has('salmao')) return 150;
        if (has('tilápia') || has('tilapia')) return 120;
        if (has('repolho')) return 1000;
        if (has('berinjela')) return 300;
        if (has('abobrinha')) return 250;
        if (has('abóbora') || has('abobora')) return 1500;
        if (has('batata') || has('mandioca') || has('inhame') || has('baroa')) return 200;
        if (has('banana')) return 200;
        if (has('cebola')) return 150;
        if (has('cenoura')) return 150;
        if (has('tomate')) return 150;
        if (has('pimentão') || has('pimentao') || has('pimentões') || has('pimentoes')) return 200;
        if (has('limão') || has('limao') || has('limões') || has('limoes')) return 60;
        if (has('laranja')) return 200;
        if (has('alho-poró') || has('alho poro')) return 200;
        if (has('vagem')) return 200;
        if (has('brócolis') || has('brocolis')) return 400;
        if (has('couve-flor') || has('couve flor')) return 500;
        if (has('queijo') || has('muçarela') || has('mussarela')) return 30;
        return 120;
    }

    function unitToGrams(unidadeRaw, quantidade, nome) {
        var unidade = normKey(unidadeRaw);
        var qtd = num(quantidade, 0);
        if (A_GOSTO_UNITS.indexOf(unidade) !== -1 || qtd === 0) return { gramas: 0, recognized: true };
        if (unidade.indexOf('a gosto') !== -1) return { gramas: 0, recognized: true };
        if (unidade.lastIndexOf('kg', 0) === 0) return { gramas: qtd * 1000, recognized: true };
        if (/^g\b/.test(unidade)) return { gramas: qtd, recognized: true };
        var gMatch = /(\d+[\.,]?\d*)\s*g\b/.exec(unidade);
        if (gMatch) return { gramas: qtd * parseFloat(gMatch[1].replace(',', '.')), recognized: true };
        var kgMatch = /(\d+[\.,]?\d*)\s*kg\b/.exec(unidade);
        if (kgMatch) return { gramas: qtd * parseFloat(kgMatch[1].replace(',', '.')) * 1000, recognized: true };
        var unidadeNorm = unidade.replace(/\b(rasa|rasas|cheia|cheias)\b/g, '').replace(/\s+/g, ' ').trim();
        unidadeNorm = unidadeNorm.replace(/^colheres?\b/, 'colher');
        if (unidadeNorm === 'colher') unidadeNorm = 'colher de sopa';
        var q = qtd;
        if (unidadeNorm.indexOf('e meia') !== -1 || unidadeNorm.indexOf('e meio') !== -1) {
            unidadeNorm = unidadeNorm.replace(/\s+e\s+mei[ao]/, '').trim(); q = qtd * 1.5;
        }
        if (Object.prototype.hasOwnProperty.call(UNIT_MAP, unidadeNorm)) return { gramas: q * UNIT_MAP[unidadeNorm], recognized: true };
        if (UN_UNITS.indexOf(unidadeNorm) !== -1) return { gramas: q * estimateUnitWeight(nome), recognized: true };
        return { gramas: 0, recognized: false };
    }

    function cookingFactor(nomeIngrediente) {
        var n = normKey(nomeIngrediente);
        function any(words) { return words.some(function (w) { return n.indexOf(w) !== -1; }); }
        if (any(['arroz', 'quinoa', 'lentilha', 'grão de bico', 'grão-de-bico', 'grao de bico', 'feijão', 'feijao', 'macarrão', 'macarrao', 'pene', 'penne'])) return 2.5;
        if (any(['carne', 'frango', 'peito', 'sobrecoxa', 'coxa', 'filé', 'file', 'lombo', 'pernil', 'lagarto', 'salmão', 'salmao', 'tilápia', 'tilapia', 'peixe', 'hambúrguer', 'hamburguer', 'linguiça', 'linguica', 'almôndega', 'almondega', 'patinho', 'alcatra', 'acém', 'acem'])) return 0.7;
        if (any(['batata', 'mandioca', 'inhame', 'baroa', 'cenoura', 'abóbora', 'abobora', 'abobrinha', 'berinjela', 'brócolis', 'brocolis', 'couve-flor', 'couve flor', 'vagem', 'repolho', 'pimentão', 'pimentao', 'cebola', 'tomate', 'legumes', 'ervilha', 'banana-da-terra', 'banana da terra'])) return 0.8;
        return 1.0;
    }

    function recipePorcoesOriginal(recipe) { var p = num(recipe && recipe.porcoes, 0); return p > 0 ? p : 1; }

    /** peso cozido TOTAL estimado (g) da receita inteira (W). */
    function totalCookedGrams(recipe) {
        var total = 0; var ings = (recipe && recipe.ingredientes) || [];
        ings.forEach(function (ing) {
            var nome = (ing && ing.nome) || ''; var factor = cookingFactor(nome); var qs = (ing && ing.quantidade) || [];
            qs.forEach(function (q) { var qtd = q ? q.quantidade : 0; if (!isNum(qtd) || qtd === 0) return; total += unitToGrams(q.unidade_de_medida, qtd, nome).gramas * factor; });
        });
        return round2(total);
    }

    /** gramas por PORÇÃO da receita (informativo): W / porcoes; fallback persistido; fallback tipo; null. */
    function gramasPorPorcao(recipe) {
        if (!recipe) return null;
        var persisted = num(recipe.gramas_por_porcao, NaN);
        if (isFinite(persisted) && persisted > 0) return round2(persisted);
        var totalPersisted = num(recipe.peso_cozido_total_g, NaN);
        var porcoes = recipePorcoesOriginal(recipe);
        if (isFinite(totalPersisted) && totalPersisted > 0) return round2(totalPersisted / porcoes);
        var total = totalCookedGrams(recipe);
        if (total > 0) return round2(total / porcoes);
        if (GRAMS_PER_PORTION.hasOwnProperty(recipe.tipo)) return GRAMS_PER_PORTION[recipe.tipo];
        return null;
    }

    /** denominador de escala W: peso total cozido; fallback persistido; fallback gpp×porcoes; null. */
    function recipeTotalWeight(recipe) {
        if (!recipe) return null;
        var totalPersisted = num(recipe.peso_cozido_total_g, NaN);
        if (isFinite(totalPersisted) && totalPersisted > 0) return round2(totalPersisted);
        var total = totalCookedGrams(recipe);
        if (total > 0) return total;
        var gpp = gramasPorPorcao(recipe);
        if (gpp && gpp > 0) return round2(gpp * recipePorcoesOriginal(recipe));
        return null;
    }

    /** grams-per-meal default para uma receita numa refeição = 1 porção-da-receita. */
    function defaultGramsPerMeal(recipe) {
        var gpp = gramasPorPorcao(recipe);
        return gpp != null ? gpp : null;
    }

    // ---------- escala ----------
    /**
     * fator de escala da receita = (g_por_refeicao × k) / W.
     * g = gramas_por_refeicao desta instância; k=repeticoes; W=recipeTotalWeight.
     * null se W desconhecido; 0 se g inválido.
     */
    function scaleFactor(recipe, gramasPorRefeicao, repeticoes) {
        var g = num(gramasPorRefeicao, NaN);
        if (!isFinite(g) || g < 0) return 0;
        var k = num(repeticoes, 1); if (!isFinite(k) || k <= 0) k = 1;
        var W = recipeTotalWeight(recipe);
        if (!W || W <= 0) return null;
        return (g * k) / W;
    }

    /** escala ingredientes; não-número passthrough; 'a gosto'/0 não escalam; 2dp; não muta. */
    function scaleIngredients(ingredientes, factor) {
        var f = num(factor, 0);
        return (ingredientes || []).map(function (ingrediente) {
            var novo = {}; Object.keys(ingrediente || {}).forEach(function (k) { novo[k] = ingrediente[k]; });
            novo.nome = (ingrediente && ingrediente.nome) || '';
            var qs = (ingrediente && ingrediente.quantidade) || [];
            novo.quantidade = qs.map(function (quant) {
                var quant = quant || {}; var unit = normKey(quant.unidade_de_medida); var qv = quant.quantidade;
                var out = {}; Object.keys(quant).forEach(function (k) { out[k] = quant[k]; });
                if (typeof qv === 'number' && isFinite(qv)) {
                    if (unit.indexOf('a gosto') !== -1 || unit === 'q.b.' || unit === 'q.b' || qv === 0) out.quantidade = qv;
                    else out.quantidade = round2(qv * f);
                } else { out.quantidade = qv; }
                if (!('unidade_de_medida' in out)) out.unidade_de_medida = '';
                return out;
            });
            return novo;
        });
    }

    function porcoesGeradas(recipe, factor) { return round2(recipePorcoesOriginal(recipe) * num(factor, 0)); }

    // ---------- pessoas ----------
    function createPerson(nome, refeicoes_por_pessoa, id) {
        return { id: id || uid('p'), nome: normStr(nome) || 'Pessoa', refeicoes_por_pessoa: clampIntPositive(refeicoes_por_pessoa, 1) };
    }
    function normalizePerson(p) {
        p = p || {};
        var x = (p.refeicoes_por_pessoa != null) ? p.refeicoes_por_pessoa : p.porcoes; // retro v2
        return { id: p.id || uid('p'), nome: normStr(p.nome) || 'Pessoa', refeicoes_por_pessoa: clampIntPositive(x, 1) };
    }
    function addPerson(list, person) { return (list || []).concat([normalizePerson(person)]); }
    function removePerson(list, id) { return (list || []).filter(function (p) { return p.id !== id; }); }
    function renamePerson(list, id, nome) { return (list || []).map(function (p) { return p.id === id ? Object.assign({}, p, { nome: normStr(nome) || p.nome }) : p; }); }
    function setPersonMeals(list, id, x) { return (list || []).map(function (p) { return p.id === id ? Object.assign({}, p, { refeicoes_por_pessoa: clampIntPositive(x, 1) }) : p; }); }
    function totalMeta(list) { return (list || []).reduce(function (s, p) { return s + clampIntPositive(p.refeicoes_por_pessoa != null ? p.refeicoes_por_pessoa : p.porcoes, 1); }, 0); }

    // ---------- refeições / receitas ----------
    function createMeal(opts) {
        opts = opts || {};
        return { refeicao_id: opts.refeicao_id || uid('r'), nome: normStr(opts.nome) || 'Refeição', pessoa_id: opts.pessoa_id || null, repeticoes: num(opts.repeticoes, 1) >= 1 ? Math.round(num(opts.repeticoes, 1)) : 1, receitas: (opts.receitas || []).slice() };
    }
    function createMealRecipe(opts) {
        opts = opts || {};
        var g = num(opts.gramas_por_refeicao, NaN);
        return { file_id: opts.file_id || null, gramas_por_refeicao: isFinite(g) ? g : null };
    }
    function addRecipeToMeal(meal, file_id, gramas_por_refeicao) {
        var m = Object.assign({}, meal, { receitas: (meal.receitas || []).slice() });
        m.receitas.push(createMealRecipe({ file_id: file_id, gramas_por_refeicao: gramas_por_refeicao }));
        return m;
    }

    /** renomeia uma refeição (imutável); nome vazio mantém o atual. */
    function renameMeal(refeicoes, id, nome) {
        return (refeicoes || []).map(function (ref) {
            if (!ref || ref.refeicao_id !== id) return ref;
            var novo = normStr(nome) || normStr(ref.nome) || 'Refeição';
            return Object.assign({}, ref, { nome: novo });
        });
    }

    /** atualiza gramas de uma receita da refeição (imutável); gramas ≥0; inválido -> 0; índice inválido inaltera. */
    function setMealRecipeGrams(meal, idx, gramas) {
        var m = Object.assign({}, meal, { receitas: ((meal && meal.receitas) || []).slice() });
        if (!isNum(idx) || idx < 0 || idx >= m.receitas.length) return m;
        var g = num(gramas, NaN); if (!isFinite(g) || g < 0) g = 0;
        var rec = Object.assign({}, m.receitas[idx], { gramas_por_refeicao: round2(g) });
        m.receitas[idx] = rec;
        return m;
    }

    /** remove uma receita pelo índice (imutável); índice inválido inaltera. */
    function removeRecipeAt(meal, idx) {
        var m = Object.assign({}, meal, { receitas: ((meal && meal.receitas) || []).slice() });
        if (!isNum(idx) || idx < 0 || idx >= m.receitas.length) return m;
        m.receitas.splice(idx, 1);
        return m;
    }

    /**
     * filtra/ordena receitas para busca. query e tipo vazios -> todas. case/acento-insensível.
     * casa título + tags + tipo. `tipo` opcional restringe por tipo (''/'todos' = sem filtro).
     * ordena por tipo (proteína→acompanhamento→complemento) + título pt-BR.
     */
    function filterRecipes(recipes, query, tipo) {
        var list = (recipes || []).slice();
        var q = searchKey(query);
        var tipoKey = searchKey(tipo);
        var filterByType = !!tipoKey && tipoKey !== 'todos';
        var filtered = list.filter(function (r) {
            if (!r) return false;
            if (filterByType && searchKey(r.tipo) !== tipoKey) return false;
            if (!q) return true;
            if (searchKey(r.titulo).indexOf(q) !== -1) return true;
            if (searchKey(r.tipo).indexOf(q) !== -1) return true;
            var tags = (r.tags || []).map(searchKey);
            return tags.some(function (t) { return t.indexOf(q) !== -1; });
        });
        filtered.sort(function (a, b) {
            return (TYPE_ORDER[a && a.tipo] || 99) - (TYPE_ORDER[b && b.tipo] || 99)
                || normStr(a && a.titulo).localeCompare(normStr(b && b.titulo), 'pt-BR');
        });
        return filtered;
    }

    /** acha receita por título exato (case/acento-insensível); null se não achar. */
    function findRecipeByTitle(recipes, title) {
        var key = searchKey(title); if (!key) return null;
        var list = recipes || [];
        for (var i = 0; i < list.length; i++) { if (list[i] && searchKey(list[i].titulo) === key) return list[i]; }
        return null;
    }
    function validateMealRecipe(mr, recipe) {
        var errors = [];
        if (!mr || !mr.file_id) errors.push('receita não selecionada');
        var g = num(mr && mr.gramas_por_refeicao, NaN);
        if (!(g >= 0) || !isFinite(g)) errors.push('gramas por refeição deve ser número ≥ 0');
        if (recipe && recipeTotalWeight(recipe) == null) errors.push('receita sem peso calculável; verifique ingredientes/unidades');
        return errors;
    }

    // ---------- progresso (REFEIÇÕES por pessoa) ----------
    function mealCount(a) { var k = num(a && a.repeticoes, 1); return (isFinite(k) && k >= 1) ? Math.round(k) : 1; }

    /** progresso por pessoa em REFEIÇÕES (não recipe-porções). */
    function progressoPorPessoa(pessoas, refeicoes) {
        pessoas = (pessoas || []).map(normalizePerson);
        var countById = {}; var pessoasSet = {}; pessoas.forEach(function (p) { pessoasSet[p.id] = true; });
        (refeicoes || []).forEach(function (ref) {
            if (!ref || !ref.pessoa_id || !pessoasSet[ref.pessoa_id]) return;
            countById[ref.pessoa_id] = (countById[ref.pessoa_id] || 0) + mealCount(ref);
        });
        var porPessoa = pessoas.map(function (p) {
            var alocado = countById[p.id] || 0; var meta = p.refeicoes_por_pessoa;
            return { pessoa_id: p.id, nome: p.nome, meta: meta, alocado: alocado, restante: meta - alocado, excedendo: alocado > meta };
        });
        var totalAlocado = porPessoa.reduce(function (s, p) { return s + p.alocado; }, 0);
        var totalMetaV = totalMeta(pessoas);
        var avisos = [];
        porPessoa.forEach(function (p) { if (p.excedendo) avisos.push(p.nome + ': ' + p.alocado + ' de ' + p.meta + ' refeições (excedendo)'); });
        return { porPessoa: porPessoa, totalAlocado: totalAlocado, totalMeta: totalMetaV, excedendo: totalAlocado > totalMetaV, avisos: avisos };
    }

    // ---------- construir cardápio v3 ----------
    function buildCardapioV3(state, resolveRecipe, geradoEm) {
        state = state || {}; var pessoas = (state.pessoas || []).map(normalizePerson);
        var resolve = resolveRecipe || function () { return null; };
        var refeicoesIn = state.refeicoes || [];

        var refeicoes = refeicoesIn.map(function (ref, idx) {
            var k = mealCount(ref);
            var receitas = (ref.receitas || []).map(function (mr) {
                var recipe = resolve(mr.file_id) || mr.receita || {};
                var g = num(mr.gramas_por_refeicao, NaN);
                // default: 1 porção-da-receita por refeição se não informado
                if (!isFinite(g)) { var d = defaultGramsPerMeal(recipe); g = (d != null ? d : 0); }
                var W = recipeTotalWeight(recipe);
                var factor = scaleFactor(recipe, g, k);
                var safeFactor = (factor == null) ? 0 : factor;
                return {
                    file_id: mr.file_id || null,
                    gramas_por_refeicao: round2(g),
                    gramas_total: round2(g * k),
                    escala: round2(safeFactor),
                    titulo: recipe.titulo || '', tipo: recipe.tipo || '',
                    peso_total_cozido_g: W, gramas_por_porcao: gramasPorPorcao(recipe),
                    porcoes_originais: recipePorcoesOriginal(recipe),
                    porcoes_geradas: porcoesGeradas(recipe, safeFactor), porcoes: porcoesGeradas(recipe, safeFactor),
                    ingredientes: scaleIngredients(recipe.ingredientes || [], safeFactor),
                    modo_de_preparo: (recipe.modo_de_preparo || []).slice(), fonte: recipe.fonte || ''
                };
            });
            return { refeicao_id: ref.refeicao_id || ('refeicao_' + (idx + 1)), nome: normStr(ref.nome) || ('Refeição ' + (idx + 1)), pessoa_id: ref.pessoa_id || null, repeticoes: k, receitas: receitas };
        });

        var prog = progressoPorPessoa(pessoas, refeicoesIn);
        var totalRefeicoes = refeicoes.reduce(function (s, ref) { return s + ref.repeticoes; }, 0);

        return {
            versao: 3, gerado_em: geradoEm || new Date().toISOString(),
            pessoas: pessoas, refeicoes: refeicoes,
            resumo_por_pessoa: prog.porPessoa, total_refeicoes: totalRefeicoes
        };
    }

    // ---------- leitura / migração retrocompat (v1 + v2 + v3) ----------
    function asNormalized(cardapio) { return cardapio && cardapio.refeicoes ? cardapio : normalizeCardapio(cardapio); }

    function normalizeReceitaEscalada(r, porcoesFallback) {
        var porcoes = num(r.porcoes, num(porcoesFallback, 0));
        return Object.assign({}, r, {
            pessoa_id: r.pessoa_id || null,
            porcoes: porcoes,
            porcoes_geradas: isNum(r.porcoes_geradas) ? r.porcoes_geradas : porcoes,
            porcoes_originais: isNum(r.porcoes_originais) ? r.porcoes_originais : null,
            ingredientes: r.ingredientes || [], modo_de_preparo: r.modo_de_preparo || []
        });
    }

    function normalizeCardapio(json) {
        if (Array.isArray(json)) return migrateV1toV2(json, null); // v1
        if (!json || typeof json !== 'object') return { versao: 3, gerado_em: null, pessoas: [], refeicoes: [], resumo_por_pessoa: [], total_refeicoes: 0 };
        var pessoas = (json.pessoas || []).map(normalizePerson);
        var refeicoes = (json.refeicoes || []).map(function (ref, idx) {
            return {
                refeicao_id: ref.refeicao_id || ('refeicao_' + (idx + 1)),
                nome: normStr(ref.nome) || ('Refeição ' + (idx + 1)),
                pessoa_id: ref.pessoa_id || ((ref.receitas && ref.receitas.length && ref.receitas[0].pessoa_id) || null),
                repeticoes: mealCount(ref),
                porcoes_desejadas: num(ref.porcoes_desejadas, 0),
                receitas: (ref.receitas || []).map(function (r) { return normalizeReceitaEscalada(r, ref.porcoes_desejadas); })
            };
        });
        return {
            versao: json.versao || 1, gerado_em: json.gerado_em || null, pessoas: pessoas, refeicoes: refeicoes,
            resumo_por_pessoa: json.resumo_por_pessoa || resumoPorPessoa({ pessoas: pessoas, refeicoes: refeicoes }),
            total_refeicoes: isNum(json.total_refeicoes) ? json.total_refeicoes : refeicoes.reduce(function (s, ref) { return s + mealCount(ref); }, 0),
            porcoes_totais: isNum(json.porcoes_totais) ? json.porcoes_totais : round2(refeicoes.reduce(function (s, ref) { return s + ref.receitas.reduce(function (a, r) { return a + num(r.porcoes_geradas, num(r.porcoes, 0)); }, 0); }, 0))
        };
    }

    /** v1 array (escalado) -> normalized (sem pessoas). */
    function migrateV1toV2(v1, geradoEm) {
        var refeicoes = (Array.isArray(v1) ? v1 : []).map(function (ref, idx) {
            var porcoesDes = num(ref.porcoes_desejadas, 0);
            return {
                refeicao_id: ref.refeicao_id || ('refeicao_' + (idx + 1)), nome: normStr(ref.nome) || ('Refeição ' + (idx + 1)),
                pessoa_id: ref.pessoa_id || null, repeticoes: 1, porcoes_desejadas: porcoesDes,
                receitas: (ref.receitas || []).map(function (r) { return normalizeReceitaEscalada(r, porcoesDes); })
            };
        });
        return { versao: 1, gerado_em: geradoEm || null, pessoas: [], refeicoes: refeicoes, resumo_por_pessoa: [], total_refeicoes: refeicoes.length, porcoes_totais: round2(refeicoes.reduce(function (s, ref) { return s + ref.receitas.reduce(function (a, r) { return a + num(r.porcoes_geradas, num(r.porcoes, 0)); }, 0); }, 0)) };
    }

    // ---------- consolidação UNIFICADA (v1/v2/v3; soma TODAS as pessoas + repetições) ----------
    function flattenAtribuicoes(refeicoesOrNorm, resolveRecipe) {
        var refeicoes = (refeicoesOrNorm && refeicoesOrNorm.refeicoes) ? refeicoesOrNorm.refeicoes : (refeicoesOrNorm || []);
        var out = [];
        refeicoes.forEach(function (ref) {
            var k = mealCount(ref);
            (ref.receitas || []).forEach(function (r) {
                // v3 (construção) com `repeticoes` na refeição e receita NÃO escalada por k:
                // para consolidação de receitas já escaladas (v1/v2/v3 output), NÃO re-multiplicar.
                out.push(r);
            });
        });
        return out;
    }

    /** lista de compras consolidada somando TODAS as pessoas. */
    function consolidateIngredients(cardapio) {
        var norm = asNormalized(cardapio); var byName = {};
        norm.refeicoes.forEach(function (ref) {
            (ref.receitas || []).forEach(function (rec) {
                (rec.ingredientes || []).forEach(function (ing) {
                    var nomeDisplay = normStr(ing.nome); var key = nomeDisplay.toLowerCase();
                    if (!byName[key]) byName[key] = { nome: nomeDisplay, units: {}, _unitsList: [] };
                    var entry = byName[key];
                    (ing.quantidade || []).forEach(function (q) {
                        var unitRaw = normStr(q.unidade_de_medida); var unit = (unitRaw.toLowerCase() || 'un');
                        var aGosto = unit.indexOf('a gosto') !== -1 || unit === 'q.b.' || unit === 'q.b';
                        if (aGosto) unit = 'a gosto';
                        if (!entry.units[unit]) { entry.units[unit] = { unidade: unit, sum: 0, isText: false, textValues: [] }; entry._unitsList.push(entry.units[unit]); }
                        var u = entry.units[unit]; var qv = q.quantidade;
                        if (typeof qv === 'number' && isFinite(qv)) u.sum = round2(u.sum + qv); else { u.isText = true; if (u.textValues.indexOf(String(qv)) === -1) u.textValues.push(String(qv)); }
                        if (aGosto) { u.isText = true; if (u.textValues.indexOf('a gosto') === -1) u.textValues.push('a gosto'); }
                    });
                });
            });
        });
        return Object.keys(byName).sort().map(function (k) { return { nome: byName[k].nome, units: byName[k]._unitsList.slice().sort(function (a, b) { return a.unidade < b.unidade ? -1 : 1; }) }; });
    }

    /** receitas consolidadas para preparo em lote UNIFICADO. */
    function consolidateRecipes(cardapio) {
        var norm = asNormalized(cardapio); var map = {};
        norm.refeicoes.forEach(function (ref) {
            (ref.receitas || []).forEach(function (rec) {
                var titulo = normStr(rec.titulo); var key = titulo.toLowerCase();
                if (!map[key]) map[key] = { titulo: titulo, tipo: rec.tipo || '', porcoes_geradas: 0, porcoes: 0, ingredientes: [], modo_de_preparo: (rec.modo_de_preparo || []).slice(), fonte: rec.fonte || '' };
                var target = map[key]; var pg = num(rec.porcoes_geradas, num(rec.porcoes, 0));
                target.porcoes_geradas = round2(target.porcoes_geradas + pg); target.porcoes = target.porcoes_geradas;
                (rec.ingredientes || []).forEach(function (ing) {
                    var tIng = target.ingredientes.find(function (i) { return normKey(i.nome) === normKey(ing.nome); });
                    if (!tIng) { target.ingredientes.push(clone(ing)); return; }
                    (ing.quantidade || []).forEach(function (q) {
                        var unit = normStr(q.unidade_de_medida).toLowerCase();
                        var tQ = tIng.quantidade.find(function (tq) { return normStr(tq.unidade_de_medida).toLowerCase() === unit; });
                        if (!tQ) { tIng.quantidade.push(clone(q)); return; }
                        if (typeof q.quantidade === 'number' && isFinite(q.quantidade) && typeof tQ.quantidade === 'number' && isFinite(tQ.quantidade)) tQ.quantidade = round2(tQ.quantidade + q.quantidade);
                    });
                });
            });
        });
        var result = Object.keys(map).map(function (k) { return map[k]; });
        result.sort(function (a, b) { return (TYPE_ORDER[a.tipo] || 99) - (TYPE_ORDER[b.tipo] || 99); });
        return result;
    }

    function resumoPorPessoa(cardapio) {
        var norm = asNormalized(cardapio); var pessoas = norm.pessoas || [];
        var countById = {}; var receitasById = {};
        norm.refeicoes.forEach(function (ref) {
            if (!ref.pessoa_id) return;
            countById[ref.pessoa_id] = (countById[ref.pessoa_id] || 0) + mealCount(ref);
            receitasById[ref.pessoa_id] = (receitasById[ref.pessoa_id] || 0) + (ref.receitas || []).length;
        });
        return pessoas.map(function (p) {
            var alocado = countById[p.id] || 0; var meta = p.refeicoes_por_pessoa;
            return { pessoa_id: p.id, nome: p.nome, meta: meta, alocado: alocado, receitas: receitasById[p.id] || 0, excedendo: alocado > meta };
        });
    }

    function montagem(cardapio) {
        var norm = asNormalized(cardapio); var pessoaNome = {}; (norm.pessoas || []).forEach(function (p) { pessoaNome[p.id] = p.nome; });
        return norm.refeicoes.map(function (ref) {
            return {
                refeicao_id: ref.refeicao_id, nome: ref.nome, pessoa_id: ref.pessoa_id || null, pessoa_nome: ref.pessoa_id ? (pessoaNome[ref.pessoa_id] || null) : null, repeticoes: mealCount(ref),
                itens: (ref.receitas || []).map(function (r) { return { titulo: r.titulo, gramas_por_refeicao: num(r.gramas_por_refeicao, null), porcoes_geradas: num(r.porcoes_geradas, num(r.porcoes, 0)) }; })
            };
        });
    }

    // ---------- refeições salvas (fichas reutilizáveis) ----------
    var TEMPLATE_NAME_MAX = 60;

    function normalizeTemplateRecipe(r) {
        if (!r || typeof r.file_id !== 'string') return null;
        var fileId = normStr(r.file_id);
        if (!fileId) return null;
        var g = num(r.gramas_por_refeicao, NaN);
        if (!isFinite(g) || g < 0) return null;
        return { file_id: fileId, gramas_por_refeicao: round2(g) };
    }

    /** Valida e devolve a ficha canônica; null se não houver nome ou receita válida. */
    function normalizeMealTemplate(t, now) {
        if (!t || typeof t !== 'object') return null;
        var nome = normStr(t.nome).slice(0, TEMPLATE_NAME_MAX);
        if (!nome) return null;
        var receitas = []; var seen = {};
        (Array.isArray(t.receitas) ? t.receitas : []).forEach(function (r) {
            var n = normalizeTemplateRecipe(r);
            if (!n || seen[n.file_id]) return;
            seen[n.file_id] = true;
            receitas.push(n);
        });
        if (!receitas.length) return null;
        var stamp = now || new Date().toISOString();
        return {
            template_id: normStr(t.template_id) || uid('tpl'),
            nome: nome,
            receitas: receitas,
            criado_em: normStr(t.criado_em) || stamp,
            atualizado_em: normStr(t.atualizado_em) || stamp
        };
    }

    /** Retrato nomeado de uma refeição: só nome + receitas + gramas. */
    function createMealTemplate(meal, now) {
        if (!meal) return null;
        return normalizeMealTemplate({
            nome: meal.nome,
            receitas: (meal.receitas || []).map(function (r) {
                return { file_id: r && r.file_id, gramas_por_refeicao: r && r.gramas_por_refeicao };
            })
        }, now);
    }

    function mealTemplateKey(nome) { return searchKey(nome); }

    function findMealTemplate(list, nome) {
        var key = mealTemplateKey(nome); if (!key) return null;
        var arr = list || [];
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && mealTemplateKey(arr[i].nome) === key) return arr[i];
        }
        return null;
    }

    /** Insere/substitui por template_id, preservando criado_em; nunca muta a lista. */
    function upsertMealTemplate(list, template) {
        var arr = (list || []).slice();
        var t = normalizeMealTemplate(template);
        if (!t) return arr;
        var idx = -1;
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].template_id === t.template_id) { idx = i; break; }
        }
        if (idx >= 0) {
            t.criado_em = normStr(arr[idx].criado_em) || t.criado_em;
            arr[idx] = t;
        } else {
            arr.push(t);
        }
        return arr;
    }

    function removeMealTemplate(list, id) {
        return (list || []).filter(function (t) { return t && t.template_id !== id; });
    }

    /** Cria uma nova refeição a partir da ficha; pessoa/k são do cardápio, não da ficha. */
    function applyMealTemplate(template, opts) {
        opts = opts || {};
        var t = normalizeMealTemplate(template, opts.now);
        if (!t) return null;
        return {
            refeicao_id: opts.refeicao_id || uid('r'),
            nome: t.nome,
            pessoa_id: opts.pessoa_id || null,
            repeticoes: 1,
            receitas: t.receitas.map(function (r) {
                return { file_id: r.file_id, gramas_por_refeicao: r.gramas_por_refeicao };
            })
        };
    }

    /** Separa receitas existentes das ausentes e soma gramas/porções para o k informado. */
    function resolveMealTemplate(template, resolveRecipe, k) {
        var t = normalizeMealTemplate(template);
        var kk = mealCount({ repeticoes: k == null ? 1 : k });
        var resolve = resolveRecipe || function () { return null; };
        var receitas = []; var ausentes = []; var gramas = 0; var porcoes = 0;
        if (t) {
            t.receitas.forEach(function (r) {
                var recipe = resolve(r.file_id);
                if (!recipe) { ausentes.push(r.file_id); return; }
                receitas.push({ file_id: r.file_id, gramas_por_refeicao: r.gramas_por_refeicao, receita: recipe });
                gramas += r.gramas_por_refeicao * kk;
                var factor = scaleFactor(recipe, r.gramas_por_refeicao, kk);
                if (factor != null) porcoes += porcoesGeradas(recipe, factor);
            });
        }
        return { receitas: receitas, ausentes: ausentes, gramas: round2(gramas), porcoes: round2(porcoes), k: kk };
    }

    function filterMealTemplates(list, query) {
        var q = searchKey(query);
        var filtered = (list || []).filter(function (t) {
            return !!t && (!q || searchKey(t.nome).indexOf(q) !== -1);
        });
        filtered.sort(function (a, b) {
            var byDate = normStr(b.atualizado_em).localeCompare(normStr(a.atualizado_em));
            if (byDate !== 0) return byDate;
            return normStr(a.nome).localeCompare(normStr(b.nome), 'pt-BR');
        });
        return filtered;
    }

    // ---------- nutrição estimada (espelho scripts/nutrition_store.py) ----------
    var NUTRIENT_KEYS = ['kcal', 'proteina_g', 'carboidrato_g', 'gordura_g', 'fibra_g', 'sodio_mg'];
    // Descritores de preparo que não mudam a identidade do alimento; estado de
    // cocção (cru/cozido) NÃO entra aqui (muda a composição).
    var NUTRITION_PREP = [
        /(?:\s+(?:e|ou))?\s*\bdescascad[ao]s?\b/gi,
        /(?:\s+(?:e|ou))?\s*\bpicad[ao]s?\b/gi,
        /(?:\s+(?:e|ou))?\s*\bralad[ao]s?\b/gi,
        /(?:\s+(?:e|ou))?\s*\bfatiad[ao]s?\b/gi,
        /(?:\s+(?:e|ou))?\s*\bamassad[ao]s?\b/gi,
        /(?:\s+(?:e|ou))?\s*\bcortad[ao]s?\b/gi,
        /\bem cubos\b/gi, /\bem rodelas\b/gi, /\bem fatias\b/gi, /\bem pedaços\b/gi,
        /\bem tiras\b/gi, /\bfinamente\b/gi, /\bbem\b/gi, /\bopcional\b/gi,
        /\bmadur[ao]s?\b/gi, /\bgrande[s]?\b/gi, /\bmédia[s]?\b/gi, /\bpequen[ao]s?\b/gi
    ];
    var NUTRITION_SAFE_QUALIFIERS = {
        maduro: true, madura: true, grande: true, media: true,
        pequena: true, pequeno: true, gelado: true, gelada: true
    };
    var nutritionIndexCache = (typeof WeakMap === 'function') ? new WeakMap() : null;

    /** Normaliza nome para a chave da base (minúsculo, sem acento, pontuação vira espaço). */
    function nutritionKey(value) {
        var s = value == null ? '' : String(value);
        s = s.normalize('NFKD').replace(/[\u2044\u2215]/g, '').replace(/[\u0300-\u036f]/g, '');
        s = s.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
        return s.replace(/\s+/g, ' ').trim();
    }

    function cleanNutritionName(name) {
        var s = name == null ? '' : String(name);
        s = s.split(':')[0];
        s = s.replace(/\([^)]*\)/g, ' ');
        s = s.replace(/\bsuficiente para\b.*$/i, '');
        s = s.replace(/\ba gosto\b.*$/i, '');
        NUTRITION_PREP.forEach(function (re) { s = s.replace(re, ' '); });
        s = s.replace(/\s+(?:e|ou)\s*$/i, '');
        return nutritionKey(s);
    }

    function defaultNutritionData() {
        var g = (typeof globalThis !== 'undefined') ? globalThis
            : (typeof self !== 'undefined') ? self
                : (typeof window !== 'undefined') ? window : null;
        return (g && g.FoodMenuNutrition) ? g.FoodMenuNutrition : null;
    }

    function buildNutritionIndex(data) {
        var index = {}; var ignorados = {};
        var alimentos = (data && data.alimentos) || {};
        Object.keys(alimentos).forEach(function (key) {
            var entry = alimentos[key] || {};
            var aliases = [entry.nome || ''].concat(entry.sinonimos || []);
            aliases.forEach(function (alias) {
                var n = nutritionKey(alias);
                if (n && !Object.prototype.hasOwnProperty.call(index, n)) index[n] = key;
            });
        });
        var ign = (data && data.ignorados) || {};
        Object.keys(ign).forEach(function (k) {
            var n = nutritionKey(k);
            if (n) ignorados[n] = ign[k];
        });
        return { index: index, ignorados: ignorados };
    }

    /** Resolve nome -> { tipo:'alimento', chave, valor } | { tipo:'ignorado', chave, valor } | { tipo:null }. */
    function resolveNutrition(name, data) {
        var out = { tipo: null, chave: null, valor: null };
        data = data || defaultNutritionData();
        if (!data) return out;
        var built = nutritionIndexCache ? nutritionIndexCache.get(data) : null;
        if (!built) {
            built = buildNutritionIndex(data);
            if (nutritionIndexCache) nutritionIndexCache.set(data, built);
        }
        var index = built.index; var ignorados = built.ignorados;
        var alimentos = data.alimentos || {};

        var raw = nutritionKey(name);
        var base = nutritionKey(String(name == null ? '' : name).split(':')[0]);
        var cleaned = cleanNutritionName(name);
        var candidates = [];
        [raw, base, cleaned].forEach(function (c) {
            if (c && candidates.indexOf(c) === -1) candidates.push(c);
        });

        function alimento(key) { return { tipo: 'alimento', chave: key, valor: alimentos[key] }; }
        function ignorado(key) { return { tipo: 'ignorado', chave: key, valor: ignorados[key] }; }

        for (var i = 0; i < candidates.length; i++) {
            var c = candidates[i];
            if (Object.prototype.hasOwnProperty.call(index, c)) return alimento(index[c]);
            if (Object.prototype.hasOwnProperty.call(ignorados, c)) return ignorado(c);
        }

        // Prefixo só com qualificador seguro (evita "leite de coco" -> "leite").
        var tokens = cleaned ? cleaned.split(' ') : [];
        for (var n = tokens.length - 1; n > 0; n--) {
            var rest = tokens.slice(n);
            if (!rest.every(function (t) { return !!NUTRITION_SAFE_QUALIFIERS[t]; })) continue;
            var prefix = tokens.slice(0, n).join(' ');
            if (Object.prototype.hasOwnProperty.call(index, prefix)) return alimento(index[prefix]);
            if (Object.prototype.hasOwnProperty.call(ignorados, prefix)) return ignorado(prefix);
        }
        return out;
    }

    /** Contribuição de `grams` (peso cru/bruto) de uma entrada; aplica parte_comestivel. */
    function nutritionForGrams(entry, grams) {
        var g = Number(grams);
        if (!isFinite(g) || g < 0) g = 0;
        var factor = g / 100 * num(entry && entry.parte_comestivel, 1);
        var por = (entry && entry.por_100g) || {};
        var out = {};
        NUTRIENT_KEYS.forEach(function (k) { out[k] = round2(num(por[k], 0) * factor); });
        return out;
    }

    function zeroNutrition() {
        var acc = {}; NUTRIENT_KEYS.forEach(function (k) { acc[k] = 0; }); return acc;
    }
    function addNutrition(acc, nutr) {
        if (!nutr) return;
        NUTRIENT_KEYS.forEach(function (k) { acc[k] += num(nutr[k], 0); });
    }
    function roundNutrition(acc) {
        var out = {}; NUTRIENT_KEYS.forEach(function (k) { out[k] = round2(acc[k]); }); return out;
    }

    function mergeNutritionWarnings(target, seen, incoming) {
        (incoming || []).forEach(function (w) {
            var key = w.nome + '|' + w.motivo;
            if (seen[key]) return;
            seen[key] = true;
            target.push(w);
        });
    }

    /**
     * Estimativa de uma lista de ingredientes (já escalados).
     * `a gosto`/qtd 0/não-número ficam fora; desconhecido = null + aviso (nunca zero silencioso).
     */
    function nutritionForIngredients(ingredientes, data) {
        data = data || defaultNutritionData();
        var acc = zeroNutrition(); var counted = false;
        var avisos = []; var semEstimativa = [];
        var seenWarn = {}; var seenSem = {};
        (ingredientes || []).forEach(function (ing) {
            if (!ing) return;
            var nome = ing.nome || '';
            (ing.quantidade || []).forEach(function (q) {
                if (!q) return;
                var qtd = q.quantidade;
                if (typeof qtd !== 'number' || !isFinite(qtd) || qtd === 0) return;
                var grams = unitToGrams(q.unidade_de_medida, qtd, nome).gramas;
                if (!(grams > 0)) return;
                var res = resolveNutrition(nome, data);
                if (res.tipo === 'alimento') {
                    var factor = grams / 100 * num(res.valor && res.valor.parte_comestivel, 1);
                    var por = (res.valor && res.valor.por_100g) || {};
                    NUTRIENT_KEYS.forEach(function (k) { acc[k] += num(por[k], 0) * factor; });
                    counted = true;
                    return;
                }
                var nomeDisplay = normStr(nome);
                if (res.tipo === 'ignorado') {
                    if (!seenSem[nomeDisplay]) { seenSem[nomeDisplay] = true; semEstimativa.push(nomeDisplay); }
                    if (!seenWarn[nomeDisplay]) {
                        seenWarn[nomeDisplay] = true;
                        avisos.push({ nome: nomeDisplay, motivo: 'ignorado', detalhe: res.valor || '' });
                    }
                } else if (!seenWarn[nomeDisplay]) {
                    seenWarn[nomeDisplay] = true;
                    avisos.push({ nome: nomeDisplay, motivo: 'desconhecido', detalhe: '' });
                }
            });
        });
        return {
            total: counted ? roundNutrition(acc) : null,
            avisos: avisos,
            sem_estimativa: semEstimativa
        };
    }

    /** Estimativa de uma receita escalada por `factor` (espelha escala (g×k)/W). */
    function nutritionForRecipe(recipe, factor, data) {
        var f = num(factor, 0);
        if (!recipe || !(f > 0)) return { total: null, avisos: [], sem_estimativa: [] };
        return nutritionForIngredients(scaleIngredients(recipe.ingredientes || [], f), data);
    }

    /**
     * Estimativa do cardápio normalizado (v1/v2/v3): por pessoa + total.
     * Usa os `ingredientes` já escalados das receitas; não multiplica por k de novo.
     * `por_pessoa` só lista pessoas declaradas; total soma todas as refeições.
     */
    function nutritionForCardapio(cardapio, data) {
        data = data || defaultNutritionData();
        var norm = asNormalized(cardapio);
        var pessoas = norm.pessoas || [];
        var refeicoes = norm.refeicoes || [];
        var accTotal = zeroNutrition(); var totalCounted = false;
        var avisos = []; var seenWarn = {};
        var accByPerson = {}; var countedByPerson = {}; var pessoaById = {};
        pessoas.forEach(function (p) {
            pessoaById[p.id] = p;
            accByPerson[p.id] = zeroNutrition();
            countedByPerson[p.id] = false;
        });
        refeicoes.forEach(function (ref) {
            var owner = ref.pessoa_id || ((ref.receitas && ref.receitas[0] && ref.receitas[0].pessoa_id) || null);
            (ref.receitas || []).forEach(function (rec) {
                var part = nutritionForIngredients(rec.ingredientes || [], data);
                mergeNutritionWarnings(avisos, seenWarn, part.avisos);
                if (!part.total) return;
                addNutrition(accTotal, part.total); totalCounted = true;
                if (owner && pessoaById[owner]) {
                    addNutrition(accByPerson[owner], part.total);
                    countedByPerson[owner] = true;
                }
            });
        });
        return {
            por_pessoa: pessoas.map(function (p) {
                return {
                    pessoa_id: p.id, nome: p.nome,
                    nutrientes: countedByPerson[p.id] ? roundNutrition(accByPerson[p.id]) : null
                };
            }),
            total: totalCounted ? roundNutrition(accTotal) : null,
            avisos: avisos
        };
    }

    return {
        ROUND: ROUND, GRAMS_PER_PORTION: GRAMS_PER_PORTION, TIPOS: TIPOS, UNIT_MAP: UNIT_MAP,
        round2: round2, isNum: isNum, clampIntPositive: clampIntPositive,
        estimateUnitWeight: estimateUnitWeight, unitToGrams: unitToGrams, cookingFactor: cookingFactor,
        totalCookedGrams: totalCookedGrams, gramasPorPorcao: gramasPorPorcao, recipeTotalWeight: recipeTotalWeight,
        recipePorcoesOriginal: recipePorcoesOriginal, defaultGramsPerMeal: defaultGramsPerMeal,
        scaleFactor: scaleFactor, scaleIngredients: scaleIngredients, porcoesGeradas: porcoesGeradas,
        // pessoas
        createPerson: createPerson, normalizePerson: normalizePerson, addPerson: addPerson, removePerson: removePerson,
        renamePerson: renamePerson, setPersonMeals: setPersonMeals, setPersonPortions: setPersonMeals, totalMeta: totalMeta,
        // refeições
        createMeal: createMeal, createMealRecipe: createMealRecipe, addRecipeToMeal: addRecipeToMeal, validateMealRecipe: validateMealRecipe, mealCount: mealCount,
        renameMeal: renameMeal, setMealRecipeGrams: setMealRecipeGrams, removeRecipeAt: removeRecipeAt, filterRecipes: filterRecipes, findRecipeByTitle: findRecipeByTitle,
        // progresso + build
        progressoPorPessoa: progressoPorPessoa, buildCardapioV3: buildCardapioV3, buildCardapioV2: buildCardapioV3,
        // retro + unificado
        normalizeCardapio: normalizeCardapio, migrateV1toV2: migrateV1toV2, flattenAtribuicoes: flattenAtribuicoes,
        consolidateIngredients: consolidateIngredients, consolidateRecipes: consolidateRecipes, resumoPorPessoa: resumoPorPessoa, montagem: montagem,
        // refeições salvas
        createMealTemplate: createMealTemplate, normalizeMealTemplate: normalizeMealTemplate,
        mealTemplateKey: mealTemplateKey, findMealTemplate: findMealTemplate,
        upsertMealTemplate: upsertMealTemplate, removeMealTemplate: removeMealTemplate,
        applyMealTemplate: applyMealTemplate, resolveMealTemplate: resolveMealTemplate,
        filterMealTemplates: filterMealTemplates,
        // nutrição estimada (dados em nutrition/alimentos.json -> static/nutrition-data.js)
        NUTRIENT_KEYS: NUTRIENT_KEYS,
        nutritionKey: nutritionKey, buildNutritionIndex: buildNutritionIndex, resolveNutrition: resolveNutrition,
        nutritionForGrams: nutritionForGrams, nutritionForIngredients: nutritionForIngredients,
        nutritionForRecipe: nutritionForRecipe, nutritionForCardapio: nutritionForCardapio
    };
});
