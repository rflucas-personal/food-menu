/**
 * print.js — glue de DOM para a tela de impressão. Lógica pura em menu-core.js + print-render.js.
 *
 * Funciona em produção SEM depender de URL fetchável / GitHub API:
 *   ?file=<url> (fetch) | ?data=/?json= (inline) | ?base64= | ?src=localstorage&key= | ?src=last
 *   + fallback: <input type="file"> para abrir um JSON salvo localmente.
 *   Suporta schema v1 (array) + v2 + v3 (normalizeCardapio).
 */
document.addEventListener('DOMContentLoaded', () => {
    resolveAndRender();
    wireFilePicker();
});

async function resolveAndRender() {
    const PS = window.PrintSource;
    const req = PS
        ? PS.parsePrintRequest(window.location.search, safeStorage())
        : { kind: window.location.search.includes('file=') ? 'url' : 'none', url: new URLSearchParams(window.location.search).get('file') };

    const contentEl = document.getElementById('content');

    if (req.kind === 'none') { showEmpty(contentEl); return; }

    if (req.kind === 'invalid') { showPrintError(contentEl, 'Não foi possível ler o cardápio inline.', req.error); return; }

    if (req.kind === 'inline') { renderPrintView(req.source || 'inline', req.cardapio); hidePicker(); return; }

    if (req.kind === 'local') {
        const PSr = window.PrintSource;
        const r = PSr ? PSr.readLocal(req.key, safeStorage()) : { ok: false };
        if (r.ok) { renderPrintView(req.key || 'local', r.value); hidePicker(); return; }
        showPrintError(contentEl, 'Cardápio não encontrado no armazenamento local.', 'Nada salvo em "' + (req.key || 'food-menu:last-print') + '". Gere um cardápio ou abra um arquivo JSON salvo.'); return;
    }

    if (req.kind === 'url') { await loadPrintData(req.url); return; }

    showEmpty(contentEl);
}

function safeStorage() { try { return window.localStorage; } catch (e) { return null; } }

async function loadPrintData(file) {
    const contentEl = document.getElementById('content');
    try {
        const response = await fetch(file);
        if (!response.ok) throw new Error(`Não foi possível carregar o cardápio: ${response.status}`);
        const cardapio = await response.json();
        renderPrintView(file, cardapio); hidePicker();
    } catch (error) {
        console.error(error);
        showPrintError(contentEl, 'Erro ao carregar os dados para impressão.', error.message + ' — URL inacessível/CORS. Abra o arquivo JSON salvo abaixo.');
    }
}

function renderPrintView(filename, cardapio) {
    const contentEl = document.getElementById('content');
    contentEl.innerHTML = window.PrintRender.buildCardapioHtml(cardapio, filename);
}

function esc(s) { return (window.PrintRender && window.PrintRender.escapeHtml) ? window.PrintRender.escapeHtml(s) : String(s == null ? '' : s); }

function showEmpty(contentEl) {
    contentEl.innerHTML = `
        <div class="print-fallback no-print" style="border:1px solid var(--glass-border);border-radius:var(--radius-md);padding:1.25rem;margin-bottom:1rem">
            <p style="margin-top:0"><strong>Nenhum cardápio especificado.</strong></p>
            <p class="muted">Abra um JSON salvo, ou use <code>print.html?file=&lt;url&gt;</code> / <code>?src=last</code> / <code>?data=</code>.</p>
        </div>`;
}

function showPrintError(contentEl, msg, detail) {
    contentEl.innerHTML = `
        <p style="color:red">${esc(msg)}</p>
        ${detail ? `<p class="muted">Detalhes: ${esc(detail)}</p>` : ''}
        <div class="print-fallback no-print" style="border:1px solid var(--glass-border);border-radius:var(--radius-md);padding:1.25rem;margin-top:1rem"><p class="muted">Abra o arquivo <code>cardapio_*.json</code> salvo abaixo para imprimir sem depender do GitHub.</p></div>`;
}

// ---- abrir arquivo local salvo ----
function wireFilePicker() {
    const inp = document.getElementById('print-file');
    if (!inp) return;
    inp.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        try { const text = await f.text(); const cardapio = JSON.parse(text); renderPrintView(f.name, cardapio); hidePicker(); }
        catch (err) { showPrintError(document.getElementById('content'), 'JSON inválido no arquivo.', err.message); }
    });
}
function hidePicker() { const pk = document.getElementById('print-picker'); if (pk) pk.classList.add('hidden'); }

// ---- compatibilidade: mantém as funções antigas delegando ao núcleo puro ----
function consolidateIngredients(cardapio) {
    const list = window.MenuCore.consolidateIngredients(cardapio);
    const out = {};
    list.forEach(item => {
        out[item.nome] = {};
        item.units.forEach(u => { out[item.nome][u.unidade] = { sum: u.sum, isText: u.isText, textValues: new Set(u.textValues) }; });
    });
    return out;
}

function consolidateRecipes(cardapio) { return window.MenuCore.consolidateRecipes(cardapio); }
