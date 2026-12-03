/**
 * script.js — Gerador de Cardápios (vanilla). Lógica pura em menu-core.js (window.MenuCore).
 * Cardápio individualizado por pessoa + quantidade por receita (porção OU grama),
 * com preparo unificado. Schema v2 retrocompatível. Sem framework.
 */
// Configuração do GitHub para receitas estáticas
const GITHUB_OWNER = 'rflucas-personal';
const GITHUB_REPO = 'food-menu';
const GITHUB_BRANCH = 'main';
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`;
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}`;

const MC = window.MenuCore;

let allRecipes = [];
let groupedRecipes = { proteina: [], acompanhamento: [], complemento: [] };

// ---- estado do cardápio (novo modelo) ----
let pessoas = [];            // [{id,nome,porcoes}]
let refeicoes = [];          // [{refeicao_id,nome,receitas:[atribuição...]}]
let currentRefeicaoId = null;
const PESSOAS_KEY = 'food-menu:pessoas';

function currentRefeicao() {
    return refeicoes.find(r => r.refeicao_id === currentRefeicaoId) || null;
}

// ================= persistência pessoas (localStorage, opcional) =================
function loadPessoas() {
    try {
        const raw = localStorage.getItem(PESSOAS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length) {
                pessoas = parsed.map(p => MC.normalizePerson(p));
                return;
            }
        }
    } catch (e) { /* localStorage indisponível: segue sem persistência */ }
    pessoas = [MC.createPerson('Pessoa 1', 1)];
}
function savePessoas() {
    try { localStorage.setItem(PESSOAS_KEY, JSON.stringify(pessoas)); } catch (e) { /* ignore */ }
}

// ================= init =================
document.addEventListener('DOMContentLoaded', () => {
    fetchRecipes();
    loadPessoas();

    // nova refeição inicial
    addRefeicao('Refeição 1');

    document.getElementById('btn-add-person').addEventListener('click', () => {
        pessoas = MC.addPerson(pessoas, MC.createPerson('Pessoa ' + (pessoas.length + 1), 1));
        savePessoas(); renderPessoas(); renderProgresso(); renderPersonOptions();
    });
    document.getElementById('meal-form').addEventListener('submit', addAssignment);
    document.getElementById('btn-new-meal').addEventListener('click', () => { addRefeicao(); });
    document.getElementById('btn-generate').addEventListener('click', generateCardapio);
    const recipeSelect = document.getElementById('recipe-select');
    if (recipeSelect) recipeSelect.addEventListener('change', renderRecipeInfo);
    document.querySelectorAll('input[name="qtd-unidade"]').forEach(r => r.addEventListener('change', renderAssignmentPreview));
    const qtdValor = document.getElementById('qtd-valor');
    if (qtdValor) qtdValor.addEventListener('input', renderAssignmentPreview);
    const pessoaSelect = document.getElementById('pessoa-select');
    if (pessoaSelect) pessoaSelect.addEventListener('change', renderAssignmentPreview);

    renderPessoas();
    renderPersonOptions();
    renderProgresso();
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
            try {
                const rawResponse = await fetch(`${GITHUB_RAW_BASE}/recipes/${file.name}`);
                if (rawResponse.ok) {
                    const recipeData = await rawResponse.json();
                    allRecipes.push({ id: file.name, ...recipeData });
                }
            } catch (err) { console.warn(`Falha ao baixar ${file.name}:`, err); }
        }

        groupedRecipes = { proteina: [], acompanhamento: [], complemento: [] };
        allRecipes.forEach(recipe => { if (recipe.tipo && groupedRecipes[recipe.tipo]) groupedRecipes[recipe.tipo].push(recipe); });

        populateSelectors();
        renderRecipeInfo();
    } catch (error) {
        console.error('Failed to fetch recipes:', error);
        showToast('Erro', 'Não foi possível carregar as receitas do GitHub.', true);
    }
}

function recipeById(id) { return allRecipes.find(r => r.id === id) || null; }

function populateSelectors() {
    const recipeSelect = document.getElementById('recipe-select');
    if (!recipeSelect) return;
    // remove opções antigas (mantém placeholder)
    recipeSelect.querySelectorAll('option:not([value=""])').forEach(o => o.remove());
    const order = { proteina: 0, acompanhamento: 1, complemento: 2 };
    const sorted = allRecipes.slice().sort((a, b) => (order[a.tipo] ?? 9) - (order[b.tipo] ?? 9) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
    sorted.forEach(recipe => {
        const option = document.createElement('option');
        option.value = recipe.id;
        option.textContent = `${recipe.titulo} (${tipoLabel(recipe.tipo)})`;
        recipeSelect.appendChild(option);
    });
    renderRecipeInfo();
}

function tipoLabel(tipo) {
    return { proteina: 'Proteína', acompanhamento: 'Acompanhamento', complemento: 'Complemento' }[tipo] || tipo || '';
}

// ================= pessoas (UI) =================
function renderPessoas() {
    const list = document.getElementById('pessoas-list');
    if (!list) return;
    list.innerHTML = '';
    pessoas.forEach((p, idx) => {
        const row = document.createElement('div');
        row.className = 'pessoa-row';
        row.innerHTML = `
            <div class="pessoa-nome">
                <label class="sr-only" for="pessoa-nome-${p.id}">Nome da pessoa ${idx + 1}</label>
                <input type="text" id="pessoa-nome-${p.id}" class="pessoa-nome-input" value="${escapeAttr(p.nome)}" data-id="${p.id}" aria-label="Nome da pessoa">
            </div>
            <div class="pessoa-porcoes">
                <label class="sr-only" for="pessoa-porcoes-${p.id}">Porções para ${escapeAttr(p.nome)}</label>
                <button type="button" class="step-btn" data-id="${p.id}" data-delta="-1" aria-label="Diminuir porções de ${escapeAttr(p.nome)}">−</button>
                <input type="number" id="pessoa-porcoes-${p.id}" class="pessoa-porcoes-input" min="1" step="1" value="${p.porcoes}" data-id="${p.id}" aria-label="Porções para ${escapeAttr(p.nome)}">
                <button type="button" class="step-btn" data-id="${p.id}" data-delta="1" aria-label="Aumentar porções de ${escapeAttr(p.nome)}">+</button>
                <span class="suffix">porções</span>
            </div>
            <button type="button" class="btn-remove pessoa-remove" data-id="${p.id}" aria-label="Remover ${escapeAttr(p.nome)}">Remover</button>
        `;
        list.appendChild(row);
    });

    list.querySelectorAll('.pessoa-nome-input').forEach(inp => inp.addEventListener('input', e => {
        pessoas = MC.renamePerson(pessoas, e.target.dataset.id, e.target.value);
        savePessoas(); renderProgresso(); renderPersonOptions();
    }));
    list.querySelectorAll('.pessoa-porcoes-input').forEach(inp => inp.addEventListener('input', e => {
        pessoas = MC.setPersonPortions(pessoas, e.target.dataset.id, parseInt(e.target.value, 10) || 1);
        savePessoas(); renderProgresso();
    }));
    list.querySelectorAll('.step-btn').forEach(btn => btn.addEventListener('click', e => {
        const id = e.target.dataset.id; const delta = parseInt(e.target.dataset.delta, 10);
        const p = pessoas.find(x => x.id === id); if (!p) return;
        pessoas = MC.setPersonPortions(pessoas, id, p.porcoes + delta);
        savePessoas(); renderPessoas(); renderProgresso();
    }));
    list.querySelectorAll('.pessoa-remove').forEach(btn => btn.addEventListener('click', e => {
        if (pessoas.length <= 1) { showToast('Atenção', 'Mantenha ao menos uma pessoa.'); return; }
        const id = e.target.dataset.id;
        pessoas = MC.removePerson(pessoas, id);
        // reatribui atribuições órfãs para a primeira pessoa
        const fallback = pessoas[0].id;
        refeicoes.forEach(ref => ref.receitas.forEach(r => { if (r.pessoa_id === id) r.pessoa_id = fallback; }));
        savePessoas(); renderPessoas(); renderPersonOptions(); renderProgresso(); renderRefeicoes();
    }));
}

function renderPersonOptions() {
    const sel = document.getElementById('pessoa-select');
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '';
    pessoas.forEach(p => {
        const o = document.createElement('option');
        o.value = p.id; o.textContent = p.nome;
        sel.appendChild(o);
    });
    if (current && pessoas.some(p => p.id === current)) sel.value = current;
    renderAssignmentPreview();
}

// ================= receita info + preview =================
function renderRecipeInfo() {
    const info = document.getElementById('recipe-info');
    const sel = document.getElementById('recipe-select');
    if (!info || !sel) return;
    const recipe = recipeById(sel.value);
    if (!recipe) { info.innerHTML = '<span class="muted">Selecione uma receita para ver os detalhes.</span>'; renderAssignmentPreview(); return; }
    const gpp = MC.gramasPorPorcao(recipe);
    const total = MC.totalCookedGrams(recipe);
    const gppTxt = gpp != null ? `<strong>${fmt(gpp)} g por porção</strong>` : '<span class="warn">peso não calculável; usando porções</span>';
    info.innerHTML = `
        <span class="badge tipo-${escapeAttr(recipe.tipo)}">${tipoLabel(recipe.tipo)}</span>
        ${gppTxt}
        <span class="muted">· ${recipe.porcoes} porção(ões) no total${total > 0 ? ` · ~${fmt(total)} g cozido` : ''}</span>
    `;
    // desabilita gramas se sem peso
    const gRadio = document.getElementById('qtd-unidade-g');
    if (gRadio) {
        gRadio.disabled = (gpp == null);
        if (gRadio.disabled && gRadio.checked) { document.getElementById('qtd-unidade-porcao').checked = true; }
    }
    renderAssignmentPreview();
}

function renderAssignmentPreview() {
    const prev = document.getElementById('assignment-preview');
    if (!prev) return;
    const recipe = recipeById(document.getElementById('recipe-select')?.value);
    if (!recipe) { prev.innerHTML = ''; return; }
    const unidade = document.querySelector('input[name="qtd-unidade"]:checked')?.value || 'porcao';
    const valor = parseFloat(document.getElementById('qtd-valor')?.value) || 0;
    const assignment = { quantidade: { valor, unidade } };
    const factor = MC.scaleFactor(assignment, recipe);
    if (factor == null) { prev.innerHTML = '<span class="warn">Sem peso calculável; escolha quantidade em porções.</span>'; return; }
    const eq = MC.porcoesEquivalentes(assignment, recipe);
    const geradas = MC.porcoesGeradas(recipe, factor);
    prev.innerHTML = `≈ <strong>${fmt(eq)} porção(ões)</strong> · escala ${fmt(factor)} · receita rende ${fmt(geradas)} porção(ões)`;
}

// ================= refeições / atribuições =================
function addRefeicao(nome) {
    const ref = { refeicao_id: 'refeicao_' + Date.now().toString(36) + '_' + Math.random().toString(16).slice(2, 6), nome: nome || ('Refeição ' + (refeicoes.length + 1)), receitas: [] };
    refeicoes.push(ref);
    currentRefeicaoId = ref.refeicao_id;
    renderRefeicoes();
    return ref;
}

function addAssignment(e) {
    e.preventDefault();
    const file_id = document.getElementById('recipe-select').value;
    const pessoa_id = document.getElementById('pessoa-select').value;
    const unidade = document.querySelector('input[name="qtd-unidade"]:checked')?.value || 'porcao';
    const valor = parseFloat(document.getElementById('qtd-valor').value);
    const recipe = recipeById(file_id);

    const assignment = MC.createAssignment({ file_id, pessoa_id, quantidade: { valor, unidade } });
    const errors = MC.validateAssignment(assignment, pessoas, recipe);
    if (errors.length) { showToast('Atenção', errors.join('; '), true); return; }

    const ref = currentRefeicao() || addRefeicao();
    ref.receitas.push(assignment);

    renderRefeicoes(); renderProgresso();
    document.getElementById('qtd-valor').value = '1';
}

function removeAssignment(refeicaoId, atribuicaoId) {
    const ref = refeicoes.find(r => r.refeicao_id === refeicaoId);
    if (!ref) return;
    ref.receitas = ref.receitas.filter(a => a.atribuicao_id !== atribuicaoId);
    renderRefeicoes(); renderProgresso();
}

function editAssignmentQuantidade(refeicaoId, atribuicaoId, valor, unidade) {
    const ref = refeicoes.find(r => r.refeicao_id === refeicaoId);
    if (!ref) return;
    const a = ref.receitas.find(x => x.atribuicao_id === atribuicaoId);
    if (!a) return;
    a.quantidade = MC.normalizeQuantidade({ valor: parseFloat(valor) || 0, unidade });
    renderProgresso();
}

function removeRefeicao(refeicaoId) {
    refeicoes = refeicoes.filter(r => r.refeicao_id !== refeicaoId);
    if (currentRefeicaoId === refeicaoId) currentRefeicaoId = refeicoes[0]?.refeicao_id || null;
    renderRefeicoes(); renderProgresso();
}

function renderRefeicoes() {
    const list = document.getElementById('meal-list');
    if (!list) return;
    const personName = id => (pessoas.find(p => p.id === id)?.nome) || '—';
    if (!refeicoes.length) { list.innerHTML = '<p class="empty-state">Nenhuma refeição adicionada ainda.</p>'; return; }

    list.innerHTML = '';
    refeicoes.forEach((ref, index) => {
        const card = document.createElement('div');
        card.className = 'meal-card' + (ref.refeicao_id === currentRefeicaoId ? ' active' : '');
        const itens = ref.receitas.map(a => {
            const recipe = recipeById(a.file_id);
            const unidade = a.quantidade.unidade === 'g' ? 'g' : 'porção';
            const eq = recipe ? MC.porcoesEquivalentes(a, recipe) : 0;
            return `<li class="assignment">
                <span class="assignment-name">${escapeHtml(recipe ? recipe.titulo : a.file_id)}</span>
                <span class="person-badge">→ ${escapeHtml(personName(a.pessoa_id))}</span>
                <span class="assignment-qty">
                    <label class="sr-only" for="aq-${a.atribuicao_id}">Quantidade de ${escapeAttr(recipe ? recipe.titulo : 'receita')}</label>
                    <input type="number" id="aq-${a.atribuicao_id}" class="assignment-qty-input" min="0.01" step="any" value="${a.quantidade.valor}" inputmode="decimal"
                        onchange="editAssignmentQuantidade('${ref.refeicao_id}','${a.atribuicao_id}', this.value, '${a.quantidade.unidade}')">
                    <select class="assignment-unit" aria-label="Unidade" onchange="editAssignmentQuantidade('${ref.refeicao_id}','${a.atribuicao_id}', document.getElementById('aq-${a.atribuicao_id}').value, this.value)">
                        <option value="porcao" ${a.quantidade.unidade === 'porcao' ? 'selected' : ''}>porção</option>
                        <option value="g" ${a.quantidade.unidade === 'g' ? 'selected' : ''} ${recipe && MC.gramasPorPorcao(recipe) == null ? 'disabled' : ''}>g</option>
                    </select>
                    <span class="muted">(≈ ${fmt(eq)} porç.)</span>
                </span>
                <button type="button" class="btn-remove" aria-label="Remover ${escapeAttr(recipe ? recipe.titulo : 'receita')}" onclick="removeAssignment('${ref.refeicao_id}','${a.atribuicao_id}')">Remover</button>
            </li>`;
        }).join('');

        card.innerHTML = `
            <div class="meal-card-head">
                <h3><button type="button" class="meal-select" onclick="selectRefeicao('${ref.refeicao_id}')" aria-pressed="${ref.refeicao_id === currentRefeicaoId}">${escapeHtml(ref.nome)}</button></h3>
                <button type="button" class="btn-remove" aria-label="Remover refeição ${index + 1}" onclick="removeRefeicao('${ref.refeicao_id}')">Remover refeição</button>
            </div>
            <ul class="assignment-list">${itens || '<li class="empty-state">Sem receitas nesta refeição.</li>'}</ul>
        `;
        list.appendChild(card);
    });
}

function selectRefeicao(id) { currentRefeicaoId = id; renderRefeicoes(); }

// ================= progresso =================
function allAtribuicoes() { return MC.flattenAtribuicoes({ refeicoes }); }

function renderProgresso() {
    const prog = MC.progressoPorPessoa(pessoas, allAtribuicoes(), recipeById);
    // por pessoa
    const pp = document.getElementById('progresso-pessoas');
    if (pp) {
        pp.innerHTML = prog.porPessoa.map(p => `
            <div class="pessoa-progress ${p.excedendo ? 'excedendo' : ''}">
                <span>${escapeHtml(p.nome)}</span>
                <span class="muted">${fmt(p.alocado)} / ${p.meta}${p.excedendo ? ' ⚠ excedendo' : ''}</span>
                <div class="progress-bar-bg sm"><div class="progress-bar-fill" style="width:${Math.min(100, p.meta > 0 ? (p.alocado / p.meta) * 100 : 0)}%"></div></div>
            </div>`).join('');
    }
    // global
    const atuais = document.getElementById('porcoes-atuais');
    const meta = document.getElementById('porcoes-meta');
    if (atuais) atuais.textContent = fmt(prog.totalAlocado);
    if (meta) meta.textContent = String(prog.totalMeta);
    const bar = document.getElementById('progress-bar');
    if (bar) {
        const pct = Math.min(100, prog.totalMeta > 0 ? (prog.totalAlocado / prog.totalMeta) * 100 : 0);
        bar.style.width = pct + '%';
        const pb = bar.parentElement;
        if (pb) { pb.setAttribute('aria-valuenow', String(Math.round(prog.totalAlocado))); pb.setAttribute('aria-valuemax', String(prog.totalMeta)); pb.setAttribute('aria-valuemin', '0'); }
    }
    const hint = document.getElementById('progress-hint');
    if (hint) hint.textContent = prog.avisos.length ? prog.avisos.join(' · ') : 'Porções alocadas por pessoa.';
    const btn = document.getElementById('btn-generate');
    if (btn) btn.disabled = allAtribuicoes().length === 0; // não bloqueia por over-alocação
}

// ================= gerar cardápio v2 =================
async function generateCardapio() {
    const btn = document.getElementById('btn-generate');
    btn.disabled = true; btn.textContent = 'Gerando...';
    try {
        const cardapio = MC.buildCardapioV2({ pessoas, refeicoes }, recipeById, new Date().toISOString());

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `cardapio_${timestamp}.json`;
        const blob = new Blob([JSON.stringify(cardapio, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);

        showToast('Sucesso!', `O arquivo ${filename} foi baixado com o cardápio individualizado.`);
    } catch (error) {
        console.error('Error generating cardapio:', error);
        showToast('Erro', 'Ocorreu um erro ao gerar o cardápio.', true);
    } finally {
        btn.disabled = allAtribuicoes().length === 0; btn.textContent = 'Gerar Arquivo JSON';
    }
}

// ---- compatibilidade: scaleIngredients delega ao núcleo puro ----
function scaleIngredients(ingredientes, scale_factor) { return MC.scaleIngredients(ingredientes, scale_factor); }

// ================= toast =================
function showToast(title, message, isError = false) {
    const toast = document.getElementById('toast');
    const titleEl = document.getElementById('toast-title');
    const descEl = document.getElementById('toast-desc');
    const iconEl = toast.querySelector('.toast-icon');
    titleEl.textContent = title; descEl.textContent = message;
    toast.style.borderLeftColor = isError ? 'var(--danger-color)' : 'var(--success-color)';
    iconEl.textContent = isError ? '❌' : '✅';
    toast.classList.remove('hidden');
    toast.setAttribute('role', 'status');
    setTimeout(() => toast.classList.add('hidden'), 5000);
}

// ================= helpers =================
function fmt(n) { n = Number(n); if (!isFinite(n)) return '0'; return (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)).replace('.', ','); }
function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function escapeAttr(s) { return escapeHtml(s); }

// ================= Viewer Modal (cardápios salvos) =================
document.addEventListener('DOMContentLoaded', () => {
    const btnView = document.getElementById('btn-view-cardapios');
    const btnClose = document.getElementById('btn-close-modal');
    const modal = document.getElementById('viewer-modal');
    if (!btnView || !btnClose || !modal) return;
    btnView.addEventListener('click', openViewerModal);
    btnClose.addEventListener('click', closeViewerModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeViewerModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeViewerModal(); });
});

function openViewerModal() { document.getElementById('viewer-modal').classList.remove('hidden'); loadCardapiosList(); }
function closeViewerModal() { document.getElementById('viewer-modal').classList.add('hidden'); }

async function loadCardapiosList() {
    const listEl = document.getElementById('cardapio-list');
    listEl.innerHTML = '<li class="loading-text">Nenhum cardápio salvo no GitHub. Baixe um cardápio para abrir para impressão.</li>';
    try {
        const response = await fetch(`${GITHUB_API_BASE}/contents/cardapios`);
        if (response.ok) {
            const files = await response.json();
            const cardapioFiles = files.filter(f => f.name.startsWith('cardapio_') && f.name.endsWith('.json'));
            if (cardapioFiles.length === 0) { listEl.innerHTML = '<li class="loading-text">Nenhum cardápio encontrado no GitHub.</li>'; return; }
            listEl.innerHTML = '';
            cardapioFiles.forEach(file => {
                const li = document.createElement('li');
                li.innerHTML = `<span class="filename">${escapeHtml(file.name)}</span>`;
                li.addEventListener('click', () => {
                    const rawUrl = `${GITHUB_RAW_BASE}/cardapios/${file.name}`;
                    window.open(`print.html?file=${encodeURIComponent(rawUrl)}`, '_blank');
                    closeViewerModal();
                });
                listEl.appendChild(li);
            });
        } else { listEl.innerHTML = '<li class="loading-text">Não foi acessível listar cardápios no GitHub.</li>'; }
    } catch (error) {
        console.error('Error loading cardapios:', error);
        listEl.innerHTML = '<li class="loading-text" style="color:var(--danger-color)">Erro ao carregar lista.</li>';
    }
}
