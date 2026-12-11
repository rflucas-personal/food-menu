/**
 * script.js (v4) — Gerador de Cardápios (vanilla). Lógica pura em menu-core.js (window.MenuCore).
 *
 * USABILIDADE / MODELO:
 *  - Pessoa { nome, refeicoes_por_pessoa: x }  (x refeições por pessoa no final; substitui dias/porção).
 *  - Refeição = VÁRIAS receitas; direcionada a UMA pessoa; NÃO idêntica entre pessoas. Nome editável.
 *  - Busca de receitas em TABELA filtrável (texto + chips de tipo), com scroll interno e botão + por linha.
 *  - A receita entra com 1 porção por padrão; as GRAMAS são editadas APENAS no card da refeição.
 *  - repeticoes (k) opcional na própria refeição: repetir uma instância idêntica k vezes; NÃO k=Σx.
 *  - Escala = (g × k) / W ; NÃO há toggle porção/grama. Individualizado + unificado.
 *  - `a gosto`/não-número não escalam; 2 casas; schema v3 retrocompatível v1/v2.
 *  - Quem come é definido UMA vez na refeição (não duplicado no formulário de adicionar receita).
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
let recipeTypeFilter = '';   // '' = todos; proteina|acompanhamento|complemento
const PESSOAS_KEY = 'food-menu:pessoas';
const RECIPE_TYPES = [
    { value: '', label: 'Todos' },
    { value: 'proteina', label: 'Proteína' },
    { value: 'acompanhamento', label: 'Acompanhamento' },
    { value: 'complemento', label: 'Complemento' }
];

function currentRefeicao() { return refeicoes.find(r => r.refeicao_id === currentRefeicaoId) || null; }
function recipeById(id) { return allRecipes.find(r => r.id === id) || null; }
function personName(id) { return pessoas.find(p => p.id === id)?.nome || '—'; }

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
        savePessoas(); renderPessoas(); renderMealOptions(); renderProgresso();
    });
    document.getElementById('meal-form').addEventListener('submit', (e) => e.preventDefault());
    document.getElementById('btn-new-meal').addEventListener('click', () => addRefeicao());
    document.getElementById('btn-generate').addEventListener('click', generateCardapio);
    const btnPrintNow = document.getElementById('btn-print-now'); if (btnPrintNow) btnPrintNow.addEventListener('click', printLastCardapio);

    const mealSel = document.getElementById('meal-select');
    if (mealSel) mealSel.addEventListener('change', onMealTargetChange);
    const recipeSearch = document.getElementById('recipe-search');
    if (recipeSearch) recipeSearch.addEventListener('input', renderRecipeTable);

    renderTypeFilters();
    renderPessoas(); renderMealOptions(); renderProgresso(); renderRefeicoes();
});

function onMealTargetChange() { const id = document.getElementById('meal-select').value; if (id) currentRefeicaoId = id; renderRefeicoes(); }

// ================= receitas =================
async function fetchRecipes() {
    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/recipes`);
        if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
        const files = await response.json();
        const jsonFiles = files.filter(f => f.name.endsWith('.json') && f.type === 'file');
        const loaded = [];
        const queue = jsonFiles.slice();
        // baixa em paralelo com concorrência limitada (64 receitas em ~1s em vez de ~15s sequencial)
        async function worker() {
            while (queue.length) {
                const file = queue.shift();
                try {
                    const rawResponse = await fetch(`${GITHUB_RAW_BASE}/recipes/${file.name}`);
                    if (rawResponse.ok) { const d = await rawResponse.json(); loaded.push({ id: file.name, ...d }); }
                } catch (err) { console.warn(`Falha ao baixar ${file.name}:`, err); }
            }
        }
        await Promise.all(Array.from({ length: Math.min(8, jsonFiles.length) }, worker));
        allRecipes = loaded;
        renderTypeFilters(); renderRecipeTable();
    } catch (error) { console.warn('Failed to fetch recipes:', error); showToast('Erro', 'Não foi possível carregar as receitas do GitHub.', true); }
}

function tipoLabel(tipo) { return { proteina: 'Proteína', acompanhamento: 'Acompanhamento', complemento: 'Complemento' }[tipo] || tipo || ''; }

// ================= busca de receitas (tabela) =================
function renderTypeFilters() {
    const box = document.getElementById('recipe-type-filters'); if (!box) return;
    box.innerHTML = '';
    RECIPE_TYPES.forEach(t => {
        const count = t.value ? allRecipes.filter(r => r.tipo === t.value).length : allRecipes.length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-filter';
        btn.dataset.type = t.value;
        btn.setAttribute('aria-pressed', String(recipeTypeFilter === t.value));
        btn.textContent = allRecipes.length ? `${t.label} · ${count}` : t.label;
        btn.addEventListener('click', () => { recipeTypeFilter = t.value; renderTypeFilters(); renderRecipeTable(); document.getElementById('recipe-search')?.focus(); });
        box.appendChild(btn);
    });
}

function renderRecipeTable() {
    const tbody = document.getElementById('recipe-table-body'); if (!tbody) return;
    const query = document.getElementById('recipe-search')?.value || '';
    const filtered = MC.filterRecipes(allRecipes, query, recipeTypeFilter);
    const wrap = tbody.closest('.recipe-table-wrap');
    const scrollTop = wrap ? wrap.scrollTop : 0;

    tbody.innerHTML = '';
    filtered.forEach(recipe => {
        const tr = document.createElement('tr');
        tr.className = 'recipe-row';
        const gpp = MC.gramasPorPorcao(recipe);
        const tags = (recipe.tags || []).slice(0, 3).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('');
        tr.innerHTML = `
            <td class="recipe-title-cell">
                <span class="recipe-title">${escapeHtml(recipe.titulo)}</span>
                ${tags ? `<span class="recipe-tags">${tags}</span>` : ''}
            </td>
            <td><span class="badge tipo-${escapeAttr(recipe.tipo)}">${escapeHtml(tipoLabel(recipe.tipo))}</span></td>
            <td class="col-porcao recipe-porcao">${gpp != null ? `${fmt(gpp)} g` : '—'}</td>
            <td class="col-add">
                <button type="button" class="recipe-add-btn" aria-label="Adicionar ${escapeAttr(recipe.titulo)} à refeição" title="Adicionar à refeição">+</button>
            </td>`;
        tr.querySelector('.recipe-add-btn').addEventListener('click', () => addRecipeToMealById(recipe.id));
        tbody.appendChild(tr);
    });

    const empty = document.getElementById('recipe-table-empty');
    if (empty) empty.hidden = filtered.length > 0;

    const info = document.getElementById('recipe-info');
    if (info) {
        if (!allRecipes.length) info.innerHTML = '<span class="muted">Carregando receitas…</span>';
        else info.innerHTML = `<span class="muted"><strong>${filtered.length}</strong> de ${allRecipes.length} receita(s)</span>`;
    }

    syncRecipeSelect(filtered);
    if (wrap) wrap.scrollTop = scrollTop;
}

/** mantém o <select> legado em sincronia (compatibilidade); invisível na UI. */
function syncRecipeSelect(visible) {
    const sel = document.getElementById('recipe-select'); if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="" disabled selected>Selecione a receita…</option>';
    visible.forEach(recipe => { const o = document.createElement('option'); o.value = recipe.id; o.textContent = recipe.titulo; sel.appendChild(o); });
    if (current && visible.some(r => r.id === current)) sel.value = current;
}

// ================= pessoas =================
function renderPessoas() {
    const list = document.getElementById('pessoas-list'); if (!list) return;
    list.innerHTML = '';
    pessoas.forEach((p, idx) => {
        const row = document.createElement('div'); row.className = 'pessoa-row';
        row.innerHTML = `
            <div class="pessoa-nome"><label class="sr-only" for="pessoa-nome-${p.id}">Nome da pessoa ${idx + 1}</label>
                <input type="text" id="pessoa-nome-${p.id}" class="pessoa-nome-input" name="pessoa-nome" value="${escapeAttr(p.nome)}" data-id="${p.id}" aria-label="Nome da pessoa" autocomplete="off"></div>
            <div class="pessoa-porcoes"><label class="sr-only" for="pessoa-x-${p.id}">Refeições para ${escapeAttr(p.nome)}</label>
                <button type="button" class="step-btn" data-id="${p.id}" data-delta="-1" aria-label="Diminuir refeições de ${escapeAttr(p.nome)}">−</button>
                <input type="number" id="pessoa-x-${p.id}" class="pessoa-porcoes-input" name="refeicoes-por-pessoa" min="1" step="1" value="${p.refeicoes_por_pessoa}" data-id="${p.id}" aria-label="Refeições para ${escapeAttr(p.nome)}" autocomplete="off">
                <button type="button" class="step-btn" data-id="${p.id}" data-delta="1" aria-label="Aumentar refeições de ${escapeAttr(p.nome)}">+</button>
                <span class="suffix">refeições</span></div>
            <button type="button" class="btn-remove pessoa-remove" data-id="${p.id}" aria-label="Remover ${escapeAttr(p.nome)}">Remover</button>`;
        list.appendChild(row);
    });
    list.querySelectorAll('.pessoa-nome-input').forEach(inp => inp.addEventListener('input', e => { pessoas = MC.renamePerson(pessoas, e.target.dataset.id, e.target.value); savePessoas(); renderProgresso(); renderMealOptions(); renderRefeicoes(); }));
    list.querySelectorAll('.pessoa-porcoes-input').forEach(inp => inp.addEventListener('input', e => { pessoas = MC.setPersonMeals(pessoas, e.target.dataset.id, parseInt(e.target.value, 10) || 1); savePessoas(); renderProgresso(); }));
    list.querySelectorAll('.step-btn').forEach(btn => btn.addEventListener('click', e => { const id = e.target.dataset.id; const d = parseInt(e.target.dataset.delta, 10); const p = pessoas.find(x => x.id === id); if (!p) return; pessoas = MC.setPersonMeals(pessoas, id, p.refeicoes_por_pessoa + d); savePessoas(); renderPessoas(); renderProgresso(); }));
    list.querySelectorAll('.pessoa-remove').forEach(btn => btn.addEventListener('click', e => {
        if (pessoas.length <= 1) { showToast('Atenção', 'Mantenha ao menos uma pessoa.'); return; }
        const id = e.target.dataset.id; pessoas = MC.removePerson(pessoas, id);
        refeicoes.forEach(ref => { if (ref.pessoa_id === id) ref.pessoa_id = pessoas[0].id; });
        savePessoas(); renderPessoas(); renderMealOptions(); renderProgresso(); renderRefeicoes();
    }));
}

// ================= refeições / receitas =================
function addRefeicao(nome, pessoa_id) {
    const pid = pessoa_id || currentRefeicao()?.pessoa_id || pessoas[0]?.id || null;
    const ref = MC.createMeal({ nome: nome || ('Refeição ' + (refeicoes.length + 1)), pessoa_id: pid, repeticoes: 1, receitas: [] });
    refeicoes.push(ref); currentRefeicaoId = ref.refeicao_id;
    renderRefeicoes(); renderProgresso(); renderMealOptions(); return ref;
}

/** adiciona uma receita à refeição alvo com 1 porção por padrão; gramas são ajustadas no card. */
function addRecipeToMealById(file_id) {
    const recipe = recipeById(file_id);
    if (!file_id || !recipe) { showToast('Atenção', 'Selecione uma receita.', true); return; }

    const d = MC.defaultGramsPerMeal(recipe);
    const g = d != null ? d : 0;

    // refeição alvo = selecionada no formulário (não precisa reescolher pessoa: ela está na refeição)
    const targetId = document.getElementById('meal-select')?.value || currentRefeicaoId;
    let ref = refeicoes.find(r => r.refeicao_id === targetId);
    if (!ref) ref = addRefeicao('Refeição ' + (refeicoes.length + 1), pessoas[0]?.id);
    currentRefeicaoId = ref.refeicao_id;

    const mr = MC.createMealRecipe({ file_id, gramas_por_refeicao: g });
    const errors = MC.validateMealRecipe(mr, recipe);
    if (errors.length) { showToast('Atenção', errors.join('; '), true); return; }

    ref.receitas.push(mr);
    renderRefeicoes(); renderProgresso(); renderMealOptions();
    // espelha no select legado (compatibilidade) e mantém o alvo para adicionar outra receita
    const recipeSel = document.getElementById('recipe-select'); if (recipeSel) recipeSel.value = file_id;
    showToast('Receita adicionada', `${recipe.titulo} → ${ref.nome} · 1 porção (${fmt(g)} g). Ajuste as gramas no cardápio.`);
}

function removeRecipeFromMeal(refeicaoId, idx) {
    const i = refeicoes.findIndex(r => r.refeicao_id === refeicaoId); if (i < 0) return;
    refeicoes[i] = MC.removeRecipeAt(refeicoes[i], idx);
    renderRefeicoes(); renderProgresso();
}
function removeRefeicao(refeicaoId) { refeicoes = refeicoes.filter(r => r.refeicao_id !== refeicaoId); if (currentRefeicaoId === refeicaoId) currentRefeicaoId = refeicoes[0]?.refeicao_id || null; renderRefeicoes(); renderProgresso(); renderMealOptions(); }
function selectRefeicao(id) { currentRefeicaoId = id; renderRefeicoes(); renderMealOptions(); }
function setMealRepeticoes(refeicaoId, k) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.repeticoes = k >= 1 ? Math.round(k) : 1; renderRefeicoes(); renderProgresso(); }
function setMealPessoa(refeicaoId, pessoa_id) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.pessoa_id = pessoa_id; renderRefeicoes(); renderProgresso(); renderMealOptions(); }
function renameMeal(refeicaoId, nome) { refeicoes = MC.renameMeal(refeicoes, refeicaoId, nome); renderProgresso(); renderMealOptions(); }
function editRecipeGrams(refeicaoId, idx, valor) {
    const i = refeicoes.findIndex(r => r.refeicao_id === refeicaoId); if (i < 0) return;
    const updated = MC.setMealRecipeGrams(refeicoes[i], idx, valor);
    refeicoes[i] = updated; renderProgresso();
    const mr = updated.receitas[idx];
    const recipe = mr ? recipeById(mr.file_id) : null;
    const k = refeicoes[i].repeticoes || 1;
    const factor = recipe ? MC.scaleFactor(recipe, mr.gramas_por_refeicao, k) : null;
    const scaleEl = document.getElementById(`scale-${refeicaoId}-${idx}`);
    if (scaleEl) scaleEl.textContent = factor != null ? `· escala ${fmt(factor)}` : '';
    const totalEl = document.getElementById(`total-${refeicaoId}-${idx}`);
    if (totalEl) totalEl.textContent = factor != null ? `· total ${fmt(mr.gramas_por_refeicao * k)} g` : '';
}

// ================= render refeições (agrupado por pessoa) =================
function renderRefeicoes() {
    const list = document.getElementById('meal-list'); if (!list) return;
    if (!refeicoes.length) { list.innerHTML = '<p class="empty-state">Nenhuma refeição adicionada ainda. Use <strong>+ Nova refeição</strong> e adicione receitas.</p>'; return; }
    list.innerHTML = '';

    const groups = pessoas.map(p => ({ pessoa: p, refs: refeicoes.filter(r => r.pessoa_id === p.id) }));
    const orfas = refeicoes.filter(r => !pessoas.some(p => p.id === r.pessoa_id));
    if (orfas.length) groups.push({ pessoa: { id: null, nome: 'Sem pessoa' }, refs: orfas });

    groups.forEach(g => {
        const section = document.createElement('section'); section.className = 'meal-group';
        const head = document.createElement('div'); head.className = 'meal-group-head';
        head.innerHTML = `<h3 class="meal-group-title">${escapeHtml(g.pessoa.nome)}</h3>`;
        if (g.pessoa.id) { const addBtn = document.createElement('button'); addBtn.type = 'button'; addBtn.className = 'btn-outline btn-add-meal-person'; addBtn.textContent = '+ Nova refeição'; addBtn.setAttribute('aria-label', `Nova refeição para ${g.pessoa.nome}`); addBtn.addEventListener('click', () => addRefeicao(null, g.pessoa.id)); head.appendChild(addBtn); }
        section.appendChild(head);

        if (!g.refs.length) { const empty = document.createElement('p'); empty.className = 'empty-state meal-empty'; empty.textContent = 'Nenhuma refeição ainda.'; section.appendChild(empty); }
        g.refs.forEach((ref) => section.appendChild(buildMealCard(ref)));
        list.appendChild(section);
    });
}

function buildMealCard(ref) {
    const card = document.createElement('div'); card.className = 'meal-card' + (ref.refeicao_id === currentRefeicaoId ? ' active' : '');
    const k = ref.repeticoes || 1;
    const receitas = (ref.receitas || []).map((mr, i) => {
        const recipe = recipeById(mr.file_id);
        const titulo = recipe ? recipe.titulo : mr.file_id;
        const W = recipe ? MC.recipeTotalWeight(recipe) : null;
        const factor = recipe ? MC.scaleFactor(recipe, mr.gramas_por_refeicao, k) : null;
        const grams = Number(mr.gramas_por_refeicao) || 0;
        const totalTxt = factor != null ? `· total ${fmt(grams * k)} g` : '';
        return `<li class="assignment">
            <span class="assignment-name">${escapeHtml(titulo)}</span>
            <span class="assignment-qty">
                <label class="sr-only" for="g-${ref.refeicao_id}-${i}">Gramas nesta refeição</label>
                <input type="number" id="g-${ref.refeicao_id}-${i}" class="assignment-qty-input" name="gramas-por-refeicao" min="0" step="any" value="${mr.gramas_por_refeicao}" inputmode="decimal" autocomplete="off" data-refeicao-id="${ref.refeicao_id}" data-idx="${i}"> g
                <span class="muted">nesta refeição${W != null ? ` · receita ~${fmt(W)} g` : ' · sem peso'}</span>
                <span class="muted scale-info" id="scale-${ref.refeicao_id}-${i}">${factor != null ? `· escala ${fmt(factor)}` : ''}</span>
                <span class="muted assignment-total" id="total-${ref.refeicao_id}-${i}">${totalTxt}</span>
            </span>
            <button type="button" class="btn-remove assignment-remove" aria-label="Remover receita ${escapeAttr(titulo)}" data-refeicao-id="${ref.refeicao_id}" data-idx="${i}">Remover</button></li>`;
    }).join('');

    const pessoaOptions = pessoas.map(p => `<option value="${p.id}" ${p.id === ref.pessoa_id ? 'selected' : ''}>${escapeHtml(p.nome)}</option>`).join('');
    card.innerHTML = `
        <div class="meal-card-head">
            <h3><label class="sr-only" for="meal-nome-${ref.refeicao_id}">Nome da refeição</label>
                <input type="text" id="meal-nome-${ref.refeicao_id}" class="meal-nome-input" name="nome-refeicao" value="${escapeAttr(ref.nome)}" aria-label="Nome da refeição" autocomplete="off"></h3>
            <button type="button" class="btn-remove meal-remove" aria-label="Remover refeição ${escapeAttr(ref.nome)}">Remover refeição</button>
        </div>
        <div class="meal-meta">
            <label>Para <select class="meal-pessoa" name="pessoa" aria-label="Pessoa da refeição">${pessoaOptions}</select></label>
            <label>Repetir <input type="number" class="repeticoes-input" name="repeticoes" min="1" step="1" value="${k}" aria-label="Repetições idênticas" autocomplete="off"> ×</label>
            <span class="muted">${(ref.receitas || []).length} receita(s)${k > 1 ? ` · ${k} refeição(ões) idêntica(s)` : ''}</span>
        </div>
        <ul class="assignment-list">${receitas || '<li class="empty-state">Adicione receitas a esta refeição.</li>'}</ul>`;

    card.querySelectorAll('.assignment-qty-input').forEach(inp => inp.addEventListener('change', e => {
        editRecipeGrams(e.target.dataset.refeicaoId, parseInt(e.target.dataset.idx, 10), e.target.value);
    }));
    card.querySelectorAll('.assignment-remove').forEach(btn => btn.addEventListener('click', e => {
        removeRecipeFromMeal(e.target.dataset.refeicaoId, parseInt(e.target.dataset.idx, 10));
    }));
    card.querySelector('.meal-nome-input')?.addEventListener('change', e => renameMeal(ref.refeicao_id, e.target.value));
    card.querySelector('.meal-pessoa')?.addEventListener('change', e => setMealPessoa(ref.refeicao_id, e.target.value));
    card.querySelector('.repeticoes-input')?.addEventListener('change', e => setMealRepeticoes(ref.refeicao_id, parseInt(e.target.value, 10) || 1));
    card.querySelector('.meal-remove')?.addEventListener('click', () => removeRefeicao(ref.refeicao_id));
    // marca refeição atual ao focar
    card.addEventListener('focusin', () => { if (currentRefeicaoId !== ref.refeicao_id) { currentRefeicaoId = ref.refeicao_id; renderMealOptions(); } });
    return card;
}

// ================= opções de refeição (alvo do formulário) =================
function renderMealOptions() {
    const sel = document.getElementById('meal-select'); if (!sel) return;
    const current = sel.value || currentRefeicaoId;
    sel.innerHTML = '';
    refeicoes.forEach(ref => { const o = document.createElement('option'); o.value = ref.refeicao_id; o.textContent = `${ref.nome} — ${personName(ref.pessoa_id)}`; sel.appendChild(o); });
    if (current && refeicoes.some(r => r.refeicao_id === current)) sel.value = current;
    if (currentRefeicaoId && refeicoes.some(r => r.refeicao_id === currentRefeicaoId)) sel.value = currentRefeicaoId;
}

// ================= progresso (REFEIÇÕES por pessoa) =================
function renderProgresso() {
    const prog = MC.progressoPorPessoa(pessoas, refeicoes);
    const pp = document.getElementById('progresso-pessoas');
    if (pp) pp.innerHTML = prog.porPessoa.map(p => `<div class="pessoa-progress ${p.excedendo ? 'excedendo' : ''}"><span>${escapeHtml(p.nome)}</span><span class="muted">${p.alocado} / ${p.meta}${p.excedendo ? ' excedendo' : ''}</span><div class="progress-bar-bg sm"><div class="progress-bar-fill" style="width:${Math.min(100, p.meta > 0 ? (p.alocado / p.meta) * 100 : 0)}%"></div></div></div>`).join('');
    const atuais = document.getElementById('porcoes-atuais'); const meta = document.getElementById('porcoes-meta');
    if (atuais) atuais.textContent = String(prog.totalAlocado); if (meta) meta.textContent = String(prog.totalMeta);
    const bar = document.getElementById('progress-bar');
    if (bar) { const pct = Math.min(100, prog.totalMeta > 0 ? (prog.totalAlocado / prog.totalMeta) * 100 : 0); bar.style.width = pct + '%'; const pb = bar.parentElement; if (pb) { pb.setAttribute('aria-valuenow', String(prog.totalAlocado)); pb.setAttribute('aria-valuemax', String(prog.totalMeta)); pb.setAttribute('aria-valuemin', '0'); } }
    const hint = document.getElementById('progress-hint'); if (hint) hint.textContent = prog.avisos.length ? prog.avisos.join(' · ') : 'Refeições alocadas por pessoa.';
    const btn = document.getElementById('btn-generate'); if (btn) btn.disabled = !refeicoes.some(r => (r.receitas || []).length > 0); // não bloqueia por over-alocação
}

// ================= gerar cardápio v3 =================
async function generateCardapio() {
    const btn = document.getElementById('btn-generate'); btn.disabled = true; btn.textContent = 'Salvando…';
    try {
        const cardapio = MC.buildCardapioV3({ pessoas, refeicoes }, recipeById, new Date().toISOString());
        const json = JSON.stringify(cardapio, null, 2);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `cardapio_${timestamp}.json`;

        // (1) persiste p/ impressão imediata em produção (não depende de GitHub API / commit / URL fetchável)
        try { localStorage.setItem('food-menu:last-print', json); localStorage.setItem('food-menu:last-cardapio', json); localStorage.setItem('food-menu:last-print-name', filename); } catch (e) { /* storage cheio/indisponível */ }

        // (2) NÃO baixa arquivo; apenas salva para a parte de impressão.
        const printBtn = document.getElementById('btn-print-now'); if (printBtn) { printBtn.hidden = false; printBtn.disabled = false; }
        showToast('Sucesso!', `Cardápio salvo. Use "Imprimir cardápio".`);
    } catch (error) { console.warn('Error generating cardapio:', error); showToast('Erro', 'Ocorreu um erro ao gerar o cardápio.', true); }
    finally { btn.disabled = !refeicoes.some(r => (r.receitas || []).length > 0); btn.textContent = 'Salvar cardápio'; }
}

// ---- compat: scaleIngredients delega ao núcleo puro ----
function scaleIngredients(ingredientes, scale_factor) { return MC.scaleIngredients(ingredientes, scale_factor); }

// ================= toast =================
function showToast(title, message, isError = false) {
    const toast = document.getElementById('toast'); const titleEl = document.getElementById('toast-title'); const descEl = document.getElementById('toast-desc'); const iconEl = toast.querySelector('.toast-icon');
    titleEl.textContent = title; descEl.textContent = message; toast.style.borderColor = isError ? 'var(--danger-color)' : 'var(--success-color)'; iconEl.textContent = '';
    toast.classList.remove('hidden'); toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite'); setTimeout(() => toast.classList.add('hidden'), 5000);
}

// ================= helpers =================
function fmt(n) { n = Number(n); if (!isFinite(n)) return '0'; return (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)).replace('.', ','); }
function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function escapeAttr(s) { return escapeHtml(s); }

// expose para handlers inline
window.editRecipeGrams = editRecipeGrams;
window.removeRecipeFromMeal = removeRecipeFromMeal;
window.removeRefeicao = removeRefeicao;
window.selectRefeicao = selectRefeicao;
window.setMealRepeticoes = setMealRepeticoes;
window.setMealPessoa = setMealPessoa;
window.renameMeal = renameMeal;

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

    function render() {
        listEl.innerHTML = '';
        if (items.length === 0) { listEl.innerHTML = '<li class="loading-text">Nenhum cardápio acessível. Salve um cardápio, ou abra um JSON salvo na tela de impressão.</li>'; }
        items.forEach(it => {
            const li = document.createElement('li'); li.innerHTML = `<span class="filename">${escapeHtml(it.name)}</span>`;
            li.tabIndex = 0;
            const open = () => {
                if (it.kind === 'local') window.open(`print.html?src=localstorage&key=${encodeURIComponent(it.key)}`, '_blank');
                else window.open(`print.html?file=${encodeURIComponent(it.url)}`, '_blank');
                closeViewerModal();
            };
            li.addEventListener('click', open);
            li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
            listEl.appendChild(li);
        });
        // sempre oferecer abrir arquivo local salvo
        const liOpen = document.createElement('li'); liOpen.innerHTML = '<span class="filename">Abrir arquivo JSON salvo…</span>'; liOpen.tabIndex = 0;
        const openPicker = () => { closeViewerModal(); window.open(`print.html`, '_blank'); };
        liOpen.addEventListener('click', openPicker);
        liOpen.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } });
        listEl.appendChild(liOpen);
    }

    // (b) cardápios commitados no repo (melhor esforço; NÃO quebra se GitHub API falhar / rate-limit 403 / offline)
    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/cardapios`);
        if (response.ok) {
            const files = await response.json();
            (Array.isArray(files) ? files : []).filter(f => f.name.startsWith('cardapio_') && f.name.endsWith('.json')).forEach(file => items.push({ name: file.name, kind: 'gh', url: `${GITHUB_RAW_BASE}/cardapios/${file.name}` }));
        } // se !ok (ex.: 403 rate limit), silenciosamente usa local
    } catch (error) { console.warn('GitHub API indisponível (usando local).', error); }

    render();
}
