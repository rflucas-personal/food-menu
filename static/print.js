/**
 * print.js — glue de DOM para a tela de impressão.
 * Lógica pura em menu-core.js + print-render.js. Suporta schema v1 + v2.
 */
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const file = urlParams.get('file');

    if (!file) {
        document.getElementById('content').innerHTML = '<p class="danger-color">Nenhum arquivo especificado.</p>';
        return;
    }

    loadPrintData(file);
});

async function loadPrintData(file) {
    try {
        const response = await fetch(file);

        if (!response.ok) {
            throw new Error(`Não foi possível carregar o cardápio: ${response.status}`);
        }

        const cardapio = await response.json();
        renderPrintView(file, cardapio);

    } catch (error) {
        console.error(error);
        document.getElementById('content').innerHTML = `
            <p style="color:red">Erro ao carregar os dados para impressão.</p>
            <p>Detalhes: ${(window.PrintRender ? window.PrintRender.escapeHtml(error.message) : error.message)}</p>
            <p>Certifique-se de que o arquivo é acessível (ex: raw.githubusercontent.com ou arquivo local).</p>
        `;
    }
}

function renderPrintView(filename, cardapio) {
    const contentEl = document.getElementById('content');
    contentEl.innerHTML = window.PrintRender.buildCardapioHtml(cardapio, filename);
}

// ---- compatibilidade: mantém as funções antigas delegando ao núcleo puro ----
function consolidateIngredients(cardapio) {
    // forma legada: objeto keyed por nome -> unidade -> {sum,isText,textValues:Set}
    const list = window.MenuCore.consolidateIngredients(cardapio);
    const out = {};
    list.forEach(item => {
        out[item.nome] = {};
        item.units.forEach(u => {
            out[item.nome][u.unidade] = { sum: u.sum, isText: u.isText, textValues: new Set(u.textValues) };
        });
    });
    return out;
}

function consolidateRecipes(cardapio) {
    return window.MenuCore.consolidateRecipes(cardapio);
}
