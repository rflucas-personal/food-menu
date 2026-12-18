# Base de nutrição estimada

`nutrition/alimentos.json` guarda a composição aproximada, **por 100 g de parte comestível**, dos ingredientes usados em `recipes/`. Serve para mostrar uma **estimativa** de kcal e macros no cardápio e no print — não é rótulo, prescrição ou alegação de saúde.

## Fontes e licença

| Fonte | Uso | Licença |
|---|---|---|
| **TACO 4ª ed.** (NEPA/Unicamp, 2011) | Fonte primária dos alimentos brasileiros | O PDF oficial diz: *“É permitida a reprodução parcial ou total desta obra, desde que citada a fonte.”* |
| **USDA FoodData Central — SR Legacy** (2018-04) | Fallback para o que a TACO não cobre (quinoa, tilápia, especiarias etc.) | Obra do governo dos EUA, tradicionalmente em domínio público. |
| **Rótulo comercial / composição conhecida** | Casos pontuais (coco aminos, água) | Marcados com `confianca: baixa` e `nota`. |

Cada entrada registra a fonte em `fonte` (`tabela`, `id`, `descricao`, `ano`) e um nível em `confianca` (`alta`, `media`, `baixa`). A citação da TACO fica em `fontes.TACO.licenca`.

## Schema

```json
{
  "versao": 1,
  "atualizado_em": "2026-12-15",
  "fontes": { "TACO": { "...": "..." }, "USDA FDC": { "...": "..." } },
  "alimentos": {
    "peito de frango": {
      "nome": "Peito de frango",
      "sinonimos": ["frango peito", "filé de peito de frango", "peito de frango sem pele"],
      "por_100g": {
        "kcal": 119.0,
        "proteina_g": 21.5,
        "carboidrato_g": 0.0,
        "gordura_g": 3.0,
        "fibra_g": 0.0,
        "sodio_mg": 56.0
      },
      "parte_comestivel": 1.0,
      "fonte": {
        "tabela": "TACO",
        "versao": "4",
        "ano": 2011,
        "id": 409,
        "descricao": "Frango, peito, sem pele, cru"
      },
      "confianca": "alta",
      "nota": "Sem pele, cru."
    }
  },
  "ignorados": {
    "temperos a gosto": "Composto sem composição definida; usado apenas como \"a gosto\"."
  }
}
```

- **Chave** = nome normalizado (minúsculo, sem acento, pontuação vira espaço), igual a `nutrition_store.norm_key`.
- **`sinonimos`** resolvem nomes diferentes para o mesmo ingrediente (“mandioquinha” → “batata baroa”, “mussarela” → “queijo muçarela”). Sinônimos não podem apontar para duas entradas.
- **`parte_comestivel`** é a fração aproveitável (banana 0,7; laranja 0,7; limão 0,6; tomate 0,95). Aplica-se **só à nutrição**; não altera `W`, `porcoes` nem o cardápio.
- **`ignorados`** só para compostos sem fonte única (ex.: “temperos a gosto”, “chimichurri”), nunca para esconder ingrediente sem pesquisa.

## Cálculo

O núcleo puro em Python está em `scripts/nutrition_store.py`:

```python
import nutrition_store as ns
data = ns.load()
entry = ns.resolve('Peito de frango', data)[2]
ns.nutrition_for_grams(entry, 200)
# {'kcal': 238.0, 'proteina_g': 43.0, ...}
```

No navegador/Node o cálculo espelhado fica em `static/menu-core.js`, alimentado por `static/nutrition-data.js` (gerado de `nutrition/alimentos.json` por `scripts/build_nutrition_js.py`; `--check` falha se divergir):

```js
const MC = require('./static/menu-core.js');
const DATA = require('./static/nutrition-data.js');
MC.nutritionForGrams(DATA.alimentos['peito de frango'], 200); // { kcal: 238, ... }
MC.resolveNutrition('mandioquinha', DATA);                      // { tipo: 'alimento', chave: 'batata baroa', ... }
MC.nutritionForIngredients([{ nome: 'Peito de frango', quantidade: [{ quantidade: 1, unidade_de_medida: 'kg' }] }], DATA);
MC.nutritionForRecipe(recipe, 0.5, DATA);                       // receita escalada por (g×k)/W
MC.nutritionForCardapio(cardapio, DATA);                        // { por_pessoa: [...], total, avisos }
```

Em `nutritionForCardapio`, `avisos` traz `{nome, motivo: 'desconhecido'|'ignorado', detalhe}`; desconhecidos nunca viram zero silencioso. `sem_estimativa` lista compostos ignorados usados com quantidade numérica.

A UI do planejador (`static/index.html` + `script.js`) carrega `static/nutrition-data.js` e exibe `Estimativa`, `≈ kcal` e macros (1 casa) no inspetor, na linha da refeição (trilho/mobile) e no acordeão, além de `Fora da estimativa` quando há ingrediente desconhecido ou ignorado. O `print.html` ainda não consome essas funções.

Regras:
- `a gosto`, quantidade `0`, texto ou valor inválido **não escalam** e ficam fora do total → a estimativa é um **limite inferior**.
- Ingrediente sem entrada retorna `null` + aviso; nunca vira zero silencioso.
- Sem `%VD`, sem meta calórica, sem alegação de saúde.

## Validação e cobertura

```bash
python3 scripts/validate_nutrition.py
```

O validador confere schema, faixas plausíveis, coerência energética (4/4/9 com tolerância), fonte/confiança, sinônimos duplicados e **cobertura de 100% dos nomes usados em `recipes/`**. Roda no `ci.yml`.

## Como adicionar um ingrediente

1. Pesquise na **TACO** (fonte primária). Se não houver entrada adequada, use **USDA FDC** (genérico, não “Branded” quando possível).
2. Monte a entrada e valide:

```bash
python3 scripts/nutrition_add.py --json '{
  "nome": "Quinoa",
  "sinonimos": ["quinoa em grãos"],
  "por_100g": {"kcal": 368, "proteina_g": 14.12, "carboidrato_g": 64.16, "gordura_g": 6.07, "fibra_g": 7.0, "sodio_mg": 5},
  "parte_comestivel": 1.0,
  "fonte": {"tabela": "USDA FDC", "id": 168874, "descricao": "Quinoa, uncooked"},
  "confianca": "alta"
}' --dry-run
```

3. Rode `python3 scripts/validate_nutrition.py` e confira a cobertura.

### No cadastro automático de receita

`scripts/nutrition_fill_opencode.py` roda no `nova-receita.yml` depois de salvar a receita:

1. compara os ingredientes da receita com a base;
2. se faltar algum, baixa a TACO estruturada, monta candidatos e chama `opencode run` com a lista;
3. para TACO, o agente escolhe o `id` e o script **copia os valores da tabela** (sem número inventado);
4. para USDA/manual, o agente envia os valores e a fonte;
5. valida, mescla, grava e recheca a cobertura.

Sem ingrediente novo, não chama o modelo. Se a cobertura continuar incompleta, a etapa falha e a issue/PR recebe o aviso.

## Limitações conhecidas

- **Medidas caseiras** (`xícara`, `colher`) ainda usam a conversão global (`xícara = 150 g`). A correção por ingrediente é uma mudança separada, com novo `calculo_versao`, porque altera `W` e `porcoes`.
- **TACO 2011**: boa para alimentos básicos; sódio/industrializados podem estar defasados.
- **Cortes e marcas** variam; `nota` e `confianca` sinalizam aproximações.
- **Micronutrientes** (vitaminas, minerais além do sódio) ficam para depois.
- **`parte_comestivel`** só está preenchida para frutas com casca e tomate; os demais usam 1,0.
