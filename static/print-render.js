/**
 * print-render.js (v3) — renderização PURA (sem DOM).
 * Cardápio individualizado por pessoa (refeições semelhantes, quantidades diferentes)
 * + GUARDA DE PREPARAÇÃO UNIFICADA. Suporta v1 (array), v2, v3. Requer MenuCore. UMD.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./menu-core.js'));
    else root.PrintRender = factory(root.MenuCore);
})(typeof self !== 'undefined' ? self : this, function (MenuCore) {
    'use strict';

    function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
    function fmtNum(n) { if (typeof n !== 'number' || !isFinite(n)) return escapeHtml(String(n)); var s = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100); return s.replace('.', ','); }
    function qtyText(q) { var amount = typeof q.quantidade === 'number' ? fmtNum(q.quantidade) : escapeHtml(String(q.quantidade)); return (amount + ' ' + escapeHtml(q.unidade_de_medida || '')).trim(); }
    function ingredientsHtml(ingredientes) { return (ingredientes || []).map(function (ing) { return '<li><strong>' + escapeHtml(ing.nome) + '</strong>: ' + (ing.quantidade || []).map(qtyText).join(' + ') + '</li>'; }).join(''); }
    function prepHtml(steps) { return (steps || []).map(function (s) { return '<li style="margin-bottom:0.5rem">' + escapeHtml(s) + '</li>'; }).join(''); }

    function shoppingListHtml(norm) {
        var consolidated = MenuCore.consolidateIngredients(norm);
        var html = '<div class="consolidated-list"><h2>🛒 Lista de Compras Consolidada</h2><ul class="consolidated-items">';
        consolidated.forEach(function (item) {
            var amounts = [];
            item.units.forEach(function (u) {
                var parts = [];
                if (u.isText && u.textValues.length) parts.push(u.textValues.map(escapeHtml).join(', '));
                if (u.sum > 0) parts.push(fmtNum(u.sum) + ' ' + escapeHtml(u.unidade));
                if (!u.isText && u.sum === 0 && !u.textValues.length && u.unidade === 'a gosto') parts.push('a gosto');
                if (parts.length) amounts.push(parts.join(' '));
            });
            html += '<li><strong>' + escapeHtml(item.nome) + '</strong>: <span style="float:right">' + amounts.join(' + ') + '</span></li>';
        });
        html += '</ul></div>'; return html;
    }

    function batchGuideHtml(norm) {
        var recs = MenuCore.consolidateRecipes(norm);
        var html = '<h2>👨‍🍳 Guia de Preparação (Receitas Consolidadas · unificado)</h2><div style="margin-bottom:3rem">';
        recs.forEach(function (receita) {
            var total = MenuCore.round2(receita.porcoes_geradas || receita.porcoes || 0);
            html += '<div class="recipe-card" style="page-break-inside:avoid">' +
                '<h3 style="margin-bottom:1rem;border-bottom:1px dashed var(--glass-border);padding-bottom:0.5rem">' + escapeHtml(receita.titulo) +
                ' <span style="font-size:1rem;font-weight:normal;color:var(--text-secondary)">(' + escapeHtml(receita.tipo) + ') - Preparar ' + fmtNum(total) + ' porções no total</span></h3>' +
                '<h5 style="margin-bottom:0.5rem;color:var(--text-secondary)">Ingredientes Somados:</h5><ul class="ingredients-list">' + ingredientsHtml(receita.ingredientes) + '</ul>' +
                '<h5 style="margin-bottom:0.5rem;margin-top:1.5rem;color:var(--text-secondary)">Modo de Preparo Único:</h5><ol class="prep-list">' + prepHtml(receita.modo_de_preparo) + '</ol></div>';
        });
        html += '</div>'; return html;
    }

    // nome por pessoa
    function personMap(norm) { var m = {}; (norm.pessoas || []).forEach(function (p) { m[p.id] = p.nome; }); return m; }

    // indexa receitas escaladas por pessoa a partir das refeições
    function individualizedHtml(norm) {
        if (!norm.pessoas || !norm.pessoas.length) return '';
        var resumo = MenuCore.resumoPorPessoa(norm); var html = '<h2>🍽️ Cardápio individualizado</h2><div style="margin-bottom:3rem">';
        norm.pessoas.forEach(function (p) {
            var r = resumo.find(function (x) { return x.pessoa_id === p.id; }) || {};
            html += '<section class="person-block" style="page-break-inside:avoid;border:1px solid var(--glass-border);border-radius:var(--radius-md);padding:1rem;margin-bottom:1rem">' +
                '<h3 style="margin-bottom:0.5rem">' + escapeHtml(p.nome) + ' <span style="font-weight:normal;color:var(--text-secondary);font-size:0.95rem">(' + fmtNum(r.alocado || 0) + ' de ' + fmtNum(p.refeicoes_por_pessoa || p.porcoes || 0) + ' refeições)</span></h3>';
            var refeicoesPessoa = norm.refeicoes.filter(function (ref) { return ref.pessoa_id === p.id || (ref.receitas || []).some(function (r) { return r.pessoa_id === p.id; }); });
            var blocos = [];
            refeicoesPessoa.forEach(function (ref) {
                var k = MenuCore.mealCount(ref);
                var receitas = (ref.receitas || []).map(function (rec) {
                    var g = (rec.gramas_por_refeicao != null) ? '<strong>' + fmtNum(rec.gramas_por_refeicao) + ' g</strong> nesta refeição' : '';
                    return '<li><strong>' + escapeHtml(rec.titulo) + '</strong> ' + g + '<ul class="ingredients-list" style="margin-top:0.25rem">' + ingredientsHtml(rec.ingredientes) + '</ul></li>';
                }).join('');
                blocos.push('<li class="person-meal"><strong>' + escapeHtml(ref.nome) + (k > 1 ? ' ×' + k : '') + '</strong><ul class="ingredients-list">' + receitas + '</ul></li>');
            });
            html += '<ul class="person-items" style="list-style:none;padding-left:0">' + (blocos.length ? blocos.join('') : '<li>Nada atribuído.</li>') + '</ul></section>';
        });
        html += '</div>'; return html;
    }

    function assemblyHtml(norm) {
        var mont = MenuCore.montagem(norm); var pm = personMap(norm);
        var html = '<hr style="border:0;border-top:1px solid var(--glass-border);margin:2rem 0"><h2>🍱 Guia de Montagem</h2>' +
            '<ul style="list-style-type:none;padding-left:0;margin-bottom:3rem;display:flex;flex-direction:column;gap:1rem">';
        mont.forEach(function (ref) {
            var nome = ref.pessoa_nome || pm[ref.pessoa_id] || '—';
            var itens = ref.itens.map(function (it) {
                var g = (it.gramas_por_refeicao != null) ? ' (' + fmtNum(it.gramas_por_refeicao) + ' g)' : '';
                return escapeHtml(it.titulo) + g;
            }).join(' + ');
            html += '<li style="padding:1rem;border:1px solid var(--glass-border);border-radius:var(--radius-md);background:var(--input-bg);page-break-inside:avoid">' +
                '<strong style="display:block;font-size:1.1rem;margin-bottom:0.5rem;color:var(--accent-color)">' + escapeHtml(ref.nome) + (ref.repeticoes > 1 ? ' ×' + ref.repeticoes : '') + '</strong>' +
                '<div><strong>' + escapeHtml(nome) + ':</strong> ' + itens + '</div></li>';
        });
        html += '</ul>'; return html;
    }

    function buildCardapioHtml(cardapio, filename) {
        var norm = MenuCore.normalizeCardapio(cardapio);
        var html = '<div style="margin-bottom:2rem"><h1>Cardápio Planejado</h1>' + (filename ? '<p style="color:var(--text-secondary)">Arquivo: ' + escapeHtml(filename) + '</p>' : '') + '</div>';
        html += individualizedHtml(norm);
        html += shoppingListHtml(norm);
        html += '<hr style="border:0;border-top:1px solid var(--glass-border);margin:2rem 0">';
        html += batchGuideHtml(norm);
        html += assemblyHtml(norm);
        return html;
    }

    return { escapeHtml: escapeHtml, fmtNum: fmtNum, buildCardapioHtml: buildCardapioHtml };
});
