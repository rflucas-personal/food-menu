#!/usr/bin/env python3
"""
Módulo de cálculo de peso cru/cozido e porções recomendadas.

Regras nutricionais do sistema:
- Proteína: ~150g por porção (peso cozido)
- Acompanhamento: ~150g por porção (peso cozido)
- Complemento: ~120g por porção (peso cozido)

Fatores de rendimento (cru → cozido):
- Grãos/cereais (arroz, quinoa, lentilha, grão-de-bico, feijão): x2.5
- Carnes, aves e peixes: x0.7 (perda média de 30% de água)
- Legumes cozidos/assados: x0.8 (perda média de 20%)
- Ovos, molhos e purês: x1.0
"""

import math
import re
import unicodedata

# Versão da heurística de peso/porção. Quando muda, `fix_portions.py` recalibra
# as receitas cujo `calculo_versao` está desatualizado.
CALC_VERSION = 1

GRAMS_PER_PORTION = {
    'proteina': 150,
    'acompanhamento': 150,
    'complemento': 120,
}

def slugify(value: str) -> str:
    """Converte título em slug seguro para nome de arquivo (ex: 'Frango Xadrez' -> 'frango-xadrez')."""
    value = str(value)
    value = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode('ascii')
    value = re.sub(r'[^\w\s-]', '', value.lower())
    return re.sub(r'[-\s]+', '-', value).strip('-_')

def get_cooking_factor(nome_ingrediente: str) -> float:
    """Retorna o multiplicador cru→cozido para um ingrediente."""
    nome = (nome_ingrediente or '').lower()
    
    # Grãos e cereais (expandem muito ao cozinhar)
    if any(w in nome for w in [
        'arroz', 'quinoa', 'lentilha', 'grão de bico', 'grão-de-bico',
        'grao de bico', 'feijão', 'feijao', 'macarrão', 'macarrao', 'pene', 'penne'
    ]):
        return 2.5
    
    # Carnes e peixes (perdem líquido)
    if any(w in nome for w in [
        'carne', 'frango', 'peito', 'sobrecoxa', 'coxa', 'filé', 'file',
        'lombo', 'pernil', 'lagarto', 'salmão', 'salmao', 'tilápia', 'tilapia',
        'peixe', 'hambúrguer', 'hamburguer', 'linguiça', 'linguica',
        'almôndega', 'almondega', 'patinho', 'alcatra', 'acém', 'acem'
    ]):
        return 0.7
    
    # Legumes e vegetais
    if any(w in nome for w in [
        'batata', 'mandioca', 'inhame', 'baroa', 'cenoura', 'abóbora',
        'abobora', 'abobrinha', 'berinjela', 'brócolis', 'brocolis',
        'couve-flor', 'couve flor', 'vagem', 'repolho', 'pimentão',
        'pimentao', 'cebola', 'tomate', 'legumes', 'ervilha',
        'banana-da-terra', 'banana da terra'
    ]):
        return 0.8
    
    # Ovos, temperos, azeite, queijo, molhos
    return 1.0

HERB_KEYWORDS = [
    'salsinha', 'hortelã', 'hortela', 'coentro', 'cebolinha', 'manjericão',
    'manjericao', 'alecrim', 'tomilho', 'orégano', 'oregano', 'estragão',
    'estragao', 'louro', 'ervas', 'erva-doce', 'erva doce',
]

DEFAULT_UNIT_WEIGHT = 120.0

# Regras ordenadas de peso CRU por unidade. Mantém a ordem histórica
# (primeira regra que casar vence) para não alterar o cálculo existente.
_UNIT_WEIGHT_RULES = [
    (HERB_KEYWORDS, 5.0),  # ervas: 1 "un" (ramo/folha) pesa pouco
    (['raspa'], 5.0),  # raspas de cítricos: só a casca
    (['filé', 'file', 'sobrecoxa', 'coxa', 'peito'], 150.0),
    (['ovo'], 60.0),
    (['hambúrguer', 'hamburguer'], 120.0),
    (['linguiça', 'linguica'], 100.0),
    (['salmão', 'salmao'], 150.0),
    (['tilápia', 'tilapia'], 120.0),
    (['repolho'], 1000.0),
    (['berinjela'], 300.0),
    (['abobrinha'], 250.0),
    (['abóbora', 'abobora'], 1500.0),
    (['batata', 'mandioca', 'inhame', 'baroa'], 200.0),
    (['banana'], 200.0),
    (['cebola'], 150.0),
    (['cenoura'], 150.0),
    (['tomate'], 150.0),
    (['pimentão', 'pimentao', 'pimentões', 'pimentoes'], 200.0),
    (['limão', 'limao', 'limões', 'limoes'], 60.0),
    (['laranja'], 200.0),
    (['alho-poró', 'alho poro'], 200.0),
    (['vagem'], 200.0),
    (['brócolis', 'brocolis'], 400.0),
    (['couve-flor', 'couve flor'], 500.0),
    (['queijo', 'muçarela', 'mussarela'], 30.0),
]

UN_UNITS = ('un', 'unidade', 'unidades', 'unid')


def is_herb(nome: str) -> bool:
    """True quando o ingrediente é erva/tempero fresco (peso por unidade pequeno)."""
    nome_lower = (nome or '').lower()
    return any(w in nome_lower for w in HERB_KEYWORDS)


def estimate_unit_weight_info(nome: str) -> tuple[float, bool]:
    """Estima o peso CRU de 1 unidade. Retorna (gramas, peso_específico_conhecido)."""
    nome_lower = (nome or '').lower()
    for words, weight in _UNIT_WEIGHT_RULES:
        if any(w in nome_lower for w in words):
            return weight, True
    return DEFAULT_UNIT_WEIGHT, False


def estimate_unit_weight(nome: str) -> float:
    """Estima o peso CRU de 1 unidade de um ingrediente."""
    return estimate_unit_weight_info(nome)[0]

def parse_unit_to_grams(unidade_raw: str, quantidade: float, nome_ingrediente: str) -> tuple[float, bool]:
    """Converte unidade de medida para gramas em peso CRU. Retorna (gramas, reconhecido)."""
    unidade = (unidade_raw or '').strip().lower()
    
    if unidade in ('a gosto', 'q.b.', 'pitada a gosto') or quantidade == 0:
        return 0.0, True
    
    # Começa explicitamente com kg (ex: "kg (10 filés)", "kg")
    if unidade.startswith('kg'):
        return quantidade * 1000.0, True

    # Começa explicitamente com g
    if re.match(r'^g\b', unidade):
        return quantidade * 1.0, True

    # Extrair gramas no formato "(400 g)" ou "400g"
    g_match = re.search(r'(\d+[\.,]?\d*)\s*g\b', unidade)
    if g_match:
        grams_from_label = float(g_match.group(1).replace(',', '.'))
        return quantidade * grams_from_label, True

    # Extrair kg no formato "(1.5 kg)"
    kg_match = re.search(r'(\d+[\.,]?\d*)\s*kg\b', unidade)
    if kg_match:
        kg_from_label = float(kg_match.group(1).replace(',', '.'))
        return quantidade * kg_from_label * 1000.0, True

    # Normalizações
    unidade_norm = unidade
    unidade_norm = re.sub(r'\b(rasa|rasas|cheia|cheias)\b', '', unidade_norm).strip()
    unidade_norm = re.sub(r'^colheres?\b', 'colher', unidade_norm)
    if unidade_norm == 'colher':
        unidade_norm = 'colher de sopa'
    if 'e meia' in unidade_norm or 'e meio' in unidade_norm:
        unidade_norm = re.sub(r'\s+e\s+mei[ao]', '', unidade_norm)
        quantidade = quantidade * 1.5

    UNIT_MAP = {
        'kg': 1000.0, 'g': 1.0, 'ml': 1.0, 'l': 1000.0, 'litro': 1000.0, 'litros': 1000.0,
        'xícara': 150.0, 'xícaras': 150.0, 'xicara': 150.0, 'xicaras': 150.0,
        'colher de sopa': 15.0, 'colher de chá': 5.0, 'colher de sobremesa': 10.0,
        'dente': 5.0, 'dentes': 5.0, 'ramo': 5.0, 'ramos': 5.0,
        'folha': 3.0, 'folhas': 3.0, 'lata': 400.0, 'latas': 400.0,
        'pacote': 500.0, 'pacotes': 500.0, 'sachê': 50.0, 'sachês': 50.0,
        'pitada': 1.0, 'pitadas': 1.0, 'maço': 150.0, 'maços': 150.0,
        'caixa': 200.0, 'caixas': 200.0, 'fatia': 30.0, 'fatias': 30.0,
        'pote': 170.0, 'potes': 170.0,
    }

    if unidade_norm in UNIT_MAP:
        return quantidade * UNIT_MAP[unidade_norm], True

    if unidade_norm in UN_UNITS:
        peso, conhecido = estimate_unit_weight_info(nome_ingrediente)
        return quantidade * peso, conhecido

    return 0.0, False

def _parse_declared_portions(recipe: dict) -> int | None:
    """Lê `rendimento_declarado.porcoes` (rendimento explícito da fonte), se válido."""
    declared = recipe.get('rendimento_declarado')
    if not isinstance(declared, dict):
        return None
    value = declared.get('porcoes')
    if isinstance(value, int) and not isinstance(value, bool) and value > 0:
        return value
    return None


def _round_half_up(value: float) -> int:
    """Arredondamento meio-para-cima (evita o banker's rounding do `round()`)."""
    return int(math.floor(value + 0.5))


def calculate_recipe_portions(recipe: dict) -> tuple[int, float, list[str]]:
    """
    Calcula as porções recomendadas para uma receita com base no peso cozido estimado.
    Retorna (porções_sugeridas, peso_cozido_total, alertas).

    `rendimento_declarado` (ex.: "Serve: 6 porções" copiado da fonte) tem
    precedência quando é compatível com o cálculo por peso (0,5x..2x); caso
    contrário é ignorado com alerta. `porcoes` do formulário/issue NÃO é usado.
    """
    tipo = recipe.get('tipo', 'proteina').lower()
    grams_per_portion = GRAMS_PER_PORTION.get(tipo, 150)

    total_cooked = 0.0
    alerts = []
    cooked_by_ingredient = []

    for ing in recipe.get('ingredientes', []):
        nome = ing.get('nome', '')
        factor = get_cooking_factor(nome)
        cooked_ing = 0.0

        for q in ing.get('quantidade', []):
            qtd = q.get('quantidade', 0)
            unidade = q.get('unidade_de_medida', '')

            if not isinstance(qtd, (int, float)) or isinstance(qtd, bool) or qtd == 0:
                continue

            raw_g, recognized = parse_unit_to_grams(unidade, qtd, nome)
            cooked_g = raw_g * factor
            total_cooked += cooked_g
            cooked_ing += cooked_g

            if not recognized:
                unidade_norm = (unidade or '').strip().lower()
                if unidade_norm in UN_UNITS:
                    alerts.append(
                        f"Peso padrão de {DEFAULT_UNIT_WEIGHT:.0f} g assumido para '{nome}' "
                        f"(unidade '{unidade}'); confira a medida"
                    )
                else:
                    alerts.append(f"Unidade não padronizada '{unidade}' em '{nome}'")

        if cooked_ing > 0:
            cooked_by_ingredient.append((nome, cooked_ing))

    if total_cooked <= 0:
        declared = _parse_declared_portions(recipe)
        if declared:
            return declared, 0.0, alerts
        alerts.append("Nenhum peso calculável a partir dos ingredientes; porções fixadas em 1.")
        return 1, 0.0, alerts

    for nome, cooked_ing in cooked_by_ingredient:
        share = cooked_ing / total_cooked
        if share > 0.2 and is_herb(nome):
            alerts.append(
                f"'{nome}' responde por {share:.0%} do peso cozido; "
                "confira a unidade (possível erro de medida)"
            )

    calculated = max(1, _round_half_up(total_cooked / grams_per_portion))
    result = calculated

    declared = _parse_declared_portions(recipe)
    if declared:
        if 0.5 * calculated <= declared <= 2 * calculated:
            if declared != calculated:
                alerts.append(
                    f"Rendimento declarado na fonte ({declared}) prevalece sobre "
                    f"o cálculo por peso ({calculated})"
                )
            result = declared
        else:
            alerts.append(
                f"Rendimento declarado ({declared}) ignorado: diverge do cálculo por peso ({calculated})"
            )

    grams_per_final_portion = total_cooked / result
    if result > 1 and not 80 <= grams_per_final_portion <= 250:
        alerts.append(
            f"~{grams_per_final_portion:.0f} g por porção fora da faixa usual (80–250 g); "
            "confira as unidades dos ingredientes"
        )

    return result, total_cooked, alerts

def gramas_por_porcao(recipe: dict) -> float:
    """
    Gramas por porção ("X g por porção", peso cozido). Cadeia de fallback:
    `gramas_por_porcao` persistido > `peso_cozido_total_g`/porcoes > total_cozido/porcoes > GRAMS_PER_PORTION[tipo].
    Espelha static/menu-core.js `gramasPorPorcao`.
    """
    persisted = recipe.get('gramas_por_porcao')
    if isinstance(persisted, (int, float)) and persisted > 0:
        return round(float(persisted), 2)

    porcoes = recipe.get('porcoes', 1)
    if not isinstance(porcoes, (int, float)) or porcoes <= 0:
        porcoes = 1

    peso_total = recipe.get('peso_cozido_total_g')
    if isinstance(peso_total, (int, float)) and peso_total > 0:
        return round(peso_total / porcoes, 2)

    _, total_cooked, _ = calculate_recipe_portions(recipe)
    if total_cooked > 0:
        return round(total_cooked / porcoes, 2)

    tipo = recipe.get('tipo', 'proteina').lower()
    return GRAMS_PER_PORTION.get(tipo, GRAMS_PER_PORTION['proteina'])
