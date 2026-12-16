'use strict';

/**
 * TDD — envio de receita como issue (fluxo estático).
 * O "Salvar" não grava no GitHub: monta issue, mostra confirmação no app e
 * abre um link real (não depende de popup). O texto precisa continuar legível
 * para `nova-receita.yml`.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RI = require('../static/recipe-issue.js');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('static/recipes.html');
const css = read('static/app.css');
const script = read('static/recipes.js');
const print = read('static/print.html');

function payload(overrides = {}) {
    return {
        titulo: 'Frango com Creme de Milho',
        porcoes: 4,
        tags: ['frango', 'forno'],
        tipo: 'proteina',
        fonte: 'Caderno da família',
        ingredientes: [
            { nome: 'Frango', quantidade: [{ quantidade: 1, unidade_de_medida: 'kg' }] },
            { nome: 'Milho', quantidade: [
                { quantidade: 1, unidade_de_medida: 'lata' },
                { quantidade: 0, unidade_de_medida: 'a gosto' }
            ] }
        ],
        modo_de_preparo: ['Tempere o frango.', 'Asse por 40 minutos.'],
        ...overrides
    };
}

test('Criar: monta issue com os marcadores que o workflow lê', () => {
    const issue = RI.buildRecipeIssue({ payload: payload(), id: '', owner: 'o', repo: 'r' });
    assert.equal(issue.operacao, 'CRIAR');
    assert.equal(issue.editando, false);
    assert.equal(issue.titulo_issue, '[Receita]: Frango com Creme de Milho');
    assert.equal(issue.slug, 'frango-com-creme-de-milho');
    assert.match(issue.corpo, /\*\*Operação:\*\* CRIAR/);
    assert.match(issue.corpo, /\*\*Origem:\*\* FORMULARIO/);
    assert.match(issue.corpo, /#### Ingredientes:/);
    assert.match(issue.corpo, /- 1 kg Frango/);
    assert.match(issue.corpo, /- 1 lata \+ 0 a gosto Milho/, 'múltiplas medidas unidas por +');
    assert.match(issue.corpo, /#### Modo de Preparo:\n1\. Tempere o frango\.\n2\. Asse por 40 minutos\./);
    assert.match(issue.corpo, /\*\*Tipo:\*\* proteina/);
    assert.match(issue.corpo, /\*\*Tags:\*\* frango, forno/);
    assert.match(issue.corpo, /\*\*Porções:\*\* 4/);
    assert.match(issue.corpo, /\*\*Operação final:\*\* CRIAR; não misturar com exclusão\./);
});

test('Criar: URL aponta para a issue nova com label e corpo codificado', () => {
    const issue = RI.buildRecipeIssue({ payload: payload(), id: '', owner: 'rflucas-personal', repo: 'food-menu' });
    const url = new URL(issue.url);
    assert.equal(url.origin + url.pathname, 'https://github.com/rflucas-personal/food-menu/issues/new');
    assert.equal(url.searchParams.get('labels'), 'nova-receita');
    assert.equal(url.searchParams.get('title'), issue.titulo_issue);
    assert.equal(url.searchParams.get('body'), issue.corpo);
});

test('Criar: resumo conta conteúdo e não promete nome de arquivo', () => {
    const issue = RI.buildRecipeIssue({ payload: payload(), id: '' });
    assert.equal(issue.resumo.ingredientes, 2);
    assert.equal(issue.resumo.passos, 2);
    assert.equal(issue.resumo.tipo, 'Proteína');
    assert.equal(issue.resumo.arquivo, null, 'nome do arquivo é definido pelo agente');
});

test('Editar: mantém o arquivo alvo e proíbe criar receita nova', () => {
    const issue = RI.buildRecipeIssue({
        payload: payload({ titulo: 'Outro título qualquer' }),
        id: 'frango-empanado.json'
    });
    assert.equal(issue.operacao, 'EDITAR');
    assert.equal(issue.editando, true);
    assert.equal(issue.slug, 'frango-empanado');
    assert.equal(issue.arquivo, 'recipes/frango-empanado.json');
    assert.equal(issue.resumo.arquivo, 'recipes/frango-empanado.json');
    assert.equal(issue.titulo_issue, '[Receita - edição]: Outro título qualquer');
    assert.match(issue.corpo, /\*\*Operação:\*\* EDITAR/);
    assert.match(issue.corpo, /\*\*Slug alvo:\*\* frango-empanado/);
    assert.match(issue.corpo, /\*\*Arquivo alvo:\*\* recipes\/frango-empanado\.json/);
    assert.match(issue.corpo, /\*\*Instrução:\*\* EDITAR RECEITA EXISTENTE\. Não criar nova receita\./);
    assert.match(issue.corpo, /\*\*Não criar recipes\/outro-titulo-qualquer\.json novo; atualizar recipes\/frango-empanado\.json\.\*\*/);
    assert.match(issue.corpo, /\*\*Operação final:\*\* EDITAR; não misturar com exclusão\./);
});

test('Sem título não há issue (nada é enviado)', () => {
    assert.equal(RI.buildRecipeIssue({ payload: payload({ titulo: '   ' }), id: '' }), null);
    assert.equal(RI.buildRecipeIssue({}), null);
});

test('slugify normaliza acentos e espaços', () => {
    assert.equal(RI.slugify('Ação à Moda  da Casa!'), 'acao-a-moda-da-casa');
    assert.equal(RI.slugify(''), '');
});

test('recipes.html abre um diálogo acessível com link real para a issue', () => {
    assert.ok(html.includes('id="recipe-issue-dialog"'), 'diálogo de confirmação');
    assert.ok(/id="recipe-issue-dialog"[\s\S]{0,200}aria-modal="true"/.test(html), 'aria-modal');
    assert.ok(/id="recipe-issue-dialog"[\s\S]{0,300}aria-labelledby="recipe-issue-title"/.test(html), 'título ligado');
    assert.ok(/<a [^>]*id="issue-dialog-open"[^>]*target="_blank"/.test(html), 'link real (não popup)');
    assert.ok(html.includes('id="btn-copy-issue"'), 'cópia como alternativa');
    assert.ok(html.includes('id="btn-cancel-issue"'), 'voltar ao formulário');
    assert.ok(html.includes('recipe-issue.js'), 'núcleo puro carregado antes de recipes.js');
    assert.ok(html.indexOf('recipe-issue.js') < html.indexOf('recipes.js'), 'ordem dos scripts');
});

test('recipes.js confirma no app em vez de abrir janela silenciosa', () => {
    assert.ok(script.includes('RecipeIssue.buildRecipeIssue'), 'usa o construtor puro');
    assert.ok(!script.includes('window.open'), 'sem window.open (bloqueado em mobile)');
    assert.ok(script.includes('openIssueDialog'), 'abre o diálogo');
    assert.ok(script.includes('closeIssueDialog'), 'fecha o diálogo');
    assert.ok(script.includes('navigator.clipboard'), 'cópia com fallback');
});

test('app.css estiliza o diálogo com folha mobile e alvos de 44px', () => {
    assert.ok(/\.issue-dialog \.modal-content/.test(css), 'conteúdo do diálogo');
    assert.ok(/\.issue-summary/.test(css), 'resumo da receita');
    assert.ok(/\.issue-actions/.test(css), 'ações');
    assert.ok(/@media \(max-width: 1023px\)[\s\S]*issue-actions \.btn[\s\S]*44px/.test(css), 'toque 44px');
    assert.ok(/issue-dialog[\s\S]*align-items: flex-end/.test(css), 'folha inferior no mobile');
});

test('print.html continua sem o diálogo de envio', () => {
    assert.ok(!print.includes('recipe-issue-dialog'), 'print sem diálogo de issue');
    assert.ok(!print.includes('recipe-issue.js'), 'print não carrega o núcleo de issue');
});
