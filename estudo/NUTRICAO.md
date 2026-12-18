# Nutrição estimada — estudo de viabilidade

## Resposta curta

Sim, existe base confiável e o encaixe é bom: o projeto tem **81 nomes canônicos** de ingredientes (após a unificação), **230 linhas com quantidade numérica** e **100% delas já convertem para gramas** pelo `MenuCore.unitToGrams` / `portion_calculator.py`. Um arquivo único de ~81 entradas por 100 g cabe no repositório (~20–30 KB), não exige API, não exige IA no cliente e mantém o cálculo determinístico.

O ponto de atenção não é o cálculo: é **licença da fonte** e **qualidade da conversão caseira** (`xícara`, `colher`, `un`). Para *estimativa*, a TACO é tão boa quanto a USDA — e melhor para alimentos brasileiros. O que pesa contra ela é **licença ambígua, idade e formato**, não a qualidade científica. A recomendação revisada é: **TACO como fonte primária dos itens brasileiros** (subconjunto curado, com citação), **USDA como complemento** para o que a TACO não cobre, e **medidas caseiras por ingrediente** na mesma leva.

---

## 1. Fontes: o que dá para usar de verdade

| Fonte | Cobertura | Licença / reuso | Encaixe |
|---|---|---|---|
| **USDA FoodData Central** (Foundation Foods + SR Legacy) | Milhares de alimentos genéricos, valores por 100 g, `fdc_id` estável, CSV/JSON para download | Obra do governo dos EUA, tradicionalmente **domínio público** (17 U.S.C. §105); a USDA publica para reuso. Evitar `Branded Foods` se a ideia é só dado público | **Licença limpa** e máquina-legível; menos brasileira |
| **TBCA 7.3** (USP / FoRC) | 5.700+ alimentos, 4.000+ preparações, ótima cobertura brasileira | O site diz: **não é permitida reprodução total ou parcial**, nem comercialização; citação obrigatória; uso comercial exige contato. Citação dispensada quando o dado é usado para calcular informação nutricional | **Melhor referência brasileira**, mas **não redistribuível** como está. Usar para conferir ou pedir autorização |
| **TACO 4ª ed.** (NEPA/Unicamp, 2011) | 597 alimentos brasileiros | Obra publicada (livro/PDF), sem licença aberta explícita. Fatos não são protegidos; a seleção/organização da tabela é obra coletiva | **Melhor custo-benefício para alimentos brasileiros**; licença ambígua, dados de 2011, extração manual |
| **IBGE — POF, Tabela de medidas referidas** | Pesos de medidas caseiras (xícara, colher, unidade) para alimentos consumidos no Brasil | Dado público do IBGE, com atribuição | **Complemento ideal** para `xícara`/`colher`/`un` |
| **ANSES Ciqual** (França) | ~3.000 alimentos | Licença aberta do governo francês, com atribuição | Alternativa/conferência para itens europeus |
| **Open Food Facts** | Produtos industrializados por código de barras | ODbL + DbCL (share-alike; atribuição no app) | Não serve para ingrediente genérico; útil só para produto de marca |
| **FAO/INFOODS** | Tabelas globais | Licença varia por tabela | Fallback para itens sem cobertura |
| **FooDB** | Compostos químicos | CC BY-NC | **Evitar** (não comercial) |
| **Nutritionix / Edamam** | API | Proprietária; termos restringem redistribuição local | **Evitar** para arquivo versionado |

### O que joga contra a TACO (e o que não joga)

**Não joga contra:** qualidade científica. A TACO é referência reconhecida, usada em nutrição brasileira há décadas, com valores por 100 g de parte comestível — exatamente o que o cálculo precisa. Para estimativa, ela é mais adequada que a USDA para cortes, preparações e alimentos brasileiros.

**Joga contra, em ordem de gravidade:**

1. **Licença (resolvida).** A TACO não tem licença aberta explícita, mas o **PDF oficial da 4ª edição** declara: *“É permitida a reprodução parcial ou total desta obra, desde que citada a fonte.”* O repositório usa um **subconjunto curado** (80 entradas por 100 g, não a tabela inteira) e registra a citação em `nutrition/alimentos.json` (`fontes.TACO.licenca`). Continua valendo pedir autorização se o repo for comercial.
2. **Idade.** 4ª edição, 2011. Alguns valores envelheceram (fortificação de farinhas, sal/sódio, formulações industriais). Para estimativa, o impacto é pequeno; para sódio e industrializados, pode ser relevante.
3. **Cobertura.** 597 alimentos. Cobre bem o básico, mas não tem tudo que usamos: "coco aminos", "creme de ricota", "seleta de legumes", "macarrão pene", "chimichurri". Nesses casos é preciso complementar com USDA ou outra fonte.
4. **Formato.** PDF/tabela, sem `id` estável, sem API, sem metadados analíticos. A transcrição é manual e sujeita a erro; não há como auditar a amostra.
5. **Cru vs. cozido.** A TACO tem entradas para ambos; é preciso escolher a que casa com a quantidade da receita (normalmente cru). Escolher errado distorce kcal.

**Conclusão de licença:** o PDF oficial permite reprodução parcial ou total **desde que citada a fonte**, então o caminho adotado é:
- **A (adotado). TACO curada + citação**: 80 entradas, não a tabela inteira, com a citação registrada no próprio JSON.
- **B. Pedir autorização** à NEPA/Unicamp: recomendado se o repo for comercial.
- **C. USDA como base + TACO como conferência:** licença limpa, valores menos brasileiros; usado hoje só como complemento.

Não sou advogado; se o repo for comercial, vale confirmar.

---

## 2. O que o projeto já tem a favor

| Métrica | Valor |
|---|---|
| Receitas | 64 |
| Nomes distintos de ingrediente | **81** |
| Linhas de ingrediente | 384 |
| Linhas com quantidade numérica | 230 |
| Linhas numéricas que convertem para gramas | **230 / 230 (100%)** |
| Nomes que só aparecem como "a gosto" | 14 |
| Receitas com sal | 61 |

- `static/menu-core.js` já tem `unitToGrams`, `estimateUnitWeight`, `totalCookedGrams`, `escala` e `normalizeCardapio` — a camada de nutrição reutiliza tudo.
- O cardápio v3 já guarda `escala`, `gramas_total`, `porcoes_geradas` e `W` por receita; o total nutricional da refeição é uma soma direta.
- A unificação recente dos nomes (`c72ee57`) é pré-requisito resolvido: sem ela, "Cebola picada" e "Cebola" teriam entradas diferentes.

**O que não está resolvido:** a conversão caseira é global, não por ingrediente. `xícara = 150 g`, `colher de sopa = 15 g`, `dente = 5 g`. Isso é aceitável para o cálculo atual de porções, mas para nutrição gera erro relevante em alguns casos:

| Ingrediente | Conversão atual | Valor real aproximado | Efeito |
|---|---|---|---|
| Leite, 1 xícara | 150 g | ~240 g | subestima ~37% |
| Farinha de aveia, 1 xícara | 150 g | ~80–90 g | superestima ~70% |
| Arroz branco, 1 xícara | 150 g | ~180 g | subestima ~17% |
| Azeite, 1 colher de sopa | 15 g | ~13–14 g | erro pequeno |
| Sal, 1 colher de sopa | 15 g | ~18 g | erro pequeno, mas sódio pesa |

São 14 receitas com `xícara` e 25 se contarmos `xícara` ou `colher`. Não é a maioria, mas é grande o suficiente para o número de kcal por porção ficar visivelmente errado em panqueca, estrogonofe, arroz e frango empanado.

**Isso não é argumento contra estimativa; é argumento a favor de unidades caseiras.** Quem cozinha pensa em xícara, colher e unidade — e o schema já aceita essas unidades. O que falta é a constante certa por ingrediente: se a receita diz "1 xícara de leite", a estimativa deve usar ~240 g, não 150 g. O mesmo vale para exibir `1 xícara (240 g)` no cardápio e no print.

---

## 3. Decisões que precisam ser tomadas

1. **Base do arquivo:** **TACO curada + citação** (recomendo, pelo encaixe com comida brasileira e por ser estimativa), TBCA com autorização, ou USDA. A TACO não tem licença aberta, mas extrair 81 valores e citar é diferente de copiar a tabela; se o repo for comercial, pedir autorização ou usar USDA.
2. **Medidas caseiras:** manter a conversão global (entrega rápida, números herdados) ou corrigir por ingrediente antes (mais preciso, mas **muda `W` e `porcoes` das 14 receitas com `xícara`**, além de `colher`, e exige `calculo_versao` novo). Recomendo corrigir em PR separado, com diff visível.
3. **Unidades caseiras como cidadãs de primeira classe:** exibir `1 xícara (240 g)` / `1 colher (15 g)` e permitir receita autorada em xícara/colher; a conversão interna continua em gramas. Isso é independente da nutrição e melhora a UX de quem cozinha.
4. **Escopo de nutrientes:** mínimo (kcal, proteína, carboidrato, gordura) ou operacional (acrescentar fibra e sódio). Recomendo os 6; micronutrientes ficam para depois.
5. **Onde mostrar:** sempre visível e discreto, ou atrás de um chip "Nutrição". Recomendo resumo no inspetor + linha por receita, com o detalhe no print.

---

## 4. Arquitetura proposta

Sem build step obrigatório, sem API, sem IA:

```
static/
  nutrition-data.js     # base gerada, carregada por <script> (funciona em file://)
  menu-core.js          # + funções puras de nutrição
  app.css               # + estilos do resumo
  print-render.js       # + seção "Resumo nutricional"
scripts/
  build_nutrition.py    # TACO/USDA + mapa -> nutrition-data.js (offline)
  validate_nutrition.py # cobertura, faixas, consistência energética
  nutrition_map.csv     # nome canônico -> fonte + parte_comestivel + nota
tests-js/
  nutrition.test.js
```

**Por que `nutrition-data.js` e não `nutrition.json`:** `index.html` é aberto direto no navegador (`file://`); `fetch` de JSON local falha por CORS. Um arquivo JS com `window.FOOD_MENU_NUTRITION = {...}` (e guarda `module.exports` para os testes) funciona nos dois modos e continua cacheável.

### Schema da base (valores ilustrativos)

```js
{
  versao: 1,
  base: "TACO 4ª ed. (NEPA/Unicamp, 2011) + USDA FDC para lacunas",
  atualizado_em: "2026-12-11",
  alimentos: {
    "peito de frango": {
      nome: "Peito de frango",
      por_100g: {
        kcal: 119,
        proteina_g: 21.5,
        carboidrato_g: 0,
        gordura_g: 2.5,
        fibra_g: 0,
        sodio_mg: 45
      },
      parte_comestivel: 1.0,   // opcional; padrão 1
      medida_caseira: { xicara_g: null, colher_sopa_g: null, un_g: 150 },
      fonte: "TACO 4ª ed. (2011), Frango, peito, sem pele, cru"
    }
  }
}
```

- Chave = nome normalizado (sem acento, minúsculo), igual ao `normKey` do `menu-core`.
- `parte_comestivel` só para itens com casca/semente/osso relevantes (banana, laranja, limão, brócolis, couve-flor, abóbora, batata). Padrão `1.0`.
- `medida_caseira` é opcional e serve para **exibir** `1 xícara (240 g)` e para a futura correção de `W`; não substitui a quantidade da receita.
- Toda entrada tem `fonte`; entrada sem fonte confiável não entra.
- O arquivo é **gerado** por `build_nutrition.py` a partir de uma transcrição curada da TACO + `nutrition_map.csv` (e USDA só nas lacunas); o mapa é o artefato revisável no PR.

---

## 5. Cálculo

```
g_ingrediente = unitToGrams(unidade, qtd, nome) × parte_comestivel
N_receita     = Σ (g_ingrediente / 100) × N_por_100g
escala        = (gramas_por_refeicao × k) / W
N_servido     = N_receita × escala
N_por_porcao  = N_receita / porcoes
N_por_100g    = N_receita / W × 100
N_pessoa      = Σ N_servido das refeições da pessoa
```

- `W` = `totalCookedGrams` (peso cozido), já existente.
- `porcoes` = rendimento da receita (não `porcoes_geradas`, que é a fração servida).
- **"a gosto", `qtd = 0` e quantidade textual não entram** — o resultado é um piso, não um valor completo.
- **Ingrediente sem entrada na base não vira zero silencioso**: retorna `null` + aviso `"sem dados de nutrição para X"`, e a UI mostra "estimativa parcial".
- **Óleo de fritura** entra integralmente (limite superior). Se quisermos refinamento, um campo opcional `fator_absorcao` por ingrediente, documentado.
- **Sal "a gosto"** não entra; o sódio fica subestimado. Mostrar a ressalva no print.
- **Arredondamento:** kcal inteiro; macros 1 casa; exibição com `≈`; soma feita em precisão cheia e arredondada só na apresentação.

### Compatibilidade v1/v2

`normalizeCardapio` já resolve o formato. Para cardápios antigos sem `escala`, derivar:
`escala = porcoes_geradas / porcoes` ou `(gramas_por_refeicao × k) / W`. Se nenhum existir, não mostrar nutrição (não inventar).

---

## 6. Onde mostrar

**App (denso, sem criar passo novo):**
- Inspetor da refeição: uma linha `≈ 620 kcal · P 38 g · C 55 g · G 18 g` abaixo do nome.
- Cada receita no inspetor: `≈ 210 kcal` alinhado à direita.
- Trilho, cabeçalho de cada pessoa: `≈ 1.850 kcal` (soma das refeições dela).
- Mobile: a mesma linha no acordeão da refeição; nada de novo painel.
- Sem cor como único significado; sem `%VD` (evita alegação nutricional e a RDC 429); rótulo "estimativa".

**Print/PDF:**
- Nova seção **"Resumo nutricional (estimativa)"** depois de "Guia de Montagem".
- Tabela compacta por pessoa: `kcal | proteína | carboidrato | gordura | fibra | sódio`.
- Uma linha por refeição com kcal, ou só o total por pessoa + detalhe por refeição em segunda tabela. Recomendo total por pessoa + kcal por refeição para não estourar página.
- Nota de rodapé: fonte, data da base, "não inclui itens 'a gosto'", "valores aproximados".
- `break-inside: avoid` na tabela; sem cor de fundo pesada; preto no branco.

---

## 7. Validação, testes e CI

**`validate_nutrition.py` (novo, roda no `ci.yml`):**
- 100% dos nomes usados em `recipes/` têm entrada (ou estão numa lista explícita `ignorar`, ex. "Temperos a gosto").
- Faixas plausíveis: kcal 0–900/100 g; macros 0–100 g; soma dos macros compatível com kcal (4/4/9, tolerância 20%).
- `parte_comestivel` entre 0 e 1; `fonte` presente em toda entrada; chaves sem duplicata.
- Nenhuma entrada fora do schema.

**`tests-js/nutrition.test.js`:**
- Fixture com 100 g de frango + 100 g de arroz → totais exatos.
- `escala` 0,5; `k = 2`; `a gosto` ignorado; quantidade textual ignorada.
- Ingrediente desconhecido → `null`, não zero.
- Soma por pessoa e por refeição; arredondamento half-up.
- Cardápio v1/v2 normalizado.

**Paridade:** manter o cálculo em JS (fonte única, usada por tela e print). O Python valida **dados**, não recalcula, para não duplicar regra. Se quisermos paridade numérica, gerar um fixture de totais no Node e compará-lo no Python.

**Playwright:** 390×844 e 1280×800, zero overflow, console limpo, reduced motion, foco visível; conferir que a linha de nutrição não empurra a linha de 36 px no desktop.

---

## 8. Riscos e limites

| Risco | Mitigação |
|---|---|
| Valor de tabela ≠ prato real (corte, marca, preparo) | Mapa explícito `nutrition_map.csv` com nota por item; TACO para o brasileiro, USDA para lacunas; revisão humana |
| `xícara`/`colher` globais distorcem kcal | Corrigir medidas caseiras por ingrediente em PR próprio, com `calculo_versao` novo e diff de porções |
| TACO de 2011 e sem licença aberta | Citar a fonte; conferir sódio/industrializados; pedir autorização se o repo for comercial |
| "a gosto" e sal subestimam sódio | UI/print dizem "estimativa"; não prometer valor fechado |
| Óleo de fritura conta tudo | Documentar como limite superior; opcional `fator_absorcao` |
| Base desatualizada | `atualizado_em` + script de rebuild; CI valida schema, não a versão |
| Nome de receita muda e quebra o mapa | Validador de cobertura no CI |
| Licença da TACO/TBCA | Subconjunto curado com citação ou autorização; não copiar a tabela inteira |
| Aparência de conselho nutricional | Sem `%VD`, sem "alto em", sem alegação de saúde; só números e fonte |
| Falsa precisão | `≈`, inteiro em kcal, 1 casa em macros, arredondamento só na exibição |

---

## 9. Plano por fases

| Fase | Entrega | Status |
|---|---|---|
| 0 | Base `nutrition/alimentos.json` (80 alimentos + 2 ignorados), `scripts/nutrition_store.py`, `validate_nutrition.py`, `nutrition_add.py`, `nutrition_fill_opencode.py`, testes e passo no CI/`nova-receita` | ✅ feito |
| 1 | Funções puras no `menu-core` + `static/nutrition-data.js` + testes JS (TDD) | ✅ feito |
| 2 | Resumo no inspetor/trilho/mobile + linha por receita | ✅ feito |
| 3 | Seção no print + Playwright + docs (`DESIGN.md`, `PRODUCT.md`) | pendente |
| 4 (opcional) | Corrigir medidas caseiras por ingrediente, recalibrar `porcoes`, `calculo_versao` novo | pendente |

Total realista: **2–3 dias** para a nutrição com a conversão atual; **+1 dia** para corrigir as medidas caseiras.

As fases 0–2 foram entregues: base versionada com cobertura de 100% dos nomes em `recipes/`, preenchimento automático no cadastro (`nova-receita.yml`), cálculo puro no `menu-core` e exibição da estimativa no planejador. Ver `nutrition/README.md`.

---

## 10. Recomendação

1. **TACO 4ª ed.** como fonte primária dos ingredientes, num **subconjunto curado com citação** (não a tabela inteira), reproduzido conforme a permissão do PDF oficial.
2. **USDA FoodData Central** só para o que a TACO não cobre (coco aminos, creme de ricota, seleta, macarrão pene, chimichurri), com `fonte` por entrada.
3. **Medidas caseiras por ingrediente** (TACO/IBGE) na mesma leva ou em PR imediatamente seguinte, porque é o que mais aproxima a estimativa da cozinha real — e o que permite exibir `1 xícara (240 g)`.
4. **6 nutrientes** (kcal, proteína, carboidrato, gordura, fibra, sódio); micronutrientes depois.
5. **Sem `%VD` e sem alegação de saúde**; sempre "estimativa" e a data da base.
6. **Validador de cobertura no CI** desde o primeiro PR, para o mapa não apodrecer.

O maior ganho virá menos da tabela em si e mais de **corrigir a conversão caseira**: com `xícara` de 150 g para leite e farinha, a nutrição herda um erro que nenhuma tabela de composição resolve. Para estimativa, isso importa mais que a diferença TACO × USDA.
