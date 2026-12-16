/**
 * recipe-issue.js — construtor PURO do envio de receita (sem DOM, sem rede).
 *
 * O frontend é 100% estático: "salvar receita" = abrir uma issue no GitHub com
 * o texto normalizado; o workflow `nova-receita.yml` cria/atualiza
 * `recipes/<slug>.json`. Este módulo só monta título, corpo e URL da issue,
 * para que o fluxo seja testável e o texto lido pelo workflow não mude.
 *
 * UMD: window.RecipeIssue | module.exports
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.RecipeIssue = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    var LABEL = 'nova-receita';
    var TIPO_LABEL = { proteina: 'Proteína', acompanhamento: 'Acompanhamento', complemento: 'Complemento' };

    function slugify(value) {
        return String(value == null ? '' : value)
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/[-\s]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    function quantityText(q) {
        if (!q || typeof q !== 'object') return '';
        var qtd = q.quantidade == null ? '' : String(q.quantidade);
        var un = q.unidade_de_medida == null ? '' : String(q.unidade_de_medida).trim();
        return (qtd + ' ' + un).trim();
    }

    function ingredientLine(ing) {
        var medidas = (Array.isArray(ing.quantidade) ? ing.quantidade : [])
            .map(quantityText)
            .filter(Boolean);
        var nome = String(ing.nome == null ? '' : ing.nome).trim();
        return '- ' + (medidas.length ? medidas.join(' + ') + ' ' : '') + nome;
    }

    function validIngredientes(list) {
        return (Array.isArray(list) ? list : []).filter(function (ing) {
            return ing && String(ing.nome || '').trim() && Array.isArray(ing.quantidade) && ing.quantidade.length;
        });
    }

    function validPassos(list) {
        return (Array.isArray(list) ? list : []).filter(function (s) { return String(s || '').trim(); });
    }

    function issueUrl(owner, repo, title, body) {
        var params = new URLSearchParams({ title: title, body: body, labels: LABEL });
        return 'https://github.com/' + owner + '/' + repo + '/issues/new?' + params.toString();
    }

    /**
     * Monta a issue a partir da receita do formulário.
     * `id` presente = EDITAR (nunca cria arquivo novo); ausente = CRIAR.
     * Devolve null quando não há título (nada para enviar).
     */
    function buildRecipeIssue(input) {
        var opts = input || {};
        var payload = opts.payload || {};
        var owner = opts.owner || 'rflucas-personal';
        var repo = opts.repo || 'food-menu';
        var id = String(opts.id == null ? '' : opts.id).trim();
        var editing = Boolean(id);

        var titulo = String(payload.titulo == null ? '' : payload.titulo).trim();
        if (!titulo) return null;

        var ingredientes = validIngredientes(payload.ingredientes);
        var passos = validPassos(payload.modo_de_preparo);
        var tipo = payload.tipo || 'proteina';
        var tags = Array.isArray(payload.tags) ? payload.tags.filter(Boolean) : [];
        var porcoes = payload.porcoes;
        var slug = editing ? id.replace(/\.json$/i, '') : slugify(titulo);
        var arquivo = editing ? 'recipes/' + id : 'recipes/' + (slug || 'receita') + '.json';

        var titlePrefix = editing ? '[Receita - edição]' : '[Receita]';
        var title = titlePrefix + ': ' + titulo;

        var operacao = editing
            ? [
                '**Operação:** EDITAR',
                '**Slug alvo:** ' + slug,
                '**Arquivo alvo:** recipes/' + id,
                '**Título sugerido:** ' + titulo,
                '**Instrução:** EDITAR RECEITA EXISTENTE. Não criar nova receita.',
                '**Não criar nova receita**',
                '**Arquivo a atualizar:** recipes/' + id,
                '**Não criar recipes/' + (slugify(titulo) || 'receita') + '.json novo; atualizar recipes/' + id + '.**'
            ]
            : ['**Operação:** CRIAR', '**Origem:** FORMULARIO'];

        var body = [].concat(
            operacao,
            [
                '',
                '#### Ingredientes:',
                ingredientes.map(ingredientLine).join('\n'),
                '',
                '#### Modo de Preparo:',
                passos.map(function (step, i) { return (i + 1) + '. ' + step.trim(); }).join('\n'),
                '',
                '**Título sugerido:** ' + titulo,
                '**Tipo:** ' + tipo,
                '**Tags:** ' + tags.join(', '),
                '**Porções:** ' + porcoes,
                '**Operação final:** ' + (editing ? 'EDITAR' : 'CRIAR') + '; não misturar com exclusão.'
            ]
        ).join('\n');

        return {
            operacao: editing ? 'EDITAR' : 'CRIAR',
            editando: editing,
            titulo: titulo,
            slug: slug,
            arquivo: arquivo,
            titulo_issue: title,
            corpo: body,
            url: issueUrl(owner, repo, title, body),
            resumo: {
                tipo: TIPO_LABEL[tipo] || tipo,
                porcoes: porcoes,
                ingredientes: ingredientes.length,
                passos: passos.length,
                arquivo: editing ? arquivo : null
            }
        };
    }

    return {
        LABEL: LABEL,
        slugify: slugify,
        quantityText: quantityText,
        ingredientLine: ingredientLine,
        buildRecipeIssue: buildRecipeIssue
    };
});
