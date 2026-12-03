/**
 * script.js (v3) — Gerador de Cardápios (vanilla). Lógica pura em menu-core.js (window.MenuCore).
 *
 * MODELO:
 *  - Pessoa { nome, refeicoes_por_pessoa: x }  (x refeições por pessoa no final; substitui dias/porção).
 *  - Refeição = VÁRIAS receitas; direcionada a UMA pessoa; NÃO idêntica entre pessoas.
 *  - Cada receita tem gramas_por_refeicao (g) por refeição; g VARIA.
 *  - repeticoes (k) opcional: repetir uma instância idêntica k vezes; NÃO k=Σx.
 *  - Escala = (g × k) / W ; NÃO há toggle porção/grama. Individualizado + unificado.
 *  - `a gosto`/não-número não escalam; 2 casas; schema v3 retrocompatível v1/v2.
 */
const GITHUB_OWNER = 'rflucas-personal';
const GITHUB_REPO = 'food-menu';
const GITHUB_BRANCH = 'main';
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`;
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}`;

const MC = window.MenuCore;

let allRecipes = [];
let pessoas = [];            // [{id,nome,refeicoes_por_pessoa}]
let refeicoes = [];          // [{refeicao_id,nome,pessoa_id,repeticoes,receitas:[{file_id,gramas_por_refeicao}]}]
let currentRefeicaoId = null;
const PESSOAS_KEY = 'food-menu:pessoas';

function currentRefeicao() { return refeicoes.find(r => r.refeicao_id === currentRefeicaoId) || null; }
function recipeById(id) { return allRecipes.find(r => r.id === id) || null; }

// ================= persistência pessoas =================
function loadPessoas() {
    try {
        const raw = localStorage.getItem(PESSOAS_KEY);
        if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed) && parsed.length) { pessoas = parsed.map(p => MC.normalizePerson(p)); return; } }
    } catch (e) { /* ignore */ }
    pessoas = [MC.createPerson('Pessoa 1', 1)];
}
function savePessoas() { try { localStorage.setItem(PESSOAS_KEY, JSON.stringify(pessoas)); } catch (e) { /* ignore */ } }

// ================= init =================
document.addEventListener('DOMContentLoaded', () => {
    fetchRecipes();
    loadPessoas();
    addRefeicao('Refeição 1', pessoas[0].id);

    document.getElementById('btn-add-person').addEventListener('click', () => {
        pessoas = MC.addPerson(pessoas, MC.createPerson('Pessoa ' + (pessoas.length + 1), 1));
        savePessoas(); renderPessoas(); renderPersonOptions(); renderProgresso();
    });
    document.getElementById('meal-form').addEventListener('submit', addRecipeToCurrentMeal);
    document.getElementById('btn-new-meal').addEventListener('click', () => addRefeicao());
    document.getElementById('btn-generate').addEventListener('click', generateCardapio);
    const btnPrintNow = document.getElementById('btn-print-now'); if (btnPrintNow) btnPrintNow.addEventListener('click', printLastCardapio);
    const recipeSelect = document.getElementById('recipe-select');
    if (recipeSelect) recipeSelect.addEventListener('change', renderRecipeInfo);
    const gInput = document.getElementById('gramas-por-refeicao');
    if (gInput) gInput.addEventListener('input', renderRecipePreview);
    const pessoaSel = document.getElementById('pessoa-select');
    if (pessoaSel) pessoaSel.addEventListener('change', onPersonChange);


    renderPessoas(); renderPersonOptions(); renderProgresso(); renderRefeicoes();
});

// ================= receitas =================
async function fetchRecipes() {
    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/recipes`);
        if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
        const files = await response.json();
        const jsonFiles = files.filter(f => f.name.endsWith('.json') && f.type === 'file');
        allRecipes = [];
        for (const file of jsonFiles) {
            try { const rawResponse = await fetch(`${GITHUB_RAW_BASE}/recipes/${file.name}`); if (rawResponse.ok) { const d = await rawResponse.json(); allRecipes.push({ id: file.name, ...d }); } }
            catch (err) { console.warn(`Falha ao baixar ${file.name}:`, err); }
        }
        populateSelectors(); renderRecipeInfo();
    } catch (error) { console.error('Failed to fetch recipes:', error); showToast('Erro', 'Não foi possível carregar as receitas do GitHub.', true); }
}

function tipoLabel(tipo) { return { proteina: 'Proteína', acompanhamento: 'Acompanhamento', complemento: 'Complemento' }[tipo] || tipo || ''; }

function populateSelectors() {
    const sel = document.getElementById('recipe-select'); if (!sel) return;
    sel.querySelectorAll('option:not([value=""])').forEach(o => o.remove());
    const order = { proteina: 0, acompanhamento: 1, complemento: 2 };
    const sorted = allRecipes.slice().sort((a, b) => (order[a.tipo] ?? 9) - (order[b.tipo] ?? 9) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
    sorted.forEach(recipe => { const o = document.createElement('option'); o.value = recipe.id; o.textContent = `${recipe.titulo} (${tipoLabel(recipe.tipo)})`; sel.appendChild(o); });
    renderRecipeInfo();
}

// ================= pessoas =================
function renderPessoas() {
    const list = document.getElementById('pessoas-list'); if (!list) return;
    list.innerHTML = '';
    pessoas.forEach((p, idx) => {
        const row = document.createElement('div'); row.className = 'pessoa-row';
        row.innerHTML = `
            <div class="pessoa-nome"><label class="sr-only" for="pessoa-nome-${p.id}">Nome da pessoa ${idx + 1}</label>
                <input type="text" id="pessoa-nome-${p.id}" class="pessoa-nome-input" value="${escapeAttr(p.nome)}" data-id="${p.id}" aria-label="Nome da pessoa"></div>
            <div class="pessoa-porcoes"><label class="sr-only" for="pessoa-x-${p.id}">Refeições para ${escapeAttr(p.nome)}</label>
                <button type="button" class="step-btn" data-id="${p.id}" data-delta="-1" aria-label="Diminuir refeições de ${escapeAttr(p.nome)}">−</button>
                <input type="number" id="pessoa-x-${p.id}" class="pessoa-porcoes-input" min="1" step="1" value="${p.refeicoes_por_pessoa}" data-id="${p.id}" aria-label="Refeições para ${escapeAttr(p.nome)}">
                <button type="button" class="step-btn" data-id="${p.id}" data-delta="1" aria-label="Aumentar refeições de ${escapeAttr(p.nome)}">+</button>
                <span class="suffix">refeições</span></div>
            <button type="button" class="btn-remove pessoa-remove" data-id="${p.id}" aria-label="Remover ${escapeAttr(p.nome)}">Remover</button>`;
        list.appendChild(row);
    });
    list.querySelectorAll('.pessoa-nome-input').forEach(inp => inp.addEventListener('input', e => { pessoas = MC.renamePerson(pessoas, e.target.dataset.id, e.target.value); savePessoas(); renderProgresso(); renderPersonOptions(); }));
    list.querySelectorAll('.pessoa-porcoes-input').forEach(inp => inp.addEventListener('input', e => { pessoas = MC.setPersonMeals(pessoas, e.target.dataset.id, parseInt(e.target.value, 10) || 1); savePessoas(); renderProgresso(); }));
    list.querySelectorAll('.step-btn').forEach(btn => btn.addEventListener('click', e => { const id = e.target.dataset.id; const d = parseInt(e.target.dataset.delta, 10); const p = pessoas.find(x => x.id === id); if (!p) return; pessoas = MC.setPersonMeals(pessoas, id, p.refeicoes_por_pessoa + d); savePessoas(); renderPessoas(); renderProgresso(); }));
    list.querySelectorAll('.pessoa-remove').forEach(btn => btn.addEventListener('click', e => {
        if (pessoas.length <= 1) { showToast('Atenção', 'Mantenha ao menos uma pessoa.'); return; }
        const id = e.target.dataset.id; pessoas = MC.removePerson(pessoas, id);
        refeicoes.forEach(ref => { if (ref.pessoa_id === id) ref.pessoa_id = pessoas[0].id; });
        savePessoas(); renderPessoas(); renderPersonOptions(); renderProgresso(); renderRefeicoes();
    }));
}

function renderPersonOptions() {
    const sel = document.getElementById('pessoa-select'); if (!sel) return;
    const current = sel.value; sel.innerHTML = '';
    pessoas.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.nome; sel.appendChild(o); });
    if (current && pessoas.some(p => p.id === current)) sel.value = current;
    // refeição atual pertence a pessoa selecionada
    const ref = currentRefeicao(); if (ref && ref.pessoa_id && pessoas.some(p => p.id === ref.pessoa_id)) sel.value = ref.pessoa_id;
}

function onPersonChange() { renderRecipePreview(); }

// ================= receita info + preview =================
function renderRecipeInfo() {
    const info = document.getElementById('recipe-info'); const sel = document.getElementById('recipe-select'); if (!info || !sel) return;
    const recipe = recipeById(sel.value);
    if (!recipe) { info.innerHTML = '<span class="muted">Selecione uma receita para ver os detalhes.</span>'; renderRecipePreview(); return; }
    const gpp = MC.gramasPorPorcao(recipe); const W = MC.recipeTotalWeight(recipe); const total = MC.totalCookedGrams(recipe);
    const gppTxt = gpp != null ? `info: 1 porção da receita ≈ <strong>${fmt(gpp)} g</strong>` : '<span class="warn">peso não calculável</span>';
    info.innerHTML = `<span class="badge tipo-${escapeAttr(recipe.tipo)}">${tipoLabel(recipe.tipo)}</span> ${gppTxt} <span class="muted">· ${recipe.porcoes} porção(ões) no total${total > 0 ? ` · ~${fmt(total)} g cozido` : ''}${W ? '' : ' · sem peso'}</span>`;
    // sugere grams-por-refeição default = 1 porção-da-receita, se vazio
    const gInput = document.getElementById('gramas-por-refeicao');
    if (gInput && (gInput.value === '' || gInput.value == null)) { const d = MC.defaultGramsPerMeal(recipe); if (d != null) gInput.value = round2str(d); }
    renderRecipePreview();
}

function renderRecipePreview() {
    const prev = document.getElementById('assignment-preview'); if (!prev) return;
    const recipe = recipeById(document.getElementById('recipe-select')?.value);
    if (!recipe) { prev.innerHTML = ''; return; }
    const g = parseFloat(document.getElementById('gramas-por-refeicao')?.value);
    const k = currentRefeicao()?.repeticoes || 1;
    const gVal = isFinite(g) ? g : 0;
    const factor = MC.scaleFactor(recipe, gVal, k);
    if (factor == null) { prev.innerHTML = '<span class="warn">Receita sem peso calculável; ajuste ingredientes/unidades.</span>'; return; }
    const W = MC.recipeTotalWeight(recipe);
    prev.innerHTML = `Receita rende ~<strong>${fmt(W)} g</strong> cozido · nesta refeição <strong>${fmt(gVal)} g</strong>${k > 1 ? ` × ${k}` : ''} · escala <strong>${fmt(factor)}</strong> · <strong>${fmt(gVal * k)} g</strong> no total`;
}

// ================= refeições / receitas =================
function addRefeicao(nome, pessoa_id) {
    const pid = pessoa_id || document.getElementById('pessoa-select')?.value || pessoas[0]?.id || null;
    const ref = MC.createMeal({ nome: nome || ('Refeição ' + (refeicoes.length + 1)), pessoa_id: pid, repeticoes: 1, receitas: [] });
    refeicoes.push(ref); currentRefeicaoId = ref.refeicao_id;
    renderRefeicoes(); renderProgresso(); renderPersonOptions(); return ref;
}

function addRecipeToCurrentMeal(e) {
    e.preventDefault();
    const file_id = document.getElementById('recipe-select').value;
    const recipe = recipeById(file_id);
    const pessoa_id = document.getElementById('pessoa-select').value;
    let g = parseFloat(document.getElementById('gramas-por-refeicao').value);
    if (!isFinite(g)) { const d = recipe ? MC.defaultGramsPerMeal(recipe) : null; g = (d != null ? d : 0); }

    // garante refeição atual direcionada à pessoa
    let ref = currentRefeicao();
    if (!ref) ref = addRefeicao('Refeição ' + (refeicoes.length + 1), pessoa_id);
    ref.pessoa_id = pessoa_id || ref.pessoa_id || pessoas[0]?.id || null;

    const mr = MC.createMealRecipe({ file_id, gramas_por_refeicao: g });
    const errors = MC.validateMealRecipe(mr, recipe);
    if (errors.length) { showToast('Atenção', errors.join('; '), true); return; }

    ref.receitas.push(mr);
    renderRefeicoes(); renderProgresso();
    document.getElementById('gramas-por-refeicao').value = '';
}

function removeRecipeFromMeal(refeicaoId, idx) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.receitas.splice(idx, 1); renderRefeicoes(); renderProgresso(); }
function removeRefeicao(refeicaoId) { refeicoes = refeicoes.filter(r => r.refeicao_id !== refeicaoId); if (currentRefeicaoId === refeicaoId) currentRefeicaoId = refeicoes[0]?.refeicao_id || null; renderRefeicoes(); renderProgresso(); }
function selectRefeicao(id) { currentRefeicaoId = id; renderRefeicoes(); renderPersonOptions(); }
function setMealRepeticoes(refeicaoId, k) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.repeticoes = k >= 1 ? Math.round(k) : 1; renderRefeicoes(); renderProgresso(); renderRecipePreview(); }
function setMealPessoa(refeicaoId, pessoa_id) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.pessoa_id = pessoa_id; renderRefeicoes(); renderProgresso(); }
function editRecipeGrams(refeicaoId, idx, valor) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref || !ref.receitas[idx]) return; ref.receitas[idx].gramas_por_refeicao = parseFloat(valor) || 0; renderProgresso(); renderRefeicoes(); }

function renderRefeicoes() {
    const list = document.getElementById('meal-list'); if (!list) return;
    const personName = id => (pessoas.find(p => p.id === id)?.nome) || '—';
    if (!refeicoes.length) { list.innerHTML = '<p class="empty-state">Nenhuma refeição adicionada ainda.</p>'; return; }
    list.innerHTML = '';
    refeicoes.forEach((ref, index) => {
        const card = document.createElement('div'); card.className = 'meal-card' + (ref.refeicao_id === currentRefeicaoId ? ' active' : '');
        const receitas = (ref.receitas || []).map((mr, i) => {
            const recipe = recipeById(mr.file_id);
            const W = recipe ? MC.recipeTotalWeight(recipe) : null;
            const factor = recipe ? MC.scaleFactor(recipe, mr.gramas_por_refeicao, ref.repeticoes) : null;
            return `<li class="assignment">
                <span class="assignment-name">${escapeHtml(recipe ? recipe.titulo : mr.file_id)}</span>
                <span class="assignment-qty">
                    <label class="sr-only" for="g-${ref.refeicao_id}-${i}">Gramas por refeição</label>
                    <input type="number" id="g-${ref.refeicao_id}-${i}" class="assignment-qty-input" min="0" step="any" value="${mr.gramas_por_refeicao}" inputmode="decimal" onchange="editRecipeGrams('${ref.refeicao_id}', ${i}, this.value)"> g
                    <span class="muted">na refeição${W ? ` · receita ~${fmt(W)} g` : ''}${factor != null ? ` · escala ${fmt(factor)}` : ''}</span>
                </span>
                <button type="button" class="btn-remove" aria-label="Remover receita" onclick="removeRecipeFromMeal('${ref.refeicao_id}', ${i})">Remover</button></li>`;
        }).join('');

        const pessoaOptions = pessoas.map(p => `<option value="${p.id}" ${p.id === ref.pessoa_id ? 'selected' : ''}>${escapeHtml(p.nome)}</option>`).join('');
        card.innerHTML = `
            <div class="meal-card-head">
                <h3><button type="button" class="meal-select" onclick="selectRefeicao('${ref.refeicao_id}')" aria-pressed="${ref.refeicao_id === currentRefeicaoId}">${escapeHtml(ref.nome)}</button></h3>
                <button type="button" class="btn-remove" aria-label="Remover refeição ${index + 1}" onclick="removeRefeicao('${ref.refeicao_id}')">Remover refeição</button>
            </div>
            <div class="meal-meta">
                <label>Para <select class="meal-pessoa" aria-label="Pessoa da refeição" onchange="setMealPessoa('${ref.refeicao_id}', this.value)">${pessoaOptions}</select></label>
                <span class="person-badge">→ ${escapeHtml(personName(ref.pessoa_id))}</span>
                <label>Repetir <input type="number" class="repeticoes-input" min="1" step="1" value="${ref.repeticoes}" aria-label="Repetições idênticas" onchange="setMealRepeticoes('${ref.refeicao_id}', parseInt(this.value,10)||1)"> ×</label>
                <span class="muted">${(ref.receitas || []).length} receita(s) · ${ref.repeticoes} refeição(ões) idêntica(s)</span>
            </div>
            <ul class="assignment-list">${receitas || '<li class="empty-state">Adicione receitas a esta refeição.</li>'}</ul>`;
        list.appendChild(card);
    });
}

// ================= progresso (REFEIÇÕES por pessoa) =================
function renderProgresso() {
    const prog = MC.progressoPorPessoa(pessoas, refeicoes);
    const pp = document.getElementById('progresso-pessoas');
    if (pp) pp.innerHTML = prog.porPessoa.map(p => `<div class="pessoa-progress ${p.excedendo ? 'excedendo' : ''}"><span>${escapeHtml(p.nome)}</span><span class="muted">${p.alocado} / ${p.meta}${p.excedendo ? ' ⚠ excedendo' : ''}</span><div class="progress-bar-bg sm"><div class="progress-bar-fill" style="width:${Math.min(100, p.meta > 0 ? (p.alocado / p.meta) * 100 : 0)}%"></div></div></div>`).join('');
    const atuais = document.getElementById('porcoes-atuais'); const meta = document.getElementById('porcoes-meta');
    if (atuais) atuais.textContent = String(prog.totalAlocado); if (meta) meta.textContent = String(prog.totalMeta);
    const bar = document.getElementById('progress-bar');
    if (bar) { const pct = Math.min(100, prog.totalMeta > 0 ? (prog.totalAlocado / prog.totalMeta) * 100 : 0); bar.style.width = pct + '%'; const pb = bar.parentElement; if (pb) { pb.setAttribute('aria-valuenow', String(prog.totalAlocado)); pb.setAttribute('aria-valuemax', String(prog.totalMeta)); pb.setAttribute('aria-valuemin', '0'); } }
    const hint = document.getElementById('progress-hint'); if (hint) hint.textContent = prog.avisos.length ? prog.avisos.join(' · ') : 'Refeições alocadas por pessoa.';
    const btn = document.getElementById('btn-generate'); if (btn) btn.disabled = !refeicoes.some(r => (r.receitas || []).length > 0); // não bloqueia por over-alocação
}

// ================= gerar cardápio v3 =================
async function generateCardapio() {
    const btn = document.getElementById('btn-generate'); btn.disabled = true; btn.textContent = 'Gerando...';
    try {
        const cardapio = MC.buildCardapioV3({ pessoas, refeicoes }, recipeById, new Date().toISOString());
        const json = JSON.stringify(cardapio, null, 2);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `cardapio_${timestamp}.json`;

        // (1) persiste p/ impressão imediata em produção (não depende de GitHub API / commit / URL fetchável)
        try { localStorage.setItem('food-menu:last-print', json); localStorage.setItem('food-menu:last-cardapio', json); localStorage.setItem('food-menu:last-print-name', filename); } catch (e) { /* storage cheio/indisponível */ }

        // (2) baixa o arquivo JSON (salvar localmente continua funcionando)
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);

        // (3) expõe ação de imprimir o que foi gerado
        const printBtn = document.getElementById('btn-print-now'); if (printBtn) { printBtn.hidden = false; printBtn.disabled = false; }
        showToast('Sucesso!', `${filename} baixado. Use "Imprimir cardápio" ou abra o JSON salvo em print.html.`);
    } catch (error) { console.error('Error generating cardapio:', error); showToast('Erro', 'Ocorreu um erro ao gerar o cardápio.', true); }
    finally { btn.disabled = !refeicoes.some(r => (r.receitas || []).length > 0); btn.textContent = 'Gerar Arquivo JSON'; }
}

// ---- compat: scaleIngredients delega ao núcleo puro ----
function scaleIngredients(ingredientes, scale_factor) { return MC.scaleIngredients(ingredientes, scale_factor); }

// ================= toast =================
function showToast(title, message, isError = false) {
    const toast = document.getElementById('toast'); const titleEl = document.getElementById('toast-title'); const descEl = document.getElementById('toast-desc'); const iconEl = toast.querySelector('.toast-icon');
    titleEl.textContent = title; descEl.textContent = message; toast.style.borderLeftColor = isError ? 'var(--danger-color)' : 'var(--success-color)'; iconEl.textContent = isError ? '❌' : '✅';
    toast.classList.remove('hidden'); toast.setAttribute('role', 'status'); setTimeout(() => toast.classList.add('hidden'), 5000);
}

// ================= helpers =================
function fmt(n) { n = Number(n); if (!isFinite(n)) return '0'; return (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)).replace('.', ','); }
function round2str(n) { return String(Math.round(Number(n) * 100) / 100); }
function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function escapeAttr(s) { return escapeHtml(s); }

/** imprimir o último cardápio gerado SEM depender de GitHub API/URL fetchável. */
function printLastCardapio() {
    const key = 'food-menu:last-print';
    let has = false; try { has = !!localStorage.getItem(key) || !!localStorage.getItem('food-menu:last-cardapio'); } catch (e) {}
    const url = has ? `print.html?src=localstorage&key=${encodeURIComponent(key)}` : 'print.html';
    window.open(url, '_blank');
}

// ================= Viewer Modal =================
document.addEventListener('DOMContentLoaded', () => {
    const btnView = document.getElementById('btn-view-cardapios'); const btnClose = document.getElementById('btn-close-modal'); const modal = document.getElementById('viewer-modal');
    if (!btnView || !btnClose || !modal) return;
    btnView.addEventListener('click', openViewerModal); btnClose.addEventListener('click', closeViewerModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeViewerModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeViewerModal(); });
});
function openViewerModal() { document.getElementById('viewer-modal').classList.remove('hidden'); loadCardapiosList(); }
function closeViewerModal() { document.getElementById('viewer-modal').classList.add('hidden'); }
async function loadCardapiosList() {
    const listEl = document.getElementById('cardapio-list');
    const items = [];

    // (a) último cardápio gerado + salvos localmente (não depende de GitHub API)
    try {
        const last = localStorage.getItem('food-menu:last-print') || localStorage.getItem('food-menu:last-cardapio');
        if (last) items.push({ name: localStorage.getItem('food-menu:last-print-name') || 'cardápio salvo (neste navegador)', kind: 'local', key: 'food-menu:last-print' });
    } catch (e) { /* ignore */ }

    // (b) listar JSON salvos para impressão localmente? (downloads não são listáveis) -> oferecer abrir arquivo
    function render() {
        listEl.innerHTML = '';
        if (items.length === 0) { listEl.innerHTML = '<li class="loading-text">Nenhum cardápio acessível. Baixe um cardápio, ou abra um JSON salvo na tela de impressão.</li>'; }
        items.forEach(it => {
            const li = document.createElement('li'); li.innerHTML = `<span class="filename">${escapeHtml(it.name)}</span>`;
            li.addEventListener('click', () => {
                if (it.kind === 'local') window.open(`print.html?src=localstorage&key=${encodeURIComponent(it.key)}`, '_blank');
                else window.open(`print.html?file=${encodeURIComponent(it.url)}`, '_blank');
                closeViewerModal();
            });
            listEl.appendChild(li);
        });
        // sempre oferecer abrir arquivo local salvo
        const liOpen = document.createElement('li'); liOpen.innerHTML = '<span class="filename">📂 Abrir arquivo JSON salvo…</span>';
        liOpen.addEventListener('click', () => { closeViewerModal(); window.open(`print.html`, '_blank'); });
        listEl.appendChild(liOpen);
    }

    // (c) cardápios commitados no repo (melhor esforço; NÃO quebra se GitHub API falhar / rate-limit 403 / offline)
    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/cardapios`);
        if (response.ok) {
            const files = await response.json();
            (Array.isArray(files) ? files : []).filter(f => f.name.startsWith('cardapio_') && f.name.endsWith('.json')).forEach(file => items.push({ name: file.name, kind: 'gh', url: `${GITHUB_RAW_BASE}/cardapios/${file.name}` }));
        } // se !ok (ex.: 403 rate limit), silenciosamente usa local
    } catch (error) { console.warn('GitHub API indisponível (usando local).', error); }

    render();
}
