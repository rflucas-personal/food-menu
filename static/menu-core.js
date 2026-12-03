/**
 * menu-core.js — núcleo PURO do cardápio individualizado (sem DOM, sem fetch).
 *
 * Cardápio individualizado por pessoa + quantidade por receita (porção OU grama),
 * com preparo UNIFICADO. Regras de peso/escala espelham scripts/portion_calculator.py.
 * Schema v2 retrocompatível com v1 (leitura). Sem framework. UMD.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.MenuCore = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var ROUND = 2;

    // Peso cozido por porção (espelho de portion_calculator.GRAMS_PER_PORTION).
    var GRAMS_PER_PORTION = { proteina: 150, acompanhamento: 150, complemento: 120 };

    var TIPOS = ['proteina', 'acompanhamento', 'complemento'];
    var TYPE_ORDER = { proteina: 1, acompanhamento: 2, complemento: 3 };

    // unidade_de_medida -> gramas (peso BRUTO); espelho de portion_calculator.UNIT_MAP.
    var UNIT_MAP = {
        kg: 1000, g: 1, ml: 1, l: 1000, litro: 1000, litros: 1000,
        'xícara': 150, 'xícaras': 150, xicara: 150, xicaras: 150,
        'colher de sopa': 15, 'colher de chá': 5, 'colher de sobremesa': 10,
        dente: 5, dentes: 5, ramo: 5, ramos: 5, folha: 3, folhas: 3,
        lata: 400, latas: 400, pacote: 500, pacotes: 500, 'sachê': 50, 'sachês': 50,
        pitada: 1, pitadas: 1, 'maço': 150, 'maços': 150, caixa: 200, caixas: 200, fatia: 30, fatias: 30
    };

    var A_GOSTO_UNITS = ['a gosto', 'q.b.', 'q.b', 'pitada a gosto'];
    var UN_UNITS = ['un', 'unidade', 'unidades', 'unid'];

    // ---------- helpers ----------
    function isNum(n) { return typeof n === 'number' && isFinite(n); }
    function num(n, def) { var v = Number(n); return isFinite(v) ? v : (def === undefined ? 0 : def); }
    function round2(n) { return Math.round(num(n) * 100) / 100; }
    function clampIntPositive(n, def) { var v = Math.round(Number(n)); return isFinite(v) && v >= 1 ? v : (def === undefined ? 1 : def); }
    function normStr(s) { return (s == null ? '' : String(s)).trim(); }
    function normKey(s) { return normStr(s).toLowerCase(); }
    function uid(prefix) {
        var rnd = (typeof crypto !== 'undefined' && crypto.getRandomValues)
            ? Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) { return b.toString(16).padStart(2, '0'); }).join('')
            : (Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2)).slice(0, 16);
        return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + rnd;
    }
    function clone(o) { return JSON.parse(JSON.stringify(o)); }

    // ---------- peso / unidades (espelho de portion_calculator.py) ----------
    function estimateUnitWeight(nome) {
        var n = normKey(nome);
        function has(w) { return n.indexOf(w) !== -1; }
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
        if (has('pimentão') || has('pimentao')) return 200;
        if (has('limão') || has('limao')) return 60;
        if (has('laranja')) return 200;
        if (has('alho-poró') || has('alho poro')) return 200;
        if (has('vagem')) return 200;
        if (has('brócolis') || has('brocolis')) return 400;
        if (has('couve-flor') || has('couve flor')) return 500;
        if (has('queijo') || has('muçarela') || has('mussarela')) return 30;
        return 120;
    }

    /**
     * Converte unidade -> gramas (peso bruto). Retorna {gramas, recognized}.
     * Espelha portion_calculator.parse_unit_to_grams.
     */
    function unitToGrams(unidadeRaw, quantidade, nome) {
        var unidade = normKey(unidadeRaw);
        var qtd = num(quantidade, 0);

        if (A_GOSTO_UNITS.indexOf(unidade) !== -1 || qtd === 0) return { gramas: 0, recognized: true };
        if (unidade.indexOf('a gosto') !== -1) return { gramas: 0, recognized: true };

        // começa explicitamente com kg
        if (unidade.lastIndexOf('kg', 0) === 0) return { gramas: qtd * 1000, recognized: true };
        // começa explicitamente com g (palavra)
        if (/^g\b/.test(unidade)) return { gramas: qtd, recognized: true };

        // gramas no rótulo: "(400 g)" / "400g"
        var gMatch = /(\d+[\.,]?\d*)\s*g\b/.exec(unidade);
        if (gMatch) return { gramas: qtd * parseFloat(gMatch[1].replace(',', '.')), recognized: true };
        // kg no rótulo: "(1.5 kg)"
        var kgMatch = /(\d+[\.,]?\d*)\s*kg\b/.exec(unidade);
        if (kgMatch) return { gramas: qtd * parseFloat(kgMatch[1].replace(',', '.')) * 1000, recognized: true };

        // normalizações
        var unidadeNorm = unidade
            .replace(/\b(rasa|rasas|cheia|cheias)\b/g, '').replace(/\s+/g, ' ').trim();
        unidadeNorm = unidadeNorm.replace(/^colheres?\b/, 'colher');
        if (unidadeNorm === 'colher') unidadeNorm = 'colher de sopa';
        var q = qtd;
        if (unidadeNorm.indexOf('e meia') !== -1 || unidadeNorm.indexOf('e meio') !== -1) {
            unidadeNorm = unidadeNorm.replace(/\s+e\s+mei[ao]/, '').trim();
            q = qtd * 1.5;
        }

        if (Object.prototype.hasOwnProperty.call(UNIT_MAP, unidadeNorm)) {
            return { gramas: q * UNIT_MAP[unidadeNorm], recognized: true };
        }
        if (UN_UNITS.indexOf(unidadeNorm) !== -1) {
            return { gramas: q * estimateUnitWeight(nome), recognized: true };
        }
        return { gramas: 0, recognized: false };
    }

    /** fator cru→cozido; espelho de portion_calculator.get_cooking_factor. */
    function cookingFactor(nomeIngrediente) {
        var n = normKey(nomeIngrediente);
        function any(words) { return words.some(function (w) { return n.indexOf(w) !== -1; }); }
        if (any(['arroz', 'quinoa', 'lentilha', 'grão de bico', 'grão-de-bico', 'grao de bico', 'feijão', 'feijao', 'macarrão', 'macarrao', 'pene', 'penne'])) return 2.5;
        if (any(['carne', 'frango', 'peito', 'sobrecoxa', 'coxa', 'filé', 'file', 'lombo', 'pernil', 'lagarto', 'salmão', 'salmao', 'tilápia', 'tilapia', 'peixe', 'hambúrguer', 'hamburguer', 'linguiça', 'linguica', 'almôndega', 'almondega', 'patinho', 'alcatra', 'acém', 'acem'])) return 0.7;
        if (any(['batata', 'mandioca', 'inhame', 'baroa', 'cenoura', 'abóbora', 'abobora', 'abobrinha', 'berinjela', 'brócolis', 'brocolis', 'couve-flor', 'couve flor', 'vagem', 'repolho', 'pimentão', 'pimentao', 'cebola', 'tomate', 'legumes', 'ervilha', 'banana-da-terra', 'banana da terra'])) return 0.8;
        return 1.0;
    }

    function recipePorcoesOriginal(recipe) {
        var p = num(recipe && recipe.porcoes, 0);
        return p > 0 ? p : 1;
    }

    /** peso cozido TOTAL estimado (g). */
    function totalCookedGrams(recipe) {
        var total = 0;
        var ings = (recipe && recipe.ingredientes) || [];
        ings.forEach(function (ing) {
            var nome = (ing && ing.nome) || '';
            var factor = cookingFactor(nome);
            var qs = (ing && ing.quantidade) || [];
            qs.forEach(function (q) {
                var qtd = q ? q.quantidade : 0;
                if (!isNum(qtd) || qtd === 0) return;
                var conv = unitToGrams(q.unidade_de_medida, qtd, nome);
                total += conv.gramas * factor;
            });
        });
        return round2(total);
    }

    /**
     * Gramas por porção ("X g por porção"). Cadeia de fallback:
     * recipe.gramas_por_porcao > recipe.peso_cozido_total_g/porcoes > totalCooked/porcoes > GRAMS_PER_PORTION[tipo] > null.
     */
    function gramasPorPorcao(recipe) {
        if (!recipe) return null;
        var persisted = num(recipe.gramas_por_porcao, NaN);
        if (isFinite(persisted) && persisted > 0) return round2(persisted);
        var totalPersisted = num(recipe.peso_cozido_total_g, NaN);
        var porcoes = recipePorcoesOriginal(recipe);
        if (isFinite(totalPersisted) && totalPersisted > 0) return round2(totalPersisted / porcoes);
        var total = totalCookedGrams(recipe);
        if (total > 0) return round2(total / porcoes);
        var tipo = recipe.tipo;
        if (GRAMS_PER_PORTION.hasOwnProperty(tipo)) return GRAMS_PER_PORTION[tipo];
        return null;
    }

    // ---------- escala ----------
    function normalizeQuantidade(q) {
        q = q || {};
        var unidade = q.unidade === 'g' ? 'g' : 'porcao';
        return { valor: num(q.valor, 0), unidade: unidade };
    }

    /** fator de escala da receita para uma atribuição. null se grama sem peso. 0 se valor inválido. */
    function scaleFactor(assignment, recipe) {
        var q = normalizeQuantidade(assignment && assignment.quantidade);
        var valor = q.valor;
        if (!isFinite(valor) || valor <= 0) return 0;
        var porcoesOriginal = recipePorcoesOriginal(recipe);
        if (q.unidade === 'g') {
            var gpp = gramasPorPorcao(recipe);
            if (!gpp || gpp <= 0) return null;
            return (valor / gpp) / porcoesOriginal;
        }
        return valor / porcoesOriginal;
    }

    /** escala ingredientes; não-número passthrough; 'a gosto'/0 não escalam; 2dp; não muta. */
    function scaleIngredients(ingredientes, factor) {
        var f = num(factor, 0);
        return (ingredientes || []).map(function (ingrediente) {
            var novo = {};
            Object.keys(ingrediente || {}).forEach(function (k) { novo[k] = ingrediente[k]; });
            novo.nome = (ingrediente && ingrediente.nome) || '';
            var qs = (ingrediente && ingrediente.quantidade) || [];
            novo.quantidade = qs.map(function (quant) {
                var quant = quant || {};
                var unit = normKey(quant.unidade_de_medida);
                var qv = quant.quantidade;
                var out = {};
                Object.keys(quant).forEach(function (k) { out[k] = quant[k]; });
                if (typeof qv === 'number' && isFinite(qv)) {
                    if (unit.indexOf('a gosto') !== -1 || unit === 'q.b.' || unit === 'q.b' || qv === 0) {
                        out.quantidade = qv; // não escala
                    } else {
                        out.quantidade = round2(qv * f);
                    }
                } else {
                    out.quantidade = qv; // não-número passthrough
                }
                if (!('unidade_de_medida' in out)) out.unidade_de_medida = '';
                return out;
            });
            return novo;
        });
    }

    function porcoesGeradas(recipe, factor) { return round2(recipePorcoesOriginal(recipe) * num(factor, 0)); }

    /** porções-equivalentes de uma atribuição (para progresso). grama->valor/gpp. */
    function porcoesEquivalentes(assignment, recipe) {
        var q = normalizeQuantidade(assignment && assignment.quantidade);
        if (q.unidade === 'g') {
            var gpp = gramasPorPorcao(recipe);
            if (!gpp || gpp <= 0) return 0;
            return round2(q.valor / gpp);
        }
        return round2(q.valor);
    }

    // ---------- pessoas ----------
    function createPerson(nome, porcoes, id) {
        return { id: id || uid('p'), nome: normStr(nome) || 'Pessoa', porcoes: clampIntPositive(porcoes, 1) };
    }
    function normalizePerson(p) {
        p = p || {};
        return { id: p.id || uid('p'), nome: normStr(p.nome) || 'Pessoa', porcoes: clampIntPositive(p.porcoes, 1) };
    }
    function addPerson(list, person) { return (list || []).concat([normalizePerson(person)]); }
    function removePerson(list, id) { return (list || []).filter(function (p) { return p.id !== id; }); }
    function renamePerson(list, id, nome) {
        return (list || []).map(function (p) { return p.id === id ? Object.assign({}, p, { nome: normStr(nome) || p.nome }) : p; });
    }
    function setPersonPortions(list, id, porcoes) {
        return (list || []).map(function (p) { return p.id === id ? Object.assign({}, p, { porcoes: clampIntPositive(porcoes, 1) }) : p; });
    }
    function totalMeta(list) { return (list || []).reduce(function (s, p) { return s + clampIntPositive(p.porcoes, 1); }, 0); }

    // ---------- atribuições ----------
    function createAssignment(opts) {
        opts = opts || {};
        return {
            atribuicao_id: opts.atribuicao_id || uid('a'),
            file_id: opts.file_id || null,
            pessoa_id: opts.pessoa_id || null,
            quantidade: normalizeQuantidade(opts.quantidade || { valor: 1, unidade: 'porcao' })
        };
    }
    /** erros (strings) de uma atribuição. */
    function validateAssignment(a, pessoas, recipe) {
        var errors = [];
        if (!a || !a.file_id) errors.push('receita não selecionada');
        if (!a || !a.pessoa_id) errors.push('pessoa não selecionada');
        else if ((pessoas || []).length && !pessoas.some(function (p) { return p.id === a.pessoa_id; })) errors.push('pessoa inexistente');
        var q = normalizeQuantidade(a && a.quantidade);
        if (!(q.valor > 0)) errors.push('quantidade deve ser maior que zero');
        if (q.unidade === 'g' && recipe && !gramasPorPorcao(recipe)) errors.push('sem peso calculável; use porções');
        return errors;
    }
    function flattenAtribuicoes(refeicoesOrNorm) {
        var refeicoes = (refeicoesOrNorm && refeicoesOrNorm.refeicoes) ? refeicoesOrNorm.refeicoes : (refeicoesOrNorm || []);
        var out = [];
        refeicoes.forEach(function (ref) { (ref.receitas || []).forEach(function (r) { out.push(r); }); });
        return out;
    }

    /** progresso por pessoa + global; over-alocação avisa (não bloqueia). resolve(file_id)->recipe. */
    function progressoPorPessoa(pessoas, atribuicoes, resolve) {
        pessoas = (pessoas || []).map(normalizePerson);
        var alocadoById = {};
        (atribuicoes || []).forEach(function (a) {
            if (!a || !a.pessoa_id) return;
            var recipe = resolve ? resolve(a.file_id) : (a.receita || null);
            var eq = porcoesEquivalentes(a, recipe || {});
            alocadoById[a.pessoa_id] = round2((alocadoById[a.pessoa_id] || 0) + eq);
        });
        var porPessoa = pessoas.map(function (p) {
            var alocado = round2(alocadoById[p.id] || 0);
            return {
                pessoa_id: p.id, nome: p.nome, meta: p.porcoes, alocado: alocado,
                restante: round2(p.porcoes - alocado), excedendo: alocado > p.porcoes + 1e-9
            };
        });
        var totalAlocado = round2(porPessoa.reduce(function (s, p) { return s + p.alocado; }, 0));
        var totalMetaV = totalMeta(pessoas);
        var avisos = [];
        porPessoa.forEach(function (p) { if (p.excedendo) avisos.push(p.nome + ': ' + p.alocado + ' de ' + p.meta + ' porções (excedendo)'); });
        return { porPessoa: porPessoa, totalAlocado: totalAlocado, totalMeta: totalMetaV, excedendo: totalAlocado > totalMetaV + 1e-9, avisos: avisos };
    }

    // ---------- montar cardápio v2 ----------
    function buildCardapioV2(state, resolveRecipe, geradoEm) {
        state = state || {};
        var pessoas = (state.pessoas || []).map(normalizePerson);
        var pessoaIds = {}; pessoas.forEach(function (p) { pessoaIds[p.id] = true; });
        var resolve = resolveRecipe || function () { return null; };
        var refeicoesIn = state.refeicoes || [];
        var todasAtribuicoes = [];

        var refeicoes = refeicoesIn.map(function (ref, idx) {
            var receitasIn = ref.receitas || ref.atribuicoes || [];
            var receitas = receitasIn.map(function (a) {
                var recipe = resolve(a.file_id) || a.receita || {};
                var factor = scaleFactor(a, recipe);
                var safeFactor = (factor == null) ? 0 : factor;
                var gpp = gramasPorPorcao(recipe);
                var pessoaId = (a.pessoa_id && pessoaIds[a.pessoa_id]) ? a.pessoa_id : (a.pessoa_id || null);
                var scaled = scaleIngredients(recipe.ingredientes || [], safeFactor);
                var out = {
                    atribuicao_id: a.atribuicao_id || uid('a'),
                    file_id: a.file_id || null,
                    pessoa_id: pessoaId,
                    quantidade: normalizeQuantidade(a.quantidade),
                    escala: round2(safeFactor),
                    titulo: recipe.titulo || '',
                    tipo: recipe.tipo || '',
                    porcoes_originais: recipePorcoesOriginal(recipe),
                    porcoes_geradas: porcoesGeradas(recipe, safeFactor),
                    porcoes: porcoesGeradas(recipe, safeFactor), // compat v1
                    porcoes_equivalentes: porcoesEquivalentes(a, recipe),
                    gramas_por_porcao: gpp,
                    ingredientes: scaled,
                    modo_de_preparo: (recipe.modo_de_preparo || []).slice(),
                    fonte: recipe.fonte || ''
                };
                todasAtribuicoes.push({ pessoa_id: pessoaId, file_id: a.file_id, quantidade: out.quantidade, receita: recipe });
                return out;
            });
            var porcoesDes = round2(receitas.reduce(function (s, r) { return s + r.porcoes_equivalentes; }, 0));
            return {
                refeicao_id: ref.refeicao_id || ('refeicao_' + (idx + 1)),
                nome: normStr(ref.nome) || ('Refeição ' + (idx + 1)),
                porcoes_desejadas: porcoesDes,
                receitas: receitas
            };
        });

        // resumo por pessoa a partir das atribuições já escaladas
        var alocadoById = {};
        refeicoes.forEach(function (ref) {
            ref.receitas.forEach(function (r) {
                if (!r.pessoa_id) return;
                alocadoById[r.pessoa_id] = round2((alocadoById[r.pessoa_id] || 0) + r.porcoes_equivalentes);
            });
        });
        var resumo = pessoas.map(function (p) {
            var alocado = round2(alocadoById[p.id] || 0);
            return { pessoa_id: p.id, nome: p.nome, meta: p.porcoes, alocado: alocado, restante: round2(p.porcoes - alocado), excedendo: alocado > p.porcoes + 1e-9 };
        });
        var porcoesTotais = round2(refeicoes.reduce(function (s, ref) { return s + ref.receitas.reduce(function (a, r) { return a + r.porcoes_equivalentes; }, 0); }, 0));

        return {
            versao: 2,
            gerado_em: geradoEm || new Date().toISOString(),
            pessoas: pessoas,
            refeicoes: refeicoes,
            resumo_por_pessoa: resumo,
            porcoes_totais: porcoesTotais
        };
    }

    // ---------- leitura / migração ----------
    /** aceita v1 (array) ou v2; devolve forma normalizada. */
    function normalizeCardapio(json) {
        if (Array.isArray(json)) return migrateV1toV2(json, null, true);
        if (!json || typeof json !== 'object') return { versao: 2, gerado_em: null, pessoas: [], refeicoes: [], resumo_por_pessoa: [], porcoes_totais: 0 };
        var pessoas = (json.pessoas || []).map(normalizePerson);
        var refeicoes = (json.refeicoes || json || []).map(function (ref, idx) {
            return {
                refeicao_id: ref.refeicao_id || ('refeicao_' + (idx + 1)),
                nome: normStr(ref.nome) || ('Refeição ' + (idx + 1)),
                porcoes_desejadas: num(ref.porcoes_desejadas, 0),
                receitas: (ref.receitas || []).map(function (r) {
                    var porcoes = num(r.porcoes, 0);
                    return Object.assign({}, r, {
                        pessoa_id: r.pessoa_id || null,
                        porcoes: porcoes,
                        porcoes_geradas: isNum(r.porcoes_geradas) ? r.porcoes_geradas : porcoes,
                        porcoes_originais: isNum(r.porcoes_originais) ? r.porcoes_originais : null,
                        porcoes_equivalentes: isNum(r.porcoes_equivalentes) ? r.porcoes_equivalentes : porcoes,
                        ingredientes: r.ingredientes || [],
                        modo_de_preparo: r.modo_de_preparo || []
                    });
                })
            };
        });
        return {
            versao: json.versao === 1 ? 1 : 2,
            gerado_em: json.gerado_em || null,
            pessoas: pessoas,
            refeicoes: refeicoes,
            resumo_por_pessoa: json.resumo_por_pessoa || resumoPorPessoa({ pessoas: pessoas, refeicoes: refeicoes }),
            porcoes_totais: isNum(json.porcoes_totais) ? json.porcoes_totais : round2(refeicoes.reduce(function (s, ref) { return s + ref.receitas.reduce(function (a, r) { return a + num(r.porcoes_geradas, num(r.porcoes, 0)); }, 0); }, 0))
        };
    }

    /** v1 array -> v2 (sem pessoas; receitas já escaladas preservadas). */
    function migrateV1toV2(v1, geradoEm, keepVersao1) {
        var refeicoes = (Array.isArray(v1) ? v1 : []).map(function (ref, idx) {
            var porcoesDes = num(ref.porcoes_desejadas, 0);
            return {
                refeicao_id: ref.refeicao_id || ('refeicao_' + (idx + 1)),
                nome: normStr(ref.nome) || ('Refeição ' + (idx + 1)),
                porcoes_desejadas: porcoesDes,
                receitas: (ref.receitas || []).map(function (r) {
                    var porcoes = num(r.porcoes, porcoesDes);
                    return Object.assign({}, r, {
                        pessoa_id: r.pessoa_id || null,
                        porcoes: porcoes,
                        porcoes_geradas: isNum(r.porcoes_geradas) ? r.porcoes_geradas : porcoes,
                        porcoes_equivalentes: isNum(r.porcoes_equivalentes) ? r.porcoes_equivalentes : porcoes,
                        ingredientes: r.ingredientes || [],
                        modo_de_preparo: r.modo_de_preparo || []
                    });
                })
            };
        });
        var out = {
            versao: keepVersao1 ? 1 : 2,
            gerado_em: geradoEm || null,
            pessoas: [],
            refeicoes: refeicoes,
            resumo_por_pessoa: [],
            porcoes_totais: round2(refeicoes.reduce(function (s, ref) { return s + ref.receitas.reduce(function (a, r) { return a + num(r.porcoes_geradas, num(r.porcoes, 0)); }, 0); }, 0))
        };
        return out;
    }

    // ---------- consolidação UNIFICADA ----------
    /** aceita v1 array, v2, ou normalizado. */
    function asNormalized(cardapio) { return cardapio && cardapio.refeicoes ? cardapio : normalizeCardapio(cardapio); }

    /** lista de compras consolidada somando TODAS as pessoas/atribuições. */
    function consolidateIngredients(cardapio) {
        var norm = asNormalized(cardapio);
        var byName = {};
        flattenAtribuicoes(norm).forEach(function (rec) {
            (rec.ingredientes || []).forEach(function (ing) {
                var nomeDisplay = normStr(ing.nome);
                var key = nomeDisplay.toLowerCase();
                if (!byName[key]) byName[key] = { nome: nomeDisplay, _key: key, units: {}, _unitsList: [] };
                var entry = byName[key];
                (ing.quantidade || []).forEach(function (q) {
                    var unitRaw = normStr(q.unidade_de_medida);
                    var unit = (unitRaw.toLowerCase() || 'un');
                    var aGosto = unit.indexOf('a gosto') !== -1 || unit === 'q.b.' || unit === 'q.b';
                    if (aGosto) unit = 'a gosto';
                    if (!entry.units[unit]) { entry.units[unit] = { unidade: unit, sum: 0, isText: false, textValues: [] }; entry._unitsList.push(entry.units[unit]); }
                    var u = entry.units[unit];
                    var qv = q.quantidade;
                    if (typeof qv === 'number' && isFinite(qv)) { u.sum = round2(u.sum + qv); }
                    else { u.isText = true; if (u.textValues.indexOf(String(qv)) === -1) u.textValues.push(String(qv)); }
                    if (aGosto) { u.isText = true; if (u.textValues.indexOf('a gosto') === -1) u.textValues.push('a gosto'); }
                });
            });
        });
        var names = Object.keys(byName).sort();
        return names.map(function (k) {
            var e = byName[k];
            return { nome: e.nome, units: e._unitsList.slice().sort(function (a, b) { return a.unidade < b.unidade ? -1 : 1; }) };
        });
    }

    /** receitas consolidadas para preparo em lote UNIFICADO. */
    function consolidateRecipes(cardapio) {
        var norm = asNormalized(cardapio);
        var map = {};
        flattenAtribuicoes(norm).forEach(function (rec) {
            var titulo = normStr(rec.titulo);
            var key = titulo.toLowerCase();
            if (!map[key]) {
                map[key] = {
                    titulo: titulo, tipo: rec.tipo || '', porcoes_geradas: 0, porcoes: 0,
                    ingredientes: [], modo_de_preparo: (rec.modo_de_preparo || []).slice(), fonte: rec.fonte || ''
                };
            }
            var target = map[key];
            var pg = num(rec.porcoes_geradas, num(rec.porcoes, 0));
            target.porcoes_geradas = round2(target.porcoes_geradas + pg);
            target.porcoes = target.porcoes_geradas;
            (rec.ingredientes || []).forEach(function (ing) {
                var tIng = target.ingredientes.find(function (i) { return normKey(i.nome) === normKey(ing.nome); });
                if (!tIng) { target.ingredientes.push(clone(ing)); return; }
                (ing.quantidade || []).forEach(function (q) {
                    var unit = normStr(q.unidade_de_medida).toLowerCase();
                    var tQ = tIng.quantidade.find(function (tq) { return normStr(tq.unidade_de_medida).toLowerCase() === unit; });
                    if (!tQ) { tIng.quantidade.push(clone(q)); return; }
                    if (typeof q.quantidade === 'number' && isFinite(q.quantidade) && typeof tQ.quantidade === 'number' && isFinite(tQ.quantidade)) {
                        tQ.quantidade = round2(tQ.quantidade + q.quantidade);
                    }
                });
            });
        });
        var result = Object.keys(map).map(function (k) { return map[k]; });
        result.sort(function (a, b) { return (TYPE_ORDER[a.tipo] || 99) - (TYPE_ORDER[b.tipo] || 99); });
        return result;
    }

    /** resumo por pessoa (individualizado). */
    function resumoPorPessoa(cardapio) {
        var norm = asNormalized(cardapio);
        var pessoas = norm.pessoas || [];
        var alocadoById = {};
        var receitasById = {};
        flattenAtribuicoes(norm).forEach(function (r) {
            if (!r.pessoa_id) return;
            alocadoById[r.pessoa_id] = round2((alocadoById[r.pessoa_id] || 0) + num(r.porcoes_equivalentes, num(r.porcoes_geradas, num(r.porcoes, 0))));
            receitasById[r.pessoa_id] = (receitasById[r.pessoa_id] || 0) + 1;
        });
        return pessoas.map(function (p) {
            var alocado = round2(alocadoById[p.id] || 0);
            return { pessoa_id: p.id, nome: p.nome, meta: p.porcoes, alocado: alocado, receitas: receitasById[p.id] || 0, excedendo: alocado > p.porcoes + 1e-9 };
        });
    }

    /** montagem por refeição (quem recebe o quê). */
    function montagem(cardapio) {
        var norm = asNormalized(cardapio);
        var pessoaNome = {}; (norm.pessoas || []).forEach(function (p) { pessoaNome[p.id] = p.nome; });
        return norm.refeicoes.map(function (ref) {
            return {
                refeicao_id: ref.refeicao_id,
                nome: ref.nome,
                porcoes_desejadas: ref.porcoes_desejadas,
                itens: (ref.receitas || []).map(function (r) {
                    return {
                        titulo: r.titulo, pessoa_id: r.pessoa_id || null,
                        pessoa_nome: r.pessoa_id ? (pessoaNome[r.pessoa_id] || null) : null,
                        quantidade: r.quantidade || null, porcoes_geradas: num(r.porcoes_geradas, num(r.porcoes, 0))
                    };
                })
            };
        });
    }

    return {
        ROUND: ROUND, GRAMS_PER_PORTION: GRAMS_PER_PORTION, TIPOS: TIPOS, UNIT_MAP: UNIT_MAP,
        round2: round2, isNum: isNum,
        estimateUnitWeight: estimateUnitWeight, unitToGrams: unitToGrams, cookingFactor: cookingFactor,
        totalCookedGrams: totalCookedGrams, gramasPorPorcao: gramasPorPorcao,
        normalizeQuantidade: normalizeQuantidade, scaleFactor: scaleFactor, scaleIngredients: scaleIngredients,
        porcoesGeradas: porcoesGeradas, porcoesEquivalentes: porcoesEquivalentes,
        createPerson: createPerson, normalizePerson: normalizePerson, addPerson: addPerson, removePerson: removePerson,
        renamePerson: renamePerson, setPersonPortions: setPersonPortions, totalMeta: totalMeta,
        createAssignment: createAssignment, validateAssignment: validateAssignment, flattenAtribuicoes: flattenAtribuicoes,
        progressoPorPessoa: progressoPorPessoa,
        buildCardapioV2: buildCardapioV2, normalizeCardapio: normalizeCardapio, migrateV1toV2: migrateV1toV2,
        consolidateIngredients: consolidateIngredients, consolidateRecipes: consolidateRecipes,
        resumoPorPessoa: resumoPorPessoa, montagem: montagem,
        recipePorcoesOriginal: recipePorcoesOriginal
    };
});
