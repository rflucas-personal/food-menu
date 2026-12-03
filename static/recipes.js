// Configuração do GitHub para receitas estáticas
const GITHUB_OWNER = 'rflucas-personal';
const GITHUB_REPO = 'food-menu';
const GITHUB_BRANCH = 'main';
const GITHUB_API_BASE = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`;
const GITHUB_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}`;

let allRecipes = [];
let currentRecipeId = null;

document.addEventListener('DOMContentLoaded', () => {
    loadRecipes();

    document.getElementById('btn-new-recipe').addEventListener('click', toggleNewRecipeChoice);
    document.getElementById('btn-new-from-link').addEventListener('click', () => openNewRecipeIssue('link'));
    document.getElementById('btn-new-from-text').addEventListener('click', () => openNewRecipeIssue('text'));
    document.getElementById('btn-new-form').addEventListener('click', createNewRecipe);
    document.getElementById('recipe-form').addEventListener('submit', saveRecipe);
    document.getElementById('recipe-search').addEventListener('input', filterRecipes);
    document.getElementById('btn-add-ingredient').addEventListener('click', () => addIngredientBlock());
    document.getElementById('btn-add-step').addEventListener('click', () => addStepBlock());
    document.getElementById('btn-delete-recipe').addEventListener('click', deleteRecipe);
});

async function loadRecipes() {
    const listEl = document.getElementById('recipes-list');
    listEl.innerHTML = '<li class="loading-text">Carregando receitas do GitHub…</li>';

    try {
        // Lista arquivos na pasta recipes/ via GitHub API
        const response = await fetch(`${GITHUB_API_BASE}/contents/recipes`);
        
        if (!response.ok) {
            throw new Error(`GitHub API returned ${response.status}`);
        }
        
        const files = await response.json();
        const jsonFiles = files.filter(f => f.name.endsWith('.json') && f.type === 'file');
        
        // Baixar cada receita via raw URL
        allRecipes = [];
        for (const file of jsonFiles) {
            try {
                const rawResponse = await fetch(`${GITHUB_RAW_BASE}/recipes/${file.name}`);
                if (rawResponse.ok) {
                    const recipeData = await rawResponse.json();
                    allRecipes.push({
                        id: file.name,
                        ...recipeData
                    });
                }
            } catch (err) {
                console.warn(`Falha ao baixar ${file.name}:`, err);
            }
        }
        
        // Ordenar alfabeticamente
        allRecipes.sort((a, b) => a.titulo.localeCompare(b.titulo));
        renderRecipeList(allRecipes);
        
    } catch (error) {
        console.warn('Error:', error);
        listEl.innerHTML = '<li style="color:var(--danger-color)">Erro ao carregar receitas do GitHub.</li>';
    }
}

function renderRecipeList(recipes) {
    const listEl = document.getElementById('recipes-list');
    listEl.innerHTML = '';

    if (recipes.length === 0) {
        listEl.innerHTML = '<li class="empty-state">Nenhuma receita encontrada.</li>';
        return;
    }

    recipes.forEach(recipe => {
        const li = document.createElement('li');
        li.innerHTML = `
            <span class="filename">${recipe.titulo}</span>
            <span class="date">${recipe.tipo}</span>
        `;
        if (currentRecipeId === recipe.id) {
            li.classList.add('active');
        }

        li.addEventListener('click', () => {
            document.querySelectorAll('#recipes-list li').forEach(el => el.classList.remove('active'));
            li.classList.add('active');
            loadRecipeToForm(recipe.id);
        });

        listEl.appendChild(li);
    });
}

function filterRecipes(e) {
    const query = e.target.value.toLowerCase();
    const filtered = allRecipes.filter(r => r.titulo.toLowerCase().includes(query));
    renderRecipeList(filtered);
}

async function loadRecipeToForm(id) {
    currentRecipeId = id;
    
    // Mostra o form, esconde o empty state
    document.getElementById('empty-editor-state').classList.add('hidden');
    const form = document.getElementById('recipe-form');
    form.classList.remove('hidden');
    setFormMode('edit', id);

    try {
        // Buscar receita via GitHub Raw
        const response = await fetch(`${GITHUB_RAW_BASE}/recipes/${id}`);
        
        if (!response.ok) {
            throw new Error(`Receita não encontrada: ${response.status}`);
        }
        
        const recipe = await response.json();

        // Preencher básicos
        document.getElementById('recipe-id').value = id;
        document.getElementById('titulo').value = recipe.titulo || '';
        document.getElementById('tipo').value = recipe.tipo || 'proteina';
        document.getElementById('porcoes').value = recipe.porcoes || 1;
        document.getElementById('tags').value = (recipe.tags || []).join(', ');
        document.getElementById('fonte').value = recipe.fonte || '';

        // Preencher ingredientes
        const ingContainer = document.getElementById('ingredients-container');
        ingContainer.innerHTML = '';
        (recipe.ingredientes || []).forEach(ing => addIngredientBlock(ing));

        // Preencher passos
        const stepsContainer = document.getElementById('steps-container');
        stepsContainer.innerHTML = '';
        (recipe.modo_de_preparo || []).forEach(step => addStepBlock(step));

    } catch (error) {
        console.warn('Error loading recipe:', error);
        showToast('Erro', 'Não foi possível carregar os detalhes da receita.', true);
    }
}

function toggleNewRecipeChoice() {
    document.getElementById('new-recipe-choice').classList.toggle('hidden');
}

function createNewRecipe() {
    currentRecipeId = null;
    document.querySelectorAll('#recipes-list li').forEach(el => el.classList.remove('active'));
    
    document.getElementById('empty-editor-state').classList.add('hidden');
    const form = document.getElementById('recipe-form');
    form.classList.remove('hidden');
    form.reset();
    
    document.getElementById('recipe-id').value = '';
    document.getElementById('ingredients-container').innerHTML = '';
    document.getElementById('steps-container').innerHTML = '';
    document.getElementById('new-recipe-choice').classList.add('hidden');
    setFormMode('create', '');
    
    addIngredientBlock(); // Adiciona 1 vazio
    addStepBlock(); // Adiciona 1 vazio
    
    document.getElementById('titulo').focus();
}

function setFormMode(mode, id = '') {
    const editing = mode === 'edit';
    document.getElementById('recipe-mode').textContent = editing
        ? `Editando receita existente. As alterações são enviadas para atualizar a receita atual (não cria nova).`
        : 'Criando nova receita.';
    document.getElementById('recipe-form-title').textContent = editing ? 'Editando receita existente' : 'Nova receita';
    document.getElementById('btn-save-recipe').innerText = editing ? 'Salvar / abrir issue para editar receita existente' : 'Salvar / abrir issue para criar';
    const deleteButton = document.getElementById('btn-delete-recipe');
    deleteButton.hidden = !editing;
    deleteButton.classList.toggle('hidden', !editing);
}

function openNewRecipeIssue(mode) {
    const isLink = mode === 'link';
    const title = isLink ? '[Receita - link]: ' : '[Receita - texto]: ';
    const body = isLink
        ? [
            '**Operação:** CRIAR',
            '**Origem:** LINK',
            '**URL da receita:** ',
            '',
            'Cole aqui a URL pública da receita. O agente deve buscar o conteúdo do link e criar uma nova receita normalizada.',
            'Se não conseguir acessar o link, peça texto simples. Não invente ingredientes ou modo de preparo.'
        ].join('\n')
        : [
            '**Operação:** CRIAR',
            '**Origem:** TEXTO_SIMPLES',
            '',
            'Cole aqui a receita em texto simples. O agente deve entender, padronizar e criar uma nova receita.',
            'Não invente ingredientes ou modo de preparo.'
        ].join('\n');

    const params = new URLSearchParams({ title, body, labels: 'nova-receita' });
    window.open(`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/issues/new?${params.toString()}`, '_blank');
}

function slugifyForIssue(value) {
    return String(value || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/[-\s]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

async function deleteRecipe() {
    const id = document.getElementById('recipe-id').value || currentRecipeId || '';
    if (!id) return;

    const titulo = document.getElementById('titulo').value || id;
    if (!window.confirm(`Abrir issue para excluir "${titulo}"?\n\nA exclusão só acontece depois que o workflow remove recipes/${id}, valida e commita.`)) {
        return;
    }

    const slug = id.replace(/\.json$/i, '');
    const body = [
        '**Operação:** EXCLUIR',
        `**Slug alvo:** ${slug}`,
        `**Arquivo alvo:** recipes/${id}`,
        `**Título atual:** ${titulo}`,
        '',
        'Excluir somente esta receita existente. Não criar nova receita.',
        `Confirmação: remover recipes/${id} sem alterar outras receitas.`
    ].join('\n');

    const params = new URLSearchParams({
        title: `[Excluir receita]: ${slug}`,
        body,
        labels: 'excluir-receita'
    });
    window.open(`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/issues/new?${params.toString()}`, '_blank');
}

// --- Dynamic Form Helpers ---

function addIngredientBlock(ingData = null) {
    const container = document.getElementById('ingredients-container');
    const block = document.createElement('div');
    block.className = 'ingredient-block';
    block.style.cssText = 'background: var(--input-bg); padding: 1rem; border-radius: var(--radius-md); border: 1px solid var(--glass-border); position: relative;';

    let html = `
        <button type="button" class="btn-remove-block" onclick="this.parentElement.remove()" aria-label="Remover ingrediente" style="position: absolute; top: 0.5rem; right: 0.5rem; background: transparent; border: none; color: var(--danger-color); cursor: pointer; font-size: 1rem; width: auto;">&times;</button>
        <div class="form-group" style="margin-bottom: 0.5rem; width: calc(100% - 2rem);">
            <label>Nome do ingrediente</label>
            <input type="text" class="ing-nome" name="ing-nome" required autocomplete="off">
        </div>
        <div class="quantities-container" style="display: flex; flex-direction: column; gap: 0.5rem; margin-top: 1rem;">
    `;

    // Add quantities
    const quantidades = ingData && ingData.quantidade && ingData.quantidade.length > 0 ? ingData.quantidade : [{ quantidade: 1, unidade_de_medida: 'un' }];
    
    block.innerHTML = html;
    const nomeInput = block.querySelector('.ing-nome'); if (nomeInput) nomeInput.value = ingData ? String(ingData.nome ?? '') : ''; // escaping seguro
    const quantContainer = block.querySelector('.quantities-container');
    
    quantidades.forEach(q => {
        quantContainer.appendChild(createQuantityRow(q));
    });

    const btnAddQtd = document.createElement('button');
    btnAddQtd.type = 'button';
    btnAddQtd.className = 'btn-outline';
    btnAddQtd.style.cssText = 'padding: 0.2rem 0.5rem; font-size: 0.8rem; width: max-content; border: none; margin-top: 0.25rem;';
    btnAddQtd.innerText = '+ Adicionar medida';
    btnAddQtd.onclick = () => quantContainer.insertBefore(createQuantityRow(), btnAddQtd);
    
    quantContainer.appendChild(btnAddQtd);
    container.appendChild(block);
}

function createQuantityRow(qData = null) {
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 0.5rem; align-items: center;';
    
    const qtdValue = qData ? qData.quantidade : 1;
    const isQtdText = typeof qtdValue === 'string';
    const unValue = qData && qData.unidade_de_medida != null ? String(qData.unidade_de_medida) : 'un';

    row.innerHTML = `
        <input type="${isQtdText ? 'text' : 'number'}" class="ing-qtd" name="ing-qtd" style="width: 100px;" step="any" required aria-label="Quantidade" inputmode="decimal" autocomplete="off">
        <input type="text" class="ing-un" name="ing-un" placeholder="Unidade (ex.: kg, xícara)" required aria-label="Unidade" spellcheck="false" autocomplete="off">
        <button type="button" onclick="this.parentElement.remove()" aria-label="Remover medida" style="background: transparent; border: none; color: var(--text-secondary); cursor: pointer; width: auto; padding: 0.5rem;">&times;</button>
    `;
    const qtdEl = row.querySelector('.ing-qtd'); if (qtdEl) qtdEl.value = qtdValue == null ? '' : String(qtdValue); // escaping seguro
    const unEl = row.querySelector('.ing-un'); if (unEl) unEl.value = unValue; // escaping seguro
    return row;
}

function addStepBlock(stepText = '') {
    const container = document.getElementById('steps-container');
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 0.5rem; align-items: flex-start;';
    
    row.innerHTML = `
        <textarea class="step-text" name="step-text" style="flex-grow: 1; padding: 0.75rem; border-radius: var(--radius-md); border: 1px solid var(--glass-border); background: var(--input-bg); font-family: inherit; resize: vertical; min-height: 60px;" required aria-label="Passo do modo de preparo"></textarea>
        <button type="button" onclick="this.parentElement.remove()" aria-label="Remover passo" style="background: transparent; border: none; color: var(--danger-color); cursor: pointer; width: auto; padding: 0.5rem; font-size: 1rem;">&times;</button>
    `;
    const ta = row.querySelector('.step-text'); if (ta) ta.value = stepText == null ? '' : String(stepText); // escaping seguro
    container.appendChild(row);
}

// --- Save Data ---

async function saveRecipe(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-recipe');
    btn.disabled = true;
    btn.innerText = 'Salvando…';

    const id = document.getElementById('recipe-id').value;
    
    // Build JSON
    const payload = {
        titulo: document.getElementById('titulo').value,
        porcoes: parseFloat(document.getElementById('porcoes').value),
        tags: document.getElementById('tags').value.split(',').map(t => t.trim()).filter(t => t),
        tipo: document.getElementById('tipo').value,
        fonte: document.getElementById('fonte').value,
        ingredientes: [],
        modo_de_preparo: []
    };

    // Parse Ingredients
    document.querySelectorAll('.ingredient-block').forEach(block => {
        const nome = block.querySelector('.ing-nome').value;
        const qtdRows = block.querySelectorAll('.quantities-container > div'); // Pula o botão add
        const quantidades = [];
        
        qtdRows.forEach(row => {
            const inputQtd = row.querySelector('.ing-qtd');
            if(inputQtd) {
                let val = inputQtd.value;
                if (inputQtd.type === 'number' || !isNaN(val)) {
                    val = parseFloat(val);
                }
                const un = row.querySelector('.ing-un').value;
                quantidades.push({ quantidade: val, unidade_de_medida: un });
            }
        });
        
        if (nome && quantidades.length > 0) {
            payload.ingredientes.push({ nome, quantidade: quantidades });
        }
    });

    // Parse Steps
    document.querySelectorAll('.step-text').forEach(textarea => {
        if (textarea.value.trim()) {
            payload.modo_de_preparo.push(textarea.value.trim());
        }
    });

    // Frontend estático no Pages não grava GitHub direto. Abre issue; GitHub Actions + agente commitam.
    try {
        const isEditing = Boolean(id);
        const targetSlug = id.replace(/\.json$/i, '');
        const operation = isEditing ? 'EDITAR' : 'CRIAR';
        const titlePrefix = isEditing ? '[Receita - edição]' : '[Receita]';
        const issueTitle = `${titlePrefix}: ${payload.titulo}`;
        const operationLines = isEditing
            ? [
                '**Operação:** EDITAR',
                `**Slug alvo:** ${targetSlug}`,
                `**Arquivo alvo:** recipes/${id}`,
                `**Título sugerido:** ${payload.titulo}`,
                '**Instrução:** EDITAR RECEITA EXISTENTE. Não criar nova receita.',
                '**Não criar nova receita**',
                `**Arquivo a atualizar:** recipes/${id}`,
                `**Não criar recipes/${slugifyForIssue(payload.titulo)}.json novo; atualizar recipes/${id}.**`
            ]
            : ['**Operação:** CRIAR', '**Origem:** FORMULARIO'];
        const issueBody = [
            ...operationLines,
            '',
            '#### Ingredientes:',
            payload.ingredientes.map(ing => '- ' + ing.quantidade.map(q => q.quantidade + ' ' + q.unidade_de_medida).join(' + ') + ' ' + ing.nome).join('\n'),
            '',
            '#### Modo de Preparo:',
            payload.modo_de_preparo.map((step, i) => (i+1) + '. ' + step).join('\n'),
            '',
            '**Título sugerido:** ' + payload.titulo,
            '**Tipo:** ' + payload.tipo,
            '**Tags:** ' + payload.tags.join(', '),
            '**Porções:** ' + payload.porcoes,
            `**Operação final:** ${operation}; não misturar com exclusão.`
        ].join('\n');

        const params = new URLSearchParams({ title: issueTitle, body: issueBody, labels: 'nova-receita' });
        window.open(`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/issues/new?${params.toString()}`, '_blank');
        showToast(
            isEditing ? 'Issue de edição aberta' : 'Issue de cadastro aberta',
            isEditing ? 'Confirme no GitHub; o agente deve atualizar a receita existente, não criar nova.' : 'Confirme no GitHub; o agente processará e commitará.',
            false
        );
    } catch (error) {
        console.warn('Error saving:', error);
        showToast('Erro', error.message, true);
    } finally {
        btn.disabled = false;
        setFormMode(id ? 'edit' : 'create', id);
    }
}

// --- Toast ---
function showToast(title, desc, isError = false) {
    const toast = document.getElementById('toast');
    document.getElementById('toast-title').innerText = title;
    document.getElementById('toast-desc').innerText = desc;
    
    toast.style.borderColor = isError ? 'var(--danger-color)' : 'var(--success-color)';
    toast.querySelector('.toast-icon').innerText = '';
    
    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}
