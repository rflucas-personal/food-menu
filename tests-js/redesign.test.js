// TDD — redesign visual: tokens aplicados, a11y, print/PDF, sem emoji como ícones.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PrintRender = require('../static/print-render.js');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const css = read('static/style.css');
const index = read('static/index.html');
const recipes = read('static/recipes.html');
const print = read('static/print.html');

const sampleV3 = {
    versao: 3,
    pessoas: [{ id: 'p1', nome: 'Ana', refeicoes_por_pessoa: 1 }],
    refeicoes: [{ refeicao_id: 'r1', nome: 'Almoço', pessoa_id: 'p1', repeticoes: 1, receitas: [{ file_id: 'a.json', titulo: 'Arroz', tipo: 'acompanhamento', gramas_por_refeicao: 100, ingredientes: [{ nome: 'Arroz', quantidade: [{ quantidade: 1, unidade_de_medida: 'xícara' }] }], modo_de_preparo: ['Cozinhar'], porcoes_geradas: 1, porcoes: 1 }] }]
};

test('CSS aplica tokens DESIGN (não fica só Inter/slate/blue incumbente)', () => {
    assert.ok(css.includes('#FFF8EF'), 'surface warm paper');
    assert.ok(css.includes('#B84A28'), 'primary clay');
    assert.ok(css.includes('#1F2933'), 'on-surface ink');
    assert.ok(/Atkinson Hyperlegible/.test(css), 'tipografia acessível');
    assert.ok(css.includes('--color-primary') || css.includes('--accent-color'), 'token exposto');
});

test('a11y: skip-link, foco visível, 44px, motion reduzida, semantic HTML', () => {
    assert.ok(index.includes('skip-link'), 'skip-link index');
    assert.ok(recipes.includes('skip-link'), 'skip-link recipes');
    assert.ok(print.includes('skip-link'), 'skip-link print');
    assert.ok(/min-height:\s*44px/.test(css), 'touch 44px');
    assert.ok(/button[\s\S]*font-family:\s*inherit/.test(css), 'botão herda fonte');
    assert.ok(/focus-visible/.test(css), 'focus-visible');
    assert.ok(/prefers-reduced-motion:\s*reduce/.test(css), 'reduced motion');
    assert.ok(!/transition:\s*all/.test(css), 'sem transition all');
});

test('print/PDF: @page A4, quebra limpa, sem animação, oculta chrome, orphans/widows', () => {
    assert.ok(/@page\s*\{[^}]*size:\s*A4/.test(css), '@page A4');
    assert.ok(/margin:\s*14mm/.test(css), 'margem A4');
    assert.ok(/break-inside:\s*avoid/.test(css), 'break-inside');
    assert.ok(/orphans:\s*3/.test(css), 'orphans');
    assert.ok(/widows:\s*3/.test(css), 'widows');
    assert.ok(/@media print[\s\S]*animation:\s*none/.test(css), 'print sem animação');
    assert.ok(/@media print[\s\S]*\.no-print[\s\S]*display:\s*none\s*!important/.test(css), 'no-print');
    assert.ok(/\.print-picker/.test(css) && /@media print[\s\S]*print-picker[\s\S]*display:\s*none/.test(css), 'print-picker oculto');
});

test('print-render: hierarquia PDF unificada, sem emoji como ícone', () => {
    const html = PrintRender.buildCardapioHtml(sampleV3, 'x.json');
    assert.ok(html.includes('Cardápio individualizado'));
    assert.ok(html.includes('Lista de Compras Consolidada'));
    assert.ok(html.includes('Guia de Preparação'));
    assert.ok(html.includes('Guia de Montagem'));
    assert.ok(!html.includes('🛒') && !html.includes('👨‍🍳') && !html.includes('🍱'), 'sem emoji icon');
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html), 'sem símbolos emoji');
});

test('redesign preserva contratos determinísticos e impressão', () => {
    const script = read('static/script.js');
    assert.ok(script.includes('Salvar cardápio'));
    assert.ok(script.includes('print.html?src=localstorage'));
    assert.ok(!script.includes('Blob') || !script.includes('a.download'), 'sem download obrigatório');
    assert.ok(read('static/menu-core.js').includes('buildCardapioV3'));
    assert.ok(read('static/print-source.js').includes('localstorage'));
    assert.ok(print.includes('print-file'));
    assert.ok(print.includes('print-source.js'));
});

test('mobile: barra de ação separada não cobre a seleção de receitas', () => {
    // `.summary-panel` (contém `#meal-list` + refeições) NÃO pode ser sticky/fixed full-height no mobile.
    const mobile = css.slice(css.indexOf('@media (max-width: 720px)'));
    assert.ok(!/\.summary-panel\s*\{[^}]*position:\s*sticky/.test(mobile), 'summary-panel não sticky');
    assert.ok(!/\.summary-panel\s*\{[^}]*position:\s*fixed/.test(mobile), 'summary-panel não fixed');
    assert.ok(!/\.meal-card\s*\{[^}]*position:\s*fixed/.test(css), 'meal-card não fixed');
    assert.ok(index.includes('bottom-bar'), 'barra de ação separada');
    // no mobile, NADA do resumo pode cobrir `#meal-form`/seleção de receitas.
    assert.ok(!/\.summary-actions\s*\{[^}]*position:\s*sticky/.test(mobile), 'summary-actions não sticky no mobile');
    assert.ok(!/\.summary-actions\s*\{[^}]*position:\s*fixed/.test(mobile), 'summary-actions não fixed no mobile');
    assert.ok(!/\.meal-list\s*\{[^}]*position:\s*fixed/.test(css), 'meal-list não fixed');
    const appCss = read('static/app.css');
    assert.ok(/\.bottom-bar\s*\{[^}]*display:\s*none/.test(appCss), 'bottom-bar oculta por padrão');
    assert.ok(!/\.bottom-bar\s*\{[^}]*position:\s*(sticky|fixed)/.test(appCss), 'bottom-bar não flutua sobre o conteúdo');
});

test('layout compacto: 3 painéis, abas mobile, linha densa e tokens sóbrios', () => {
    assert.ok(index.includes('class="rail pane"') && index.includes('class="catalog pane"') && index.includes('class="inspector pane"'), '3 painéis');
    assert.ok(index.includes('role="tablist"') && index.includes('data-tab="receitas"') && index.includes('data-tab="cardapio"'), 'abas mobile');
    assert.ok(index.includes('id="density"') && index.includes('data-view="receitas"'), 'densidade + view');
    const appCss = read('static/app.css');
    assert.ok(appCss.includes('--row: 36px') && appCss.includes('--ctl: 32px'), 'densidade desktop');
    assert.ok(appCss.includes('grid-template-columns: 268px minmax(0, 1fr) 384px'), 'grade de 3 painéis');
    assert.ok(/@media\s*\(max-width:\s*1023px\)[\s\S]*--row:\s*52px/.test(appCss), 'densidade mobile');
    assert.ok(appCss.includes('--paper: #F6F3EE') && appCss.includes('--accent: #A8431F'), 'tokens compactos');
    assert.ok(/prefers-reduced-motion:\s*reduce/.test(appCss), 'reduced motion no app');
    assert.ok(index.includes('app.css'), 'index carrega app.css');
    assert.ok(recipes.includes('app.css'), 'recipes carrega app.css');
    assert.ok(!print.includes('app.css'), 'print NÃO carrega app.css');
});
