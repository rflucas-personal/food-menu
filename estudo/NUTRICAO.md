# Nutrição estimada — estudo de viabilidade

## Resposta curta

Sim, existe base confiável e o encaixe é bom: o projeto tem **81 nomes canônicos** de ingredientes (após a unificação), **230 linhas com quantidade numérica** e **100% delas já convertem para gramas** pelo `MenuCore.unitToGrams` / `portion_calculator.py`. Um arquivo único de ~81 entradas por 100 g cabe no repositório (~20–30 KB), não exige API, não exige IA no cliente e mantém o cálculo determinístico.

O ponto de atenção não é o cálculo: é **licença da fonte** e **qualidade da conversão caseira** (`xícara`, `colher`, `un`). A recomendação é usar **USDA FoodData Central** como base redistribuível, **TBCA/TACO apenas como conferência** (as licenças não permitem redistribuir a tabela) e corrigir/versionar as medidas caseiras antes de prometer precisão.

---

## 1. Fontes: o que dá para usar de verdade

| Fonte | Cobertura | Licença / reuso | Encaixe |
|---|---|---|---|
| **USDA FoodData Central** (Foundation Foods + SR Legacy) | Milhares de alimentos genéricos, valores por 100 g, `fdc_id` estável, CSV/JSON para download | Obra do governo dos EUA, tradicionalmente **domínio público** (17 U.S.C. §105); a USDA publica para reuso. Evitar `Branded Foods` se a ideia é só dado público | **Base recomendada** para o arquivo do repo |
| **TBCA 7.3** (USP / FoRC) | 5.700+ alimentos, 4.000+ preparações, ótima cobertura brasileira | O site diz: **não é permitida reprodução total ou parcial**, nem comercialização; citação obrigatória; uso comercial exige contato. Citação dispensada quando o dado é usado para calcular informação nutricional | **Melhor referência brasileira**, mas **não redistribuível** como está. Usar para conferir ou pedir autorização |
| **TACO 4ª ed.** (NEPA/Unicamp, 2011) | 597 alimentos brasileiros | Obra publicada (livro/PDF), sem licença aberta explícita | Clássica e citável, mas mesmo cuidado da TBCA |
| **IBGE — POF, Tabela de medidas referidas** | Pesos de medidas caseiras (xícara, colher, unidade) para alimentos consumidos no Brasil | Dado público do IBGE, com atribuição | **Complemento ideal** para `xícara`/`colher`/`un` |
| **ANSES Ciqual** (França) | ~3.000 alimentos | Licença aberta do governo francês, com atribuição | Alternativa/conferência para itens europeus |
| **Open Food Facts** | Produtos industrializados por código de barras | ODbL + DbCL (share-alike; atribuição no app) | Não serve para ingrediente genérico; útil só para produto de marca |
| **FAO/INFOODS** | Tabelas globais | Licença varia por tabela | Fallback para itens sem cobertura |
| **FooDB** | Compostos químicos | CC BY-NC | **Evitar** (não comercial) |
| **Nutritionix / Edamam** | API | Proprietária; termos restringem redistribuição local | **Evitar** para arquivo versionado |

**Conclusão de licença:** para um repositório público no GitHub Pages, o caminho limpo é **USDA FDC** com `fonte` + `fdc_id` por entrada. Valores da TBCA/TACO podem ser usados como *conferência* interna; se você quiser os valores brasileiros exatos no arquivo, o certo é **pedir autorização** aos coordenadores da TBCA (o próprio site indica contato para uso comercial/reprodução).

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

---

## 3. Decisões que precisam ser tomadas

1. **Base do arquivo:** USDA (rápido, redistribuível) ou TBCA com autorização (brasileiro, mais lento). Recomendo USDA agora; TBCA como conferência.
2. **Medidas caseiras:** manter a conversão global (entrega rápida, números herdados) ou corrigir por ingrediente antes (mais preciso, mas **muda `W` e `porcoes` das 14 receitas com `xícara`**, além de `colher`, e exige `calculo_versao` novo). Recomendo corrigir em PR separado, com diff visível.
3. **Escopo de nutrientes:** mínimo (kcal, proteína, carboidrato, gordura) ou operacional (acrescentar fibra e sódio). Recomendo os 6; micronutrientes ficam para depois.
4. **Onde mostrar:** sempre visível e discreto, ou atrás de um chip "Nutrição". Recomendo resumo no inspetor + linha por receita, com o detalhe no print.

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
  build_nutrition.py    # USDA CSV + mapa -> nutrition-data.js (offline)
  validate_nutrition.py # cobertura, faixas, consistência energética
  nutrition_map.csv     # nome canônico -> fdc_id + parte_comestivel + nota
tests-js/
  nutrition.test.js
```

**Por que `nutrition-data.js` e não `nutrition.json`:** `index.html` é aberto direto no navegador (`file://`); `fetch` de JSON local falha por CORS. Um arquivo JS com `window.FOOD_MENU_NUTRITION = {...}` (e guarda `module.exports` para os testes) funciona nos dois modos e continua cacheável.

### Schema da base

```js
{
  versao: 1,
  base: "USDA FoodData Central (Foundation Foods + SR Legacy)",
  atualizado_em: "2026-12-11",
  alimentos: {
    "peito de frango": {
      nome: "Peito de frango",
      por_100g: {
        kcal: 120,
        proteina_g: 22.5,
        carboidrato_g: 0,
        gordura_g: 2.6,
        fibra_g: 0,
        sodio_mg: 45
      },
      parte_comestivel: 1.0,   // opcional; padrão 1
      fdc_id: 171477,
      fonte: "USDA FDC 171477 — Chicken, breast, meat only, raw"
    }
  }
}
```

- Chave = nome normalizado (sem acento, minúsculo), igual ao `normKey` do `menu-core`.
- `parte_comestivel` só para itens com casca/semente/osso relevantes (banana, laranja, limão, brócolis, couve-flor, abóbora, batata). Padrão `1.0`.
- Toda entrada tem `fonte`; entrada sem fonte confiável não entra.
- O arquivo é **gerado** por `build_nutrition.py` a partir de um CSV da USDA + `nutrition_map.csv`; o mapa é o artefato revisável no PR.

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
- `parte_comestivel` entre 0 e 1; `fdc_id`/`fonte` presentes; chaves sem duplicata.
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
| Valor USDA ≠ corte brasileiro (patinho, lagarto, alcatra, sobrecoxa) | Mapa explícito `nutrition_map.csv` com nota por item; revisão humana |
| `xícara`/`colher` globais distorcem kcal | Corrigir medidas caseiras por ingrediente em PR próprio, com `calculo_versao` novo e diff de porções |
| "a gosto" e sal subestimam sódio | UI/print dizem "estimativa"; não prometer valor fechado |
| Óleo de fritura conta tudo | Documentar como limite superior; opcional `fator_absorcao` |
| Base desatualizada | `atualizado_em` + script de rebuild; CI valida schema, não a versão |
| Nome de receita muda e quebra o mapa | Validador de cobertura no CI |
| Licença da TBCA/TACO | Não redistribuir; usar USDA como base ou pedir autorização |
| Aparência de conselho nutricional | Sem `%VD`, sem "alto em", sem alegação de saúde; só números e fonte |
| Falsa precisão | `≈`, inteiro em kcal, 1 casa em macros, arredondamento só na exibição |

---

## 9. Plano por fases

| Fase | Entrega | Esforço |
|---|---|---|
| 0 | Escolher base e escopo; montar `nutrition_map.csv` com os 81 nomes; gerar `nutrition-data.js`; `validate_nutrition.py` | 1 dia (curadoria é o grosso) |
| 1 | Funções puras no `menu-core` + testes JS (TDD) | 0,5 dia |
| 2 | Resumo no inspetor/trilho/mobile + linha por receita | 0,5–1 dia |
| 3 | Seção no print + Playwright + docs (`DESIGN.md`, `AGENTS.md`, `PRODUCT.md`) | 0,5–1 dia |
| 4 (opcional) | Corrigir medidas caseiras por ingrediente, recalibrar `porcoes`, `calculo_versao` novo | 1 dia + revisão de diff |

Total realista: **2–3 dias** para a nutrição com a conversão atual; **+1 dia** para corrigir as medidas caseiras.

**Primeiro PR sugerido (pequeno e verificável):** apenas a base + validador + testes, sem UI. Assim dá para revisar os 81 valores e as fontes antes de qualquer número aparecer na tela.

---

## 10. Recomendação

1. **USDA FoodData Central** como base versionada (Foundation + SR Legacy), com `fdc_id` e `fonte` por entrada.
2. **TBCA 7.3** como conferência dos itens brasileiros; se você quiser os valores dela no repo, pedir autorização por escrito.
3. **IBGE POF / medidas referidas** para os pesos de `xícara`, `colher` e `un` — mas aplicar numa segunda etapa, porque mexe em `W` e `porcoes`.
4. **6 nutrientes** (kcal, proteína, carboidrato, gordura, fibra, sódio); micronutrientes depois.
5. **Sem `%VD` e sem alegação de saúde**; sempre "estimativa" e a data da base.
6. **Validador de cobertura no CI** desde o primeiro PR, para o mapa não apodrecer.

O maior ganho virá menos da tabela em si e mais de **corrigir a conversão caseira**: com `xícara` de 150 g para leite e farinha, a nutrição herda um erro que nenhuma tabela de composição resolve.
