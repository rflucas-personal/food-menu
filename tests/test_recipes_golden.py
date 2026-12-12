#!/usr/bin/env python3
"""Golden test: toda receita em `recipes/` deve ter calibração persistida e atual.

Se a heurística de `portion_calculator.py` mudar, rode `python3 scripts/fix_portions.py`
e atualize os arquivos no mesmo commit — o CI avisa aqui.
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from portion_calculator import CALC_VERSION, calculate_recipe_portions  # noqa: E402


class RecipesGoldenTest(unittest.TestCase):
    def test_todas_as_receitas_calibradas_e_na_versao_atual(self):
        arquivos = sorted((ROOT / "recipes").glob("*.json"))
        self.assertGreater(len(arquivos), 0)
        problemas = []
        for path in arquivos:
            recipe = json.loads(path.read_text(encoding="utf-8"))
            porcoes, peso, _ = calculate_recipe_portions(recipe)
            if recipe.get("porcoes") != porcoes:
                problemas.append(f"{path.name}: porcoes={recipe.get('porcoes')} != {porcoes}")
            if recipe.get("calculo_versao") != CALC_VERSION:
                problemas.append(f"{path.name}: calculo_versao={recipe.get('calculo_versao')} != {CALC_VERSION}")
            if peso > 0:
                if abs(float(recipe.get("peso_cozido_total_g", -1)) - round(peso, 2)) > 0.01:
                    problemas.append(f"{path.name}: peso_cozido_total_g desatualizado")
                gpp = round(peso / porcoes, 2)
                if abs(float(recipe.get("gramas_por_porcao", -1)) - gpp) > 0.01:
                    problemas.append(f"{path.name}: gramas_por_porcao desatualizado")
        self.assertEqual([], problemas, "\n".join(problemas))


if __name__ == "__main__":
    unittest.main()
