/**
 * script.js (v5) — Planejador de Cardápios (vanilla). Núcleo puro em menu-core.js.
 *
 * “Ledger compacto”: 3 painéis no desktop (cardápio · catálogo · inspetor),
 * 2 abas no mobile (Receitas · Cardápio) e barra inferior de ação.
 *
 * REGRAS PRESERVADAS:
 *  - Pessoa { nome, refeicoes_por_pessoa }.
 *  - Refeição = VÁRIAS receitas, de UMA pessoa; nome editável; k opcional.
 *  - Receita entra com 1 porção (defaultGramsPerMeal); gramas editadas no inspetor/acordeão.
 *  - Escala = (g × k) / W; `a gosto` não escala; 2 casas; schema v3.
 *  - Quem come é definido uma vez, na refeição.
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
let view = 'receitas';       // aba mobile: receitas | cardapio
let openMealId = null;       // acordeão mobile
let density = 'compacto';    // compacto | confortavel
let mealTemplates = [];      // fichas salvas: [{template_id,nome,receitas,criado_em,atualizado_em}]
let savedMealTargetPessoaId = null;
let saveMealSourceId = null;
let activeDialog = null;
let dialogReturnFocus = null;
let toastTimer = null;
let lastShareUrl = '';
const PESSOAS_KEY = 'food-menu:pessoas';
const DENSITY_KEY = 'food-menu:density';
const MEAL_TEMPLATES_KEY = 'food-menu:refeicoes-salvas';
const SHARE_KEY = 'food-menu:last-share';
const RECIPE_TYPES = [
    { value: '', label: 'Todos', short: 'Todos' },
    { value: 'proteina', label: 'Proteína', short: 'Proteína' },
    { value: 'acompanhamento', label: 'Acompanhamento', short: 'Acomp.' },
    { value: 'complemento', label: 'Complemento', short: 'Compl.' }
];

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const isMobile = () => window.matchMedia('(max-width:1023px)').matches;
const TIPO_LABEL = { proteina: 'Proteína', acompanhamento: 'Acompanhamento', complemento: 'Complemento' };

function currentRefeicao() { return refeicoes.find(r => r.refeicao_id === currentRefeicaoId) || refeicoes[0] || null; }
function recipeById(id) { return allRecipes.find(r => r.id === id) || null; }
function personName(id) { return pessoas.find(p => p.id === id)?.nome || '—'; }
function mealK(ref) { return Math.max(1, Math.round(Number(ref?.repeticoes) || 1)); }
function mealGrams(ref) { return (ref?.receitas || []).reduce((s, mr) => s + (Number(mr.gramas_por_refeicao) || 0) * mealK(ref), 0); }
function mealPorcoes(ref) {
    return (ref?.receitas || []).reduce((s, mr) => {
        const recipe = recipeById(mr.file_id);
        if (!recipe) return s;
        const factor = MC.scaleFactor(recipe, mr.gramas_por_refeicao, mealK(ref));
        return s + (factor != null ? MC.porcoesGeradas(recipe, factor) : 0);
    }, 0);
}

// ================= nutrição estimada (dados em nutrition-data.js) =================
function nutriData() {
    return (typeof window !== 'undefined' && window.FoodMenuNutrition) ? window.FoodMenuNutrition : null;
}
function fmtKcal(n) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return Math.round(n).toLocaleString('pt-BR');
}
function fmtOne(n) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return (Math.round(n * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}
function nutritionForRecipeEntry(recipe, mr, k) {
    const data = nutriData();
    if (!data || !recipe) return null;
    const g = Number(mr?.gramas_por_refeicao) || 0;
    const factor = MC.scaleFactor(recipe, g, k);
    if (factor == null || factor <= 0) return { total: null, avisos: [], sem_estimativa: [] };
    return MC.nutritionForRecipe(recipe, factor, data);
}
function nutritionForMeal(ref) {
    if (!nutriData() || !ref) return null;
    const k = mealK(ref);
    const acc = {};
    MC.NUTRIENT_KEYS.forEach(x => { acc[x] = 0; });
    let counted = false;
    const avisos = []; const semEstimativa = [];
    const seenW = {}; const seenS = {};
    (ref.receitas || []).forEach(mr => {
        const part = nutritionForRecipeEntry(recipeById(mr.file_id), mr, k);
        if (!part) return;
        if (part.total) {
            counted = true;
            MC.NUTRIENT_KEYS.forEach(x => { acc[x] += Number(part.total[x]) || 0; });
        }
        (part.avisos || []).forEach(w => {
            const key = w.nome + '|' + w.motivo;
            if (!seenW[key]) { seenW[key] = true; avisos.push(w); }
        });
        (part.sem_estimativa || []).forEach(n => {
            if (!seenS[n]) { seenS[n] = true; semEstimativa.push(n); }
        });
    });
    if (!counted) return { total: null, avisos: avisos, sem_estimativa: semEstimativa };
    const total = {};
    MC.NUTRIENT_KEYS.forEach(x => { total[x] = Math.round(acc[x] * 100) / 100; });
    return { total: total, avisos: avisos, sem_estimativa: semEstimativa };
}
function mealSubText(ref) {
    const n = (ref.receitas || []).length;
    if (!n) return 'Sem receitas';
    const est = nutriData() ? nutritionForMeal(ref) : null;
    const kcal = est && est.total ? ` · ≈ ${fmtKcal(est.total.kcal)} kcal` : '';
    return `${fmt(mealGrams(ref))} g · ${fmt(mealPorcoes(ref))} porções${kcal}`;
}
function nutritionSummaryInner(ref) {
    const est = nutritionForMeal(ref);
    if (!est) return '';
    const parts = [];
    if (est.total) {
        parts.push(`<span class="nutri-tag">Estimativa</span>`);
        parts.push(`<span class="nutri-kcal" title="Estimativa pelos ingredientes das receitas; itens “a gosto” não entram.">≈ <strong>${fmtKcal(est.total.kcal)}</strong> kcal</span>`);
        parts.push(`<span class="nutri-macros">P ${fmtOne(est.total.proteina_g)} g · C ${fmtOne(est.total.carboidrato_g)} g · G ${fmtOne(est.total.gordura_g)} g · Fibra ${fmtOne(est.total.fibra_g)} g · Sódio ${fmtKcal(est.total.sodio_mg)} mg</span>`);
    } else if (!(est.avisos || []).length) {
        return '';
    } else {
        parts.push('<span class="nutri-tag">Sem estimativa nutricional</span>');
    }
    let html = `<div class="nutri-line">${parts.join('')}</div>`;
    const warns = est.avisos || [];
    if (warns.length) {
        const nomes = warns.map(w => w.nome + (w.motivo === 'ignorado' ? ' (sem estimativa)' : ' (sem entrada)'));
        html += `<p class="nutri-note">Fora da estimativa: ${escapeHtml(nomes.join(', '))}.</p>`;
    }
    return html;
}
function nutritionSummaryMarkup(ref) {
    if (!nutriData() || !ref || !(ref.receitas || []).length) return '';
    const inner = nutritionSummaryInner(ref);
    return `<div class="nutri-summary" data-nutri-summary="${escapeAttr(ref.refeicao_id)}"${inner ? '' : ' hidden'}>${inner}</div>`;
}
/** Atualiza resumo e kcal por receita sem re-renderizar a tela (preserva o foco no input). */
function refreshNutritionUI(ref) {
    if (!ref) return;
    const id = String(ref.refeicao_id);
    const html = nutritionSummaryMarkup(ref);
    $$('[data-nutri-summary]').forEach(el => {
        if (el.getAttribute('data-nutri-summary') !== id) return;
        if (html) el.outerHTML = html; else el.remove();
    });
    const k = mealK(ref);
    const texts = (ref.receitas || []).map(mr => {
        const est = nutritionForRecipeEntry(recipeById(mr.file_id), mr, k);
        return est && est.total ? ` · ≈ ${fmtKcal(est.total.kcal)} kcal` : '';
    });
    $$('[data-a-kcal]').forEach(el => {
        if (el.getAttribute('data-for') !== id) return;
        const i = parseInt(el.getAttribute('data-a-kcal'), 10);
        el.textContent = texts[i] || '';
    });
}

// ================= persistência =================
function loadPessoas() {
    try {
        const raw = localStorage.getItem(PESSOAS_KEY);
        if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed) && parsed.length) { pessoas = parsed.map(p => MC.normalizePerson(p)); return; } }
    } catch (e) { /* ignore */ }
    pessoas = [MC.createPerson('Pessoa 1', 1)];
}
function savePessoas() { try { localStorage.setItem(PESSOAS_KEY, JSON.stringify(pessoas)); } catch (e) { /* ignore */ } }
function loadDensity() {
    try {
        const saved = localStorage.getItem(DENSITY_KEY);
        if (saved === 'confortavel' || saved === 'compacto') density = saved;
    } catch (e) { /* ignore */ }
    applyDensity(false);
}
function applyDensity(persist) {
    document.body.classList.toggle('comfortable', density === 'confortavel');
    const btn = $('#density'); const label = $('#density-label');
    if (btn) btn.setAttribute('aria-pressed', String(density === 'confortavel'));
    if (label) label.textContent = density === 'confortavel' ? 'Confortável' : 'Compacto';
    if (persist) { try { localStorage.setItem(DENSITY_KEY, density); } catch (e) { /* ignore */ } }
}

// ================= refeições salvas =================
function loadMealTemplates() {
    mealTemplates = [];
    try {
        const raw = localStorage.getItem(MEAL_TEMPLATES_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.versao !== 1 || !Array.isArray(parsed.refeicoes)) return;
        mealTemplates = parsed.refeicoes
            .map(t => MC.normalizeMealTemplate(t))
            .filter(Boolean);
    } catch (e) {
        mealTemplates = [];
    }
}

function saveMealTemplates() {
    try {
        localStorage.setItem(MEAL_TEMPLATES_KEY, JSON.stringify({ versao: 1, refeicoes: mealTemplates }));
        return true;
    } catch (e) {
        return false;
    }
}

// ================= init =================
document.addEventListener('DOMContentLoaded', () => {
    loadPessoas();
    loadDensity();
    loadMealTemplates();
    fetchRecipes();
    addRefeicao('Refeição 1', pessoas[0].id, false);

    $('#btn-add-person').addEventListener('click', () => {
        pessoas = MC.addPerson(pessoas, MC.createPerson('Pessoa ' + (pessoas.length + 1), 1));
        savePessoas(); renderPessoas(); renderAll();
    });
    $('#btn-new-meal').addEventListener('click', () => addRefeicao());
    $('#btn-saved-meals')?.addEventListener('click', openSavedMeals);
    $('#btn-close-saved-meals')?.addEventListener('click', () => closeDialog($('#saved-meals-modal')));
    $('#btn-close-saved-meals-footer')?.addEventListener('click', () => closeDialog($('#saved-meals-modal')));
    $('#btn-close-save-meal')?.addEventListener('click', () => closeDialog($('#save-meal-dialog')));
    $('#btn-cancel-save-meal')?.addEventListener('click', () => closeDialog($('#save-meal-dialog')));
    $('#btn-confirm-save-meal')?.addEventListener('click', confirmSaveMeal);
    $('#save-meal-name')?.addEventListener('input', updateSaveMealDialog);
    $('#saved-meal-person')?.addEventListener('change', (e) => { savedMealTargetPessoaId = e.target.value; });
    $('#saved-meal-search')?.addEventListener('input', renderSavedMeals);
    ['#saved-meals-modal', '#save-meal-dialog'].forEach(sel => {
        const modal = $(sel);
        if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) closeDialog(modal); });
    });
    const editPessoas = $('.contextbar .link');
    if (editPessoas) editPessoas.addEventListener('click', (e) => {
        const details = $('#pessoas-details');
        if (window.matchMedia('(max-width:1023px)').matches) {
            e.preventDefault();
            view = 'cardapio'; openMealId = null; renderAll();
            if (details) details.open = true;
            $('#pessoas')?.scrollIntoView({ block: 'start' });
        } else if (details) {
            details.open = true;
        }
    });
    $('#btn-generate').addEventListener('click', generateCardapio);
    $('#btn-generate-mobile').addEventListener('click', generateCardapio);
    const printBtn = $('#btn-print-now');
    const printMobile = $('#btn-print-mobile');
    if (printBtn) printBtn.addEventListener('click', printLastCardapio);
    if (printMobile) printMobile.addEventListener('click', printLastCardapio);
    ['#btn-share-link', '#btn-share-mobile'].forEach(sel => {
        const b = $(sel);
        if (b) b.addEventListener('click', copyShareLink);
    });
    refreshShareButtons();

    const search = $('#recipe-search');
    if (search) search.addEventListener('input', renderRecipes);

    $('#density').addEventListener('click', () => {
        density = density === 'compacto' ? 'confortavel' : 'compacto';
        applyDensity(true);
        live(`Densidade ${density}.`);
    });

    renderPessoas();
    renderAll();
});

// ================= receitas =================
async function fetchRecipes() {
    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/recipes`);
        if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
        const files = await response.json();
        const jsonFiles = files.filter(f => f.name.endsWith('.json') && f.type === 'file');
        const loaded = [];
        const queue = jsonFiles.slice();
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
        renderFilters(); renderRecipes();
        if ($('#saved-meals-modal') && !$('#saved-meals-modal').classList.contains('hidden')) renderSavedMeals();
    } catch (error) {
        console.warn('Failed to fetch recipes:', error);
        showToast('Erro', 'Não foi possível carregar as receitas do GitHub.', true);
    }
}

// ================= busca de receitas (catálogo) =================
function renderFilters() {
    const box = $('#recipe-type-filters'); if (!box) return;
    box.innerHTML = '';
    RECIPE_TYPES.forEach(t => {
        const count = t.value ? allRecipes.filter(r => r.tipo === t.value).length : allRecipes.length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.dataset.type = t.value;
        btn.setAttribute('aria-pressed', String(recipeTypeFilter === t.value));
        btn.setAttribute('aria-label', t.label);
        btn.innerHTML = `<span class="full">${escapeHtml(t.label)}</span><span class="short" aria-hidden="true">${escapeHtml(t.short)}</span>`;
        btn.addEventListener('click', () => { recipeTypeFilter = t.value; renderFilters(); renderRecipes(); $('#recipe-search')?.focus(); });
        box.appendChild(btn);
    });
}

function renderRecipes() {
    const box = $('#recipe-table-body'); if (!box) return;
    const query = $('#recipe-search')?.value || '';
    const filtered = MC.filterRecipes(allRecipes, query, recipeTypeFilter);
    const ref = currentRefeicao();
    const added = new Set((ref?.receitas || []).map(mr => mr.file_id));

    box.innerHTML = filtered.map(recipe => {
        const gpp = MC.gramasPorPorcao(recipe);
        const isAdded = added.has(recipe.id);
        const tipo = recipe.tipo || '';
        const alvo = ref ? `${ref.nome} de ${personName(ref.pessoa_id)}` : 'uma refeição';
        const label = isAdded ? `Já está em ${alvo}` : `Adicionar ${recipe.titulo} a ${alvo}`;
        return `<li class="recipe-row${isAdded ? ' added' : ''}">
            <span class="r-title" title="${escapeAttr(recipe.titulo)}">${escapeHtml(recipe.titulo)}</span>
            <span class="r-type"><i class="dot ${escapeAttr(tipo)}" aria-hidden="true"></i><span>${escapeHtml(TIPO_LABEL[tipo] || tipo)}</span></span>
            <span class="r-portion">${gpp != null ? `${fmt(gpp)} g` : '—'}</span>
            <span class="r-add"><button type="button" class="add-btn" data-add="${escapeAttr(recipe.id)}" aria-pressed="${isAdded}" aria-label="${escapeAttr(label)}" title="${isAdded ? 'Já adicionada' : 'Adicionar à refeição'}">
                <svg aria-hidden="true"><use href="${isAdded ? '#i-check' : '#i-plus'}"/></svg>
            </button></span>
        </li>`;
    }).join('');

    const empty = $('#recipe-table-empty');
    if (empty) empty.hidden = filtered.length > 0;

    const info = $('#recipe-info');
    if (info) {
        info.innerHTML = allRecipes.length
            ? `<strong>${filtered.length}</strong> de ${allRecipes.length} receitas`
            : '<span class="muted">Carregando receitas…</span>';
    }
    syncRecipeSelect(filtered);
}

function syncRecipeSelect(visible) {
    const sel = $('#recipe-select'); if (!sel) return;
    sel.innerHTML = '<option value="">Selecione…</option>';
    visible.forEach(recipe => { const o = document.createElement('option'); o.value = recipe.id; o.textContent = recipe.titulo; sel.appendChild(o); });
}

// ================= pessoas =================
function renderPessoas() {
    const list = $('#pessoas-list'); if (!list) return;
    list.innerHTML = pessoas.map((p, idx) => `
        <div class="person-row">
            <label class="sr-only" for="pessoa-nome-${p.id}">Nome da pessoa ${idx + 1}</label>
            <input type="text" id="pessoa-nome-${p.id}" class="pessoa-nome-input" name="pessoa-nome" value="${escapeAttr(p.nome)}" data-id="${p.id}" aria-label="Nome da pessoa" autocomplete="off">
            <label class="sr-only" for="pessoa-x-${p.id}">Refeições para ${escapeAttr(p.nome)}</label>
            <input type="number" id="pessoa-x-${p.id}" class="pessoa-porcoes-input" name="refeicoes-por-pessoa" min="1" step="1" value="${p.refeicoes_por_pessoa}" data-id="${p.id}" aria-label="Refeições para ${escapeAttr(p.nome)}" title="Refeições por pessoa" autocomplete="off">
            <button type="button" class="icon-btn danger person-remove" data-id="${p.id}" aria-label="Remover ${escapeAttr(p.nome)}" title="Remover pessoa">
                <svg aria-hidden="true"><use href="#i-trash"/></svg>
            </button>
        </div>`).join('');

    $$('.pessoa-nome-input', list).forEach(inp => inp.addEventListener('input', e => {
        pessoas = MC.renamePerson(pessoas, e.target.dataset.id, e.target.value);
        savePessoas(); renderRail(); renderInspector(); renderContext();
    }));
    $$('.person-remove', list).forEach(btn => btn.addEventListener('click', e => {
        if (pessoas.length <= 1) { showToast('Atenção', 'Mantenha ao menos uma pessoa.'); return; }
        const id = e.currentTarget.dataset.id;
        pessoas = MC.removePerson(pessoas, id);
        refeicoes.forEach(ref => { if (ref.pessoa_id === id) ref.pessoa_id = pessoas[0].id; });
        savePessoas(); renderAll(); live('Pessoa removida.');
    }));
}

// ================= refeições / receitas =================
function addRefeicao(nome, pessoaId, render = true) {
    const pid = pessoaId || currentRefeicao()?.pessoa_id || pessoas[0]?.id || null;
    const count = refeicoes.filter(r => r.pessoa_id === pid).length;
    const ref = MC.createMeal({ nome: nome || ('Refeição ' + (count + 1)), pessoa_id: pid, repeticoes: 1, receitas: [] });
    refeicoes.push(ref); currentRefeicaoId = ref.refeicao_id;
    if (pid) {
        const p = pessoas.find(x => x.id === pid);
        if (p && p.refeicoes_por_pessoa < count + 1) { pessoas = MC.setPersonMeals(pessoas, pid, count + 1); savePessoas(); }
    }
    if (render) {
        if (isMobile()) { view = 'cardapio'; openMealId = ref.refeicao_id; }
        renderAll();
    }
    return ref;
}

function addRecipeToMealById(fileId) {
    const recipe = recipeById(fileId);
    if (!fileId || !recipe) { showToast('Atenção', 'Selecione uma receita.', true); return; }
    const ref = currentRefeicao();
    if (!ref) { showToast('Atenção', 'Crie uma refeição primeiro.', true); return; }
    if ((ref.receitas || []).some(mr => mr.file_id === fileId)) {
        live(`${recipe.titulo} já está em ${ref.nome}. Ajuste as gramas no cardápio.`);
        return;
    }
    const d = MC.defaultGramsPerMeal(recipe);
    const g = d != null ? d : 0;
    const mr = MC.createMealRecipe({ file_id: fileId, gramas_por_refeicao: g });
    const errors = MC.validateMealRecipe(mr, recipe);
    if (errors.length) { showToast('Atenção', errors.join('; '), true); return; }
    ref.receitas.push(mr);
    renderAll();
    live(`${recipe.titulo} adicionada a ${ref.nome} de ${personName(ref.pessoa_id)}.`);
    showToast('Receita adicionada', `${recipe.titulo} → ${ref.nome} · 1 porção (${fmt(g)} g).`);
}

function removeRecipeFromMeal(refeicaoId, idx) {
    const i = refeicoes.findIndex(r => r.refeicao_id === refeicaoId); if (i < 0) return;
    const removed = refeicoes[i].receitas[idx];
    refeicoes[i] = MC.removeRecipeAt(refeicoes[i], idx);
    renderAll();
    live(`${removed ? recipeById(removed.file_id)?.titulo || 'Receita' : 'Receita'} removida.`);
}

function removeRefeicao(refeicaoId) {
    if (refeicoes.length <= 1) { showToast('Atenção', 'Mantenha ao menos uma refeição.'); return; }
    refeicoes = refeicoes.filter(r => r.refeicao_id !== refeicaoId);
    if (currentRefeicaoId === refeicaoId) currentRefeicaoId = refeicoes[0]?.refeicao_id || null;
    if (openMealId === refeicaoId) openMealId = currentRefeicaoId;
    renderAll(); live('Refeição removida.');
}

function duplicateRefeicao() {
    const base = currentRefeicao(); if (!base) return;
    const copy = MC.createMeal({
        nome: base.nome,
        pessoa_id: base.pessoa_id,
        repeticoes: base.repeticoes,
        receitas: (base.receitas || []).map(mr => ({ file_id: mr.file_id, gramas_por_refeicao: mr.gramas_por_refeicao }))
    });
    refeicoes.push(copy);
    currentRefeicaoId = copy.refeicao_id;
    if (isMobile()) { openMealId = copy.refeicao_id; view = 'cardapio'; }
    renderAll(); live('Refeição duplicada.');
}

// ================= refeições salvas: ações =================
function openSavedMeals() {
    const ref = currentRefeicao();
    savedMealTargetPessoaId = ref?.pessoa_id || pessoas[0]?.id || null;
    renderSavedMealPersonSelect();
    const search = $('#saved-meal-search'); if (search) search.value = '';
    renderSavedMeals();
    openDialog($('#saved-meals-modal'), $('#saved-meal-person'));
}

function renderSavedMealPersonSelect() {
    const sel = $('#saved-meal-person'); if (!sel) return;
    if (!pessoas.some(p => p.id === savedMealTargetPessoaId)) savedMealTargetPessoaId = pessoas[0]?.id || null;
    sel.innerHTML = pessoas.map(p => `<option value="${escapeAttr(p.id)}"${p.id === savedMealTargetPessoaId ? ' selected' : ''}>${escapeHtml(p.nome)}</option>`).join('');
    sel.disabled = !pessoas.length;
}

function renderSavedMeals() {
    const box = $('#saved-meal-list'); const empty = $('#saved-meals-empty');
    if (!box || !empty) return;
    const wrap = $('#saved-meals-search-wrap');
    if (wrap) wrap.hidden = mealTemplates.length < 8;
    const query = $('#saved-meal-search')?.value || '';
    const list = MC.filterMealTemplates(mealTemplates, query);
    if (!mealTemplates.length) {
        box.innerHTML = '';
        empty.hidden = false;
        empty.innerHTML = '<strong>Nenhuma refeição salva ainda.</strong>Monte uma refeição no cardápio e use “Salvar refeição” para reutilizá-la depois.';
        return;
    }
    if (!list.length) {
        box.innerHTML = '';
        empty.hidden = false;
        empty.innerHTML = '<strong>Nenhuma refeição salva encontrada.</strong>Ajuste a busca.';
        return;
    }
    empty.hidden = true;
    box.innerHTML = list.map(savedMealRowMarkup).join('');
}

function savedMealRowMarkup(t) {
    const resolved = MC.resolveMealTemplate(t, recipeById);
    const n = resolved.receitas.length;
    const missing = resolved.ausentes.length;
    const meta = [
        `${n} receita${n === 1 ? '' : 's'}`,
        `${fmt(resolved.gramas)} g`,
        `${fmt(resolved.porcoes)} porções`
    ];
    if (missing) meta.push(`${missing} indisponível${missing === 1 ? '' : 'is'}`);
    const disabled = n === 0 ? ' disabled title="Receitas indisponíveis"' : '';
    return `<li class="saved-meal-row">
        <div class="saved-meal-info">
            <strong class="saved-meal-name" title="${escapeAttr(t.nome)}">${escapeHtml(t.nome)}</strong>
            <span class="saved-meal-meta">${escapeHtml(meta.join(' · '))}</span>
        </div>
        <div class="saved-meal-actions">
            <button type="button" class="btn ghost saved-add" data-add-template="${escapeAttr(t.template_id)}"${disabled} aria-label="Adicionar ${escapeAttr(t.nome)} ao cardápio">Adicionar</button>
            <button type="button" class="icon-btn danger" data-remove-template="${escapeAttr(t.template_id)}" aria-label="Remover refeição salva ${escapeAttr(t.nome)}" title="Remover"><svg aria-hidden="true"><use href="#i-trash"/></svg></button>
        </div>
    </li>`;
}

function applySavedMeal(id) {
    const t = mealTemplates.find(x => x.template_id === id);
    if (!t) return;
    const resolved = MC.resolveMealTemplate(t, recipeById);
    if (!resolved.receitas.length) {
        showToast('Atenção', 'As receitas desta refeição não estão disponíveis.', true);
        return;
    }
    const pessoaId = pessoas.some(p => p.id === savedMealTargetPessoaId)
        ? savedMealTargetPessoaId
        : (currentRefeicao()?.pessoa_id || pessoas[0]?.id || null);
    const meal = MC.applyMealTemplate(t, { pessoa_id: pessoaId });
    if (!meal) return;
    const valid = new Set(resolved.receitas.map(r => r.file_id));
    meal.receitas = meal.receitas.filter(mr => valid.has(mr.file_id));
    refeicoes.push(meal);
    currentRefeicaoId = meal.refeicao_id;
    if (isMobile()) { view = 'cardapio'; openMealId = meal.refeicao_id; }
    const count = refeicoes.filter(r => r.pessoa_id === pessoaId).length;
    const p = pessoas.find(x => x.id === pessoaId);
    if (p && p.refeicoes_por_pessoa < count) { pessoas = MC.setPersonMeals(pessoas, pessoaId, count); savePessoas(); }
    closeDialog($('#saved-meals-modal'));
    renderAll();
    requestAnimationFrame(() => {
        const row = $(`[data-meal="${meal.refeicao_id}"]`);
        if (row && typeof row.focus === 'function') row.focus();
    });
    const destino = pessoaId ? personName(pessoaId) : 'cardápio';
    const extra = resolved.ausentes.length
        ? ` ${resolved.ausentes.length} receita${resolved.ausentes.length === 1 ? '' : 's'} indisponível${resolved.ausentes.length === 1 ? '' : 'is'} ignorada${resolved.ausentes.length === 1 ? '' : 's'}.`
        : '';
    showToast('Refeição adicionada', `${t.nome} → ${destino}.${extra}`);
    live(`Refeição ${t.nome} adicionada ao cardápio de ${destino}.`);
}

function removeSavedMeal(id) {
    const t = mealTemplates.find(x => x.template_id === id);
    if (!t) return;
    mealTemplates = MC.removeMealTemplate(mealTemplates, id);
    const persisted = saveMealTemplates();
    renderSavedMeals();
    showToast('Refeição removida', `"${t.nome}" saiu de Refeições salvas.`, !persisted, {
        actionLabel: 'Desfazer',
        duration: 8000,
        onAction: () => {
            mealTemplates = MC.upsertMealTemplate(mealTemplates, t);
            const ok = saveMealTemplates();
            if ($('#saved-meals-modal') && !$('#saved-meals-modal').classList.contains('hidden')) renderSavedMeals();
            showToast(ok ? 'Refeição restaurada' : 'Restaurada só nesta sessão', `"${t.nome}" voltou para Refeições salvas.`, !ok);
        }
    });
}

function openSaveMealDialog() {
    const ref = currentRefeicao();
    if (!ref || !(ref.receitas || []).length) {
        showToast('Atenção', 'Adicione receitas à refeição antes de salvar.', true);
        return;
    }
    saveMealSourceId = ref.refeicao_id;
    const resolved = MC.resolveMealTemplate({ nome: ref.nome || 'Refeição', receitas: ref.receitas }, recipeById);
    const n = resolved.receitas.length;
    const parts = [
        `${n} receita${n === 1 ? '' : 's'}`,
        `${fmt(resolved.gramas)} g`,
        `${fmt(resolved.porcoes)} porções`
    ];
    if (resolved.ausentes.length) parts.push(`${resolved.ausentes.length} indisponível${resolved.ausentes.length === 1 ? '' : 'is'}`);
    setText('#save-meal-summary', parts.join(' · '));
    const input = $('#save-meal-name');
    if (input) input.value = ref.nome || '';
    updateSaveMealDialog();
    openDialog($('#save-meal-dialog'), input);
    if (input) requestAnimationFrame(() => input.select());
}

function updateSaveMealDialog() {
    const input = $('#save-meal-name');
    const confirm = $('#btn-confirm-save-meal');
    const warning = $('#save-meal-warning');
    const error = $('#save-meal-error');
    if (!input || !confirm) return;
    const name = input.value.trim();
    const existing = name ? MC.findMealTemplate(mealTemplates, name) : null;
    if (!name) {
        confirm.disabled = true;
        input.setAttribute('aria-invalid', 'true');
        if (error) { error.hidden = false; error.textContent = 'Dê um nome à refeição.'; }
    } else {
        confirm.disabled = false;
        input.removeAttribute('aria-invalid');
        if (error) { error.hidden = true; error.textContent = ''; }
    }
    if (warning) {
        warning.hidden = !existing;
        warning.textContent = existing ? 'Já existe uma refeição salva com este nome. Salvar vai substituí-la.' : '';
    }
    confirm.textContent = existing ? 'Substituir refeição' : 'Salvar refeição';
}

function confirmSaveMeal() {
    const ref = refeicoes.find(r => r.refeicao_id === saveMealSourceId) || currentRefeicao();
    if (!ref || !(ref.receitas || []).length) { closeDialog($('#save-meal-dialog')); return; }
    const input = $('#save-meal-name');
    const name = (input?.value || '').trim();
    if (!name) { updateSaveMealDialog(); if (input) input.focus(); return; }
    const existing = MC.findMealTemplate(mealTemplates, name);
    const now = new Date().toISOString();
    const t = existing
        ? MC.normalizeMealTemplate({
            template_id: existing.template_id,
            nome: name,
            receitas: ref.receitas,
            criado_em: existing.criado_em,
            atualizado_em: now
        }, now)
        : MC.createMealTemplate({ nome: name, receitas: ref.receitas }, now);
    if (!t) {
        showToast('Atenção', 'A refeição não tem receitas válidas para salvar.', true);
        return;
    }
    mealTemplates = MC.upsertMealTemplate(mealTemplates, t);
    const persisted = saveMealTemplates();
    closeDialog($('#save-meal-dialog'));
    if (persisted) {
        showToast(existing ? 'Refeição atualizada' : 'Refeição salva', `"${t.nome}" está em Refeições salvas.`);
        live(`Refeição ${t.nome} ${existing ? 'atualizada' : 'salva'} em Refeições salvas.`);
    } else {
        showToast('Salvo só nesta sessão', 'Não foi possível gravar no navegador. A ficha continua disponível enquanto esta página estiver aberta.', true);
        live(`Refeição ${t.nome} salva apenas nesta sessão.`);
    }
    if ($('#saved-meals-modal') && !$('#saved-meals-modal').classList.contains('hidden')) renderSavedMeals();
}

function getDialogFocusable(dialog) {
    if (!dialog) return [];
    return Array.from(dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        .filter(el => !el.hidden && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
}

function trapDialogFocus(ev) {
    if (!activeDialog) return;
    const f = getDialogFocusable(activeDialog);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    const inside = activeDialog.contains(document.activeElement);
    if (ev.shiftKey && (!inside || document.activeElement === first)) {
        ev.preventDefault(); last.focus();
    } else if (!ev.shiftKey && (!inside || document.activeElement === last)) {
        ev.preventDefault(); first.focus();
    }
}

function openDialog(dialog, focusEl) {
    if (!dialog) return;
    if (activeDialog && activeDialog !== dialog) closeDialog(activeDialog, { restore: false });
    dialogReturnFocus = document.activeElement;
    activeDialog = dialog;
    dialog.classList.remove('hidden');
    dialog.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
        const target = focusEl || dialog.querySelector('[data-autofocus]') || getDialogFocusable(dialog)[0];
        if (target && typeof target.focus === 'function') target.focus();
    });
}

function closeDialog(dialog, opts) {
    opts = opts || {};
    if (!dialog) return;
    dialog.classList.add('hidden');
    dialog.setAttribute('aria-hidden', 'true');
    if (activeDialog === dialog) activeDialog = null;
    const back = dialogReturnFocus;
    dialogReturnFocus = null;
    if (opts.restore !== false && back && document.contains(back)) back.focus();
}

function selectRefeicao(id) { currentRefeicaoId = id; renderAll(); }
function setMealRepeticoes(refeicaoId, k) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.repeticoes = k >= 1 ? Math.round(k) : 1; renderAll(); }
function setMealPessoa(refeicaoId, pessoaId) { const ref = refeicoes.find(r => r.refeicao_id === refeicaoId); if (!ref) return; ref.pessoa_id = pessoaId; renderAll(); }
function renameMeal(refeicaoId, nome) { refeicoes = MC.renameMeal(refeicoes, refeicaoId, nome); renderRail(); renderInspector(); renderContext(); }
function editRecipeGrams(refeicaoId, idx, valor, sourceEl) {
    const i = refeicoes.findIndex(r => r.refeicao_id === refeicaoId); if (i < 0) return;
    refeicoes[i] = MC.setMealRecipeGrams(refeicoes[i], idx, valor);
    const ref = refeicoes[i];
    const mr = ref.receitas[idx];
    const recipe = mr ? recipeById(mr.file_id) : null;
    const g = Number(mr?.gramas_por_refeicao) || 0;
    const k = mealK(ref);
    const factor = recipe ? MC.scaleFactor(recipe, g, k) : null;
    const pg = factor != null ? MC.porcoesGeradas(recipe, factor) : null;

    // atualiza só os textos dependentes, preservando o foco no input
    const row = sourceEl ? sourceEl.closest('.assignment') : null;
    if (row) { const serv = $('.a-serv', row); if (serv) serv.textContent = pg != null ? `${fmt(pg, 1)} porç.` : '—'; }
    const railSub = $(`[data-meal="${refeicaoId}"] .m-sub`);
    if (railSub) railSub.textContent = mealSubText(ref);
    updateTotals(ref, refeicaoId);
}

function updateTotals(ref, refeicaoId) {
    const box = $(`.totals[data-totals="${refeicaoId}"]`) || $('.totals');
    if (box) box.innerHTML = `<strong>${fmt(mealGrams(ref))} g</strong><span>total</span><span class="sep"></span><strong>${fmt(mealPorcoes(ref))}</strong><span>porções</span>`;
    const foot = $(`.meal-inline-foot[data-foot="${refeicaoId}"]`);
    if (foot) foot.innerHTML = `<span><strong>${fmt(mealGrams(ref))} g</strong> no total</span><span>${fmt(mealPorcoes(ref))} porções</span>`;
    refreshNutritionUI(ref);
    renderContext();
}

// ================= render: trilho =================
function progressMap() {
    const prog = MC.progressoPorPessoa(pessoas, refeicoes);
    const map = {};
    (prog.porPessoa || []).forEach(p => { map[p.pessoa_id] = p; });
    return { prog, map };
}

function renderRail() {
    const box = $('#meal-groups'); if (!box) return;
    const { map } = progressMap();
    const groups = pessoas.map(p => ({ pessoa: p, refs: refeicoes.filter(r => r.pessoa_id === p.id) }));
    const orfas = refeicoes.filter(r => !pessoas.some(p => p.id === r.pessoa_id));
    if (orfas.length) groups.push({ pessoa: { id: null, nome: 'Sem pessoa' }, refs: orfas });

    box.innerHTML = groups.map(g => {
        const info = g.pessoa.id ? map[g.pessoa.id] : null;
        const total = info ? info.meta : g.refs.length;
        const done = info ? info.alocado : g.refs.filter(r => (r.receitas || []).length).length;
        const over = info ? info.excedendo : false;
        const rows = g.refs.map(ref => mealRowMarkup(ref)).join('');
        return `<div class="rail-group">
            <div class="rail-group-head">
                <span class="name">${escapeHtml(g.pessoa.nome)}</span>
                <span class="progress">${done}/${total} refeições</span>
                <span class="dot${over ? ' over' : ''}" aria-hidden="true" title="${over ? 'Excedendo' : 'No limite'}"></span>
            </div>
            ${rows || '<p class="insp-empty"><strong>Nenhuma refeição.</strong>Use “Nova refeição”.</p>'}
        </div>`;
    }).join('');

    const note = $('#ctx-note');
    const ref = currentRefeicao();
    if (note) note.textContent = ref ? `${ref.nome} de ${personName(ref.pessoa_id)} selecionada` : '';
    const target = $('#target-label');
    if (target) target.textContent = ref ? `${ref.nome} · ${personName(ref.pessoa_id)}` : '—';
}

function mealRowMarkup(ref) {
    const k = mealK(ref);
    const n = (ref.receitas || []).length;
    const cur = ref.refeicao_id === currentRefeicaoId;
    const open = isMobile() && view === 'cardapio' && openMealId === ref.refeicao_id;
    const body = n
        ? `<span class="m-sub">${escapeHtml(mealSubText(ref))}</span>`
        : '<span class="m-sub">Sem receitas</span>';
    const inline = open ? `<div class="meal-inline">
        <div class="meal-inline-meta">
            <label class="sr-only" for="inline-name-${ref.refeicao_id}">Nome da refeição</label>
            <input type="text" id="inline-name-${ref.refeicao_id}" class="meal-inline-name" data-for="${ref.refeicao_id}" value="${escapeAttr(ref.nome)}" aria-label="Nome da refeição" autocomplete="off">
            <label class="inline-field">Pessoa
                <select class="meal-inline-person" data-for="${ref.refeicao_id}" aria-label="Pessoa da refeição">
                    ${pessoas.map(p => `<option value="${p.id}"${p.id === ref.pessoa_id ? ' selected' : ''}>${escapeHtml(p.nome)}</option>`).join('')}
                </select>
            </label>
            <label class="inline-field inline-k">k
                <input type="number" class="meal-inline-k" data-for="${ref.refeicao_id}" min="1" step="1" value="${k}" aria-label="Repetições idênticas" autocomplete="off">
            </label>
        </div>
        ${assignmentMarkup(ref, true)}
        <div class="meal-inline-foot" data-foot="${ref.refeicao_id}">
            <span><strong>${fmt(mealGrams(ref))} g</strong> no total</span>
            <span>${fmt(mealPorcoes(ref))} porções</span>
        </div>
        ${nutritionSummaryMarkup(ref)}
        <div class="meal-inline-actions">
            <button type="button" class="btn ghost" data-save-meal ${n ? '' : 'disabled title="Adicione receitas para salvar"'}>
                <svg aria-hidden="true"><use href="#i-bookmark"/></svg>Salvar refeição
            </button>
        </div>
    </div>` : '';
    return `<button type="button" class="meal-row${n ? '' : ' is-empty'}" data-meal="${ref.refeicao_id}" aria-current="${cur}" aria-expanded="${open}">
        <span class="m-name">${escapeHtml(ref.nome)}${k > 1 ? ` ×${k}` : ''}</span>
        <span class="m-count" aria-label="${n} receita(s)">${n}</span>
        ${body}
    </button>${inline}`;
}

// ================= render: inspetor =================
function renderInspector() {
    const box = $('#inspector'); if (!box) return;
    const ref = currentRefeicao();
    if (!ref) {
        box.innerHTML = '<div class="insp-empty"><strong>Nenhuma refeição.</strong>Crie uma refeição para editar receitas e gramas.</div>';
        return;
    }
    const k = mealK(ref);
    const opts = pessoas.map(p => `<option value="${p.id}"${p.id === ref.pessoa_id ? ' selected' : ''}>${escapeHtml(p.nome)}</option>`).join('');
    box.innerHTML = `
        <div class="insp-head">
            <div class="insp-title">
                <input type="text" id="meal-name" value="${escapeAttr(ref.nome)}" aria-label="Nome da refeição" autocomplete="off">
                <button type="button" class="icon-btn" data-open-meal="${ref.refeicao_id}" aria-label="Localizar refeição no cardápio" title="Localizar no cardápio"><svg aria-hidden="true"><use href="#i-chev"/></svg></button>
            </div>
            <div class="insp-meta">
                <label>Pessoa <select id="meal-person" aria-label="Pessoa da refeição">${opts}</select></label>
                <label>k <input class="k" id="meal-k" type="number" min="1" step="1" value="${k}" aria-label="Repetições idênticas" autocomplete="off"></label>
                <span class="formula">(g × k) / W</span>
            </div>
        </div>
        <div class="assignments">${assignmentMarkup(ref, false)}</div>
        <div class="insp-foot">
            <div class="totals" data-totals="${ref.refeicao_id}">
                <strong>${fmt(mealGrams(ref))} g</strong><span>total</span><span class="sep"></span><strong>${fmt(mealPorcoes(ref))}</strong><span>porções</span>
            </div>
            ${nutritionSummaryMarkup(ref)}
            <div class="insp-actions">
                <button type="button" class="btn ghost save-meal" data-save-meal ${(ref.receitas || []).length ? '' : 'disabled title="Adicione receitas para salvar"'}>
                    <svg aria-hidden="true"><use href="#i-bookmark"/></svg>Salvar refeição
                </button>
                <button type="button" class="btn ghost" id="clone-meal"><svg aria-hidden="true"><use href="#i-plus"/></svg>Duplicar refeição</button>
                <button type="button" class="btn ghost danger-text" id="remove-meal"><svg aria-hidden="true"><use href="#i-trash"/></svg>Remover</button>
            </div>
            <p class="insp-note">A receita entra com 1 porção. Ajuste as gramas aqui; o total e as porções recalculam na hora.</p>
        </div>`;
}

function assignmentMarkup(ref, inline) {
    if (!(ref.receitas || []).length) {
        return '<p class="insp-empty"><strong>Refeição sem receitas.</strong>Adicione pelo catálogo.</p>';
    }
    const k = mealK(ref);
    const items = ref.receitas.map((mr, i) => {
        const recipe = recipeById(mr.file_id);
        const titulo = recipe ? recipe.titulo : mr.file_id;
        const W = recipe ? MC.recipeTotalWeight(recipe) : null;
        const g = Number(mr.gramas_por_refeicao) || 0;
        const factor = recipe ? MC.scaleFactor(recipe, g, k) : null;
        const pg = factor != null ? MC.porcoesGeradas(recipe, factor) : null;
        const gpp = recipe ? MC.gramasPorPorcao(recipe) : null;
        const meta = recipe
            ? `W ${fmt(W)} g · ${fmt(recipe.porcoes)} porções${gpp != null ? ` · ${fmt(gpp)} g/porção` : ''}`
            : 'Receita não encontrada';
        const est = nutritionForRecipeEntry(recipe, mr, k);
        const kcalText = est && est.total ? ` · ≈ ${fmtKcal(est.total.kcal)} kcal` : '';
        return `<li class="assignment">
            <div class="a-name"><strong title="${escapeAttr(titulo)}">${escapeHtml(titulo)}</strong><span class="a-meta">${escapeHtml(meta)}<span class="a-kcal" data-a-kcal="${i}" data-for="${escapeAttr(ref.refeicao_id)}">${kcalText}</span></span></div>
            <label class="a-qty"><span class="sr-only">Gramas por refeição de ${escapeAttr(titulo)}</span>
                <input type="number" inputmode="decimal" min="0" step="10" value="${g}" data-g="${i}" data-for="${ref.refeicao_id}" aria-label="Gramas de ${escapeAttr(titulo)} nesta refeição"><span>g</span></label>
            <span class="a-serv" title="(g × k) / W">${pg != null ? `${fmt(pg, 1)} porç.` : '—'}</span>
            <button type="button" class="icon-btn danger" data-remove="${i}" data-for="${ref.refeicao_id}" aria-label="Remover ${escapeAttr(titulo)}" title="Remover receita">
                <svg aria-hidden="true"><use href="#i-trash"/></svg>
            </button>
        </li>`;
    }).join('');
    return `<ul class="assign-list">${items}</ul>`;
}

// ================= contexto / progresso =================
function renderContext() {
    const { prog } = progressMap();
    const totalMeta = prog.totalMeta || 0;
    const alocado = prog.totalAlocado || 0;
    const totalMeals = refeicoes.length;

    setText('#rail-count', `${alocado} de ${totalMeta}`);
    setText('#tab-pill', String(alocado));
    setText('#pessoas-summary-meta', `${pessoas.length} · ${totalMeta} ${totalMeta === 1 ? 'refeição' : 'refeições'}`);
    const ctxPeople = $('.ctx-people');
    if (ctxPeople) ctxPeople.innerHTML = `<strong>${pessoas.length}</strong> pessoa${pessoas.length === 1 ? '' : 's'}`;
    const ctxAlloc = $('.ctx-alloc');
    if (ctxAlloc) ctxAlloc.innerHTML = `<strong>${alocado}</strong>/${totalMeta} refeiç${totalMeta === 1 ? 'ão' : 'ões'}`;

    const bar = $('#ctx-progress'); const fill = $('#ctx-fill');
    if (bar) { bar.setAttribute('aria-valuenow', String(alocado)); bar.setAttribute('aria-valuemax', String(totalMeta)); bar.setAttribute('aria-valuemin', '0'); }
    if (fill) fill.style.width = totalMeta > 0 ? `${Math.min(100, (alocado / totalMeta) * 100)}%` : '0%';

    const hint = $('#progress-hint');
    if (hint) hint.textContent = (prog.avisos && prog.avisos.length) ? prog.avisos.join(' · ') : 'Cada pessoa tem suas refeições, com quantidades próprias.';

    const hasRecipes = refeicoes.some(r => (r.receitas || []).length > 0);
    ['#btn-generate', '#btn-generate-mobile'].forEach(sel => { const b = $(sel); if (b) b.disabled = !hasRecipes; });

    // compatibilidade: espelha a refeição alvo no <select> legado
    const sel = $('#meal-select');
    if (sel) {
        sel.innerHTML = refeicoes.map(r => `<option value="${r.refeicao_id}">${escapeHtml(r.nome)} — ${escapeHtml(personName(r.pessoa_id))}</option>`).join('');
        if (currentRefeicaoId) sel.value = currentRefeicaoId;
    }
}

function renderTabs() {
    document.body.dataset.view = view;
    const r = $('#tab-receitas'); const c = $('#tab-cardapio');
    if (r) r.setAttribute('aria-selected', String(view === 'receitas'));
    if (c) c.setAttribute('aria-selected', String(view === 'cardapio'));
}

function renderAll() {
    renderRail();
    renderRecipes();
    renderInspector();
    renderContext();
    renderTabs();
}

// ================= ações globais =================
document.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!(t instanceof Element)) return;

    const saveMeal = t.closest('[data-save-meal]');
    if (saveMeal) { openSaveMealDialog(); return; }

    const addTemplate = t.closest('[data-add-template]');
    if (addTemplate) { applySavedMeal(addTemplate.getAttribute('data-add-template')); return; }

    const removeTemplate = t.closest('[data-remove-template]');
    if (removeTemplate) { removeSavedMeal(removeTemplate.getAttribute('data-remove-template')); return; }

    const add = t.closest('[data-add]');
    if (add) { addRecipeToMealById(add.getAttribute('data-add')); return; }

    const rm = t.closest('[data-remove]');
    if (rm) { removeRecipeFromMeal(rm.getAttribute('data-for'), parseInt(rm.getAttribute('data-remove'), 10)); return; }

    const meal = t.closest('[data-meal]');
    if (meal) {
        const id = meal.getAttribute('data-meal');
        if (isMobile() && view === 'cardapio') {
            openMealId = openMealId === id ? null : id;
            currentRefeicaoId = id;
        } else {
            currentRefeicaoId = id;
        }
        renderAll(); return;
    }

    const open = t.closest('[data-open-meal]');
    if (open) {
        currentRefeicaoId = open.getAttribute('data-open-meal');
        openMealId = currentRefeicaoId;
        if (window.matchMedia('(max-width:1023px)').matches) view = 'cardapio';
        renderAll();
        const row = $(`[data-meal="${currentRefeicaoId}"]`);
        if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' });
        return;
    }

    const tab = t.closest('[data-tab]');
    if (tab) { view = tab.getAttribute('data-tab'); renderAll(); return; }

    if (t.closest('#tab-receitas')) { view = 'receitas'; renderAll(); return; }
    if (t.closest('#tab-cardapio')) { view = 'cardapio'; renderAll(); return; }

    if (t.closest('#clone-meal')) { duplicateRefeicao(); return; }
    if (t.closest('#remove-meal')) { const ref = currentRefeicao(); if (ref) removeRefeicao(ref.refeicao_id); return; }
});

// ================= inputs =================
document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLElement)) return;

    if (t.id === 'recipe-search') { renderRecipes(); return; }

    if (t.id === 'meal-name') {
        const ref = currentRefeicao(); if (!ref) return;
        ref.nome = t.value;
        const rowName = $(`[data-meal="${ref.refeicao_id}"] .m-name`);
        if (rowName) rowName.textContent = ref.nome + (mealK(ref) > 1 ? ` ×${mealK(ref)}` : '');
        const note = $('#ctx-note'); if (note) note.textContent = `${ref.nome} de ${personName(ref.pessoa_id)} selecionada`;
        const target = $('#target-label'); if (target) target.textContent = `${ref.nome} · ${personName(ref.pessoa_id)}`;
        return;
    }

    if (t.classList.contains('meal-inline-name')) {
        const ref = refeicoes.find(r => r.refeicao_id === t.dataset.for); if (!ref) return;
        ref.nome = t.value;
        const rowName = $(`[data-meal="${ref.refeicao_id}"] .m-name`);
        if (rowName) rowName.textContent = ref.nome + (mealK(ref) > 1 ? ` ×${mealK(ref)}` : '');
        return;
    }

    if (t.hasAttribute('data-g')) {
        const refeicaoId = t.getAttribute('data-for');
        const idx = parseInt(t.getAttribute('data-g'), 10);
        editRecipeGrams(refeicaoId, idx, t.value, t);
        return;
    }
});

document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLElement)) return;

    if (t.id === 'meal-k') {
        const ref = currentRefeicao(); if (!ref) return;
        const k = Math.max(1, Math.round(Number(t.value) || 1));
        setMealRepeticoes(ref.refeicao_id, k);
        return;
    }
    if (t.id === 'meal-person') {
        const ref = currentRefeicao(); if (!ref) return;
        setMealPessoa(ref.refeicao_id, t.value);
        return;
    }
    if (t.id === 'meal-name') {
        const ref = currentRefeicao(); if (ref) renameMeal(ref.refeicao_id, t.value);
        return;
    }
    if (t.classList.contains('meal-inline-name')) {
        renameMeal(t.dataset.for, t.value);
        return;
    }
    if (t.classList.contains('meal-inline-k')) {
        setMealRepeticoes(t.dataset.for, Math.max(1, Math.round(Number(t.value) || 1)));
        return;
    }
    if (t.classList.contains('meal-inline-person')) {
        setMealPessoa(t.dataset.for, t.value);
        return;
    }
    if (t.classList.contains('pessoa-porcoes-input')) {
        pessoas = MC.setPersonMeals(pessoas, t.dataset.id, parseInt(t.value, 10) || 1);
        savePessoas(); renderAll();
    }
});

// ================= teclado =================
document.addEventListener('keydown', (ev) => {
    if (activeDialog) {
        if (ev.key === 'Escape') { ev.preventDefault(); closeDialog(activeDialog); return; }
        if (ev.key === 'Tab') { trapDialogFocus(ev); return; }
        return;
    }
    const tag = (ev.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (ev.key === '/' && !typing) { ev.preventDefault(); $('#recipe-search')?.focus(); }
    if (ev.key === 'Escape' && typing) { ev.target.blur(); }
    if ((ev.key === 'n' || ev.key === 'N') && !typing && !ev.metaKey && !ev.ctrlKey) {
        ev.preventDefault(); $('#btn-new-meal')?.click();
    }
});

// ================= salvar cardápio =================
function saveButtons(busy) {
    ['#btn-generate', '#btn-generate-mobile'].forEach(sel => {
        const b = $(sel); if (!b) return;
        b.disabled = busy;
        b.innerHTML = busy
            ? `${b.querySelector('svg')?.outerHTML || ''}Salvando…`
            : `${b.querySelector('svg')?.outerHTML || ''}Salvar cardápio`;
    });
}

function storedShareUrl() {
    if (lastShareUrl) return lastShareUrl;
    try { return localStorage.getItem(SHARE_KEY) || ''; } catch (e) { return ''; }
}

function storeShareUrl(url) {
    lastShareUrl = url;
    try { localStorage.setItem(SHARE_KEY, url); } catch (e) { /* storage cheio/indisponível */ }
}

function hasLocalCardapio() {
    try { return !!(localStorage.getItem('food-menu:last-print') || localStorage.getItem('food-menu:last-cardapio')); }
    catch (e) { return false; }
}

function refreshShareButtons() {
    const enabled = !!storedShareUrl() || hasLocalCardapio();
    ['#btn-share-link', '#btn-share-mobile'].forEach(sel => {
        const b = $(sel); if (!b) return;
        b.hidden = !enabled;
        b.disabled = !enabled;
    });
    // Um cardápio já salvo neste navegador também pode ser impresso sem re-salvar.
    ['#btn-print-now', '#btn-print-mobile'].forEach(sel => {
        const b = $(sel); if (!b || !enabled) return;
        b.hidden = false;
        b.disabled = false;
    });
}

async function buildShareLink(json) {
    const PS = window.PrintSource;
    if (!PS || typeof PS.buildShareUrl !== 'function') throw new Error('gerador de link indisponível');
    const info = await PS.buildShareUrl(window.location.href, json);
    return info.url;
}

async function generateCardapio() {
    saveButtons(true);
    try {
        const cardapio = MC.buildCardapioV3({ pessoas, refeicoes }, recipeById, new Date().toISOString());
        const json = JSON.stringify(cardapio, null, 2);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `cardapio_${timestamp}.json`;

        try {
            localStorage.setItem('food-menu:last-print', json);
            localStorage.setItem('food-menu:last-cardapio', json);
            localStorage.setItem('food-menu:last-print-name', filename);
        } catch (e) { /* storage cheio/indisponível */ }

        let shareReady = false;
        try {
            storeShareUrl(await buildShareLink(json));
            shareReady = true;
        } catch (e) {
            console.warn('Não foi possível gerar o link compartilhável:', e);
        }

        ['#btn-print-now', '#btn-print-mobile'].forEach(sel => {
            const b = $(sel); if (b) { b.hidden = false; b.disabled = false; }
        });
        refreshShareButtons();

        if (shareReady) {
            showToast('Cardápio salvo', 'Use “Imprimir” ou copie o link para compartilhar.', false, {
                actionLabel: 'Copiar link',
                onAction: copyShareLink
            });
        } else {
            showToast('Cardápio salvo', 'Use “Imprimir” neste navegador; o link compartilhável não pôde ser gerado.', true);
        }
    } catch (error) {
        console.warn('Error generating cardapio:', error);
        showToast('Erro', 'Ocorreu um erro ao gerar o cardápio.', true);
    } finally {
        saveButtons(false);
        renderContext();
    }
}

async function printLastCardapio() {
    const key = 'food-menu:last-print';
    const direct = storedShareUrl();
    if (direct) { window.open(direct, '_blank'); return; }

    let raw = '';
    try { raw = localStorage.getItem(key) || localStorage.getItem('food-menu:last-cardapio') || ''; } catch (e) { /* ignore */ }

    if (!raw) { window.open('print.html', '_blank'); return; }

    // Abre a aba ainda dentro do gesto do usuário; preenche com o link após compactar.
    const win = window.open('', '_blank');
    if (!win) {
        showToast('Permita pop-ups', 'O navegador bloqueou a nova aba de impressão.', true, {
            actionLabel: 'Copiar link',
            onAction: copyShareLink
        });
        return;
    }
    try {
        const url = await buildShareLink(raw);
        storeShareUrl(url);
        win.location.replace(url);
    } catch (error) {
        console.warn('Falha ao gerar o link compartilhável; usando armazenamento local.', error);
        win.location.replace(`print.html?src=localstorage&key=${encodeURIComponent(key)}`);
    }
}

async function copyShareLink() {
    let url = storedShareUrl();
    if (!url) {
        let raw = '';
        try { raw = localStorage.getItem('food-menu:last-print') || localStorage.getItem('food-menu:last-cardapio') || ''; } catch (e) { /* ignore */ }
        if (!raw) { showToast('Nenhum cardápio salvo', 'Salve um cardápio antes de copiar o link.', true); return; }
        try { url = await buildShareLink(raw); storeShareUrl(url); }
        catch (error) {
            console.warn('Falha ao gerar o link compartilhável:', error);
            showToast('Erro', 'Não foi possível gerar o link compartilhável.', true);
            return;
        }
    }

    const ok = await copyText(url);
    if (ok) {
        const kb = Math.round(url.length / 102.4) / 10;
        showToast('Link copiado', `Qualquer pessoa com este link abre o cardápio salvo (${fmt(kb)} KB).`);
    } else {
        showToast('Copie o link', 'O navegador não permitiu copiar automaticamente.', true, { duration: 12000 });
        window.prompt('Copie o link do cardápio:', url);
    }
}

async function copyText(text) {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (e) { /* tenta fallback */ }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch (e) { return false; }
}

// ================= toast / live =================
function live(msg) {
    const el = $('#live'); if (!el) return;
    el.textContent = ''; el.textContent = msg;
}
function setText(sel, value) { const el = $(sel); if (el) el.textContent = value; }

function hideToast() {
    const toast = $('#toast');
    if (toast) toast.classList.add('hidden');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
}

function showToast(title, message, isError = false, options = {}) {
    const toast = $('#toast'); const titleEl = $('#toast-title'); const descEl = $('#toast-desc');
    const iconEl = toast?.querySelector('.toast-icon');
    if (!toast || !titleEl || !descEl) return;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    titleEl.textContent = title; descEl.textContent = message;
    toast.style.borderColor = isError ? 'var(--danger)' : 'var(--ok)';
    if (iconEl) iconEl.textContent = '';
    const action = $('#toast-action');
    if (action) {
        if (options.actionLabel && typeof options.onAction === 'function') {
            action.hidden = false;
            action.textContent = options.actionLabel;
            action.onclick = () => { hideToast(); options.onAction(); };
        } else {
            action.hidden = true;
            action.textContent = '';
            action.onclick = null;
        }
    }
    toast.classList.remove('hidden'); toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
    toastTimer = setTimeout(hideToast, options.duration || (options.actionLabel ? 8000 : 5000));
}

// ================= helpers =================
function fmt(n) {
    n = Number(n);
    if (!isFinite(n)) return '0';
    return (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)).replace('.', ',');
}
function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function escapeAttr(s) { return escapeHtml(s); }

// ================= Meus Cardápios (modal) =================
document.addEventListener('DOMContentLoaded', () => {
    const btnView = $('#btn-view-cardapios'); const btnClose = $('#btn-close-modal'); const modal = $('#viewer-modal');
    if (!btnView || !btnClose || !modal) return;
    btnView.addEventListener('click', openViewerModal);
    btnClose.addEventListener('click', closeViewerModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeViewerModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeViewerModal(); });
});
function openViewerModal() { $('#viewer-modal')?.classList.remove('hidden'); loadCardapiosList(); }
function closeViewerModal() { $('#viewer-modal')?.classList.add('hidden'); }

async function loadCardapiosList() {
    const listEl = $('#cardapio-list'); if (!listEl) return;
    const items = [];
    try {
        const last = localStorage.getItem('food-menu:last-print') || localStorage.getItem('food-menu:last-cardapio');
        if (last) items.push({ name: localStorage.getItem('food-menu:last-print-name') || 'cardápio salvo (neste navegador)', kind: 'local', key: 'food-menu:last-print' });
    } catch (e) { /* ignore */ }

    function render() {
        listEl.innerHTML = '';
        if (items.length === 0) { listEl.innerHTML = '<li class="loading-text">Nenhum cardápio acessível. Salve um cardápio, ou abra um JSON salvo na tela de impressão.</li>'; }
        items.forEach(it => {
            const li = document.createElement('li');
            li.innerHTML = `<span class="filename">${escapeHtml(it.name)}</span>`;
            li.tabIndex = 0;
            const open = () => {
                if (it.kind === 'local') { closeViewerModal(); printLastCardapio(); return; }
                window.open(`print.html?file=${encodeURIComponent(it.url)}`, '_blank');
                closeViewerModal();
            };
            li.addEventListener('click', open);
            li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
            listEl.appendChild(li);
        });
        if (items.some(it => it.kind === 'local')) {
            const liShare = document.createElement('li');
            liShare.innerHTML = '<span class="filename">Copiar link do último cardápio</span>';
            liShare.tabIndex = 0;
            const share = () => { closeViewerModal(); copyShareLink(); };
            liShare.addEventListener('click', share);
            liShare.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); share(); } });
            listEl.appendChild(liShare);
        }
        const liOpen = document.createElement('li');
        liOpen.innerHTML = '<span class="filename">Abrir arquivo JSON salvo…</span>';
        liOpen.tabIndex = 0;
        const openPicker = () => { closeViewerModal(); window.open('print.html', '_blank'); };
        liOpen.addEventListener('click', openPicker);
        liOpen.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } });
        listEl.appendChild(liOpen);
    }

    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/cardapios`);
        if (response.ok) {
            const files = await response.json();
            (Array.isArray(files) ? files : [])
                .filter(f => f.name.startsWith('cardapio_') && f.name.endsWith('.json'))
                .forEach(file => items.push({ name: file.name, kind: 'gh', url: `${GITHUB_RAW_BASE}/cardapios/${file.name}` }));
        }
    } catch (error) { console.warn('GitHub API indisponível (usando local).', error); }

    render();
}
