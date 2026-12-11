#!/usr/bin/env python3
"""TDD: gramas_por_porcao + campos opcionais peso_cozido_total_g/gramas_por_porcao + validação aditiva."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS))

from portion_calculator import calculate_recipe_portions, gramas_por_porcao, GRAMS_PER_PORTION  # noqa: E402


def _recipe(tipo="acompanhamento", porcoes=12, qtd=700.0):
    return {
        "titulo": "Arroz Teste",
        "tipo": tipo,
        "tags": [],
        "porcoes": porcoes,
        "ingredientes": [
            {"nome": "Arroz branco", "quantidade": [{"quantidade": qtd, "unidade_de_medida": "g"}]},
            {"nome": "Sal", "quantidade": [{"quantidade": 0, "unidade_de_medida": "a gosto"}]},
        ],
        "modo_de_preparo": ["Cozinhar."],
    }


class GramasPorPorcaoTest(unittest.TestCase):
    def test_gramas_por_porcao_total_cozido_dividido_por_porcoes(self):
        # arroz 700g*2.5=1750 cozido / 12 porções = 145.83
        self.assertEqual(145.83, gramas_por_porcao(_recipe()))

    def test_gramas_por_porcao_persistido_tem_prioridade(self):
        r = _recipe()
        r["gramas_por_porcao"] = 999
        self.assertEqual(999, gramas_por_porcao(r))

    def test_peso_cozido_total_persistido(self):
        r = _recipe()
        r["peso_cozido_total_g"] = 2400
        self.assertEqual(200, gramas_por_porcao(r))  # 2400/12

    def test_fallback_por_tipo_quando_sem_peso(self):
        r = {"titulo": "X", "tipo": "proteina", "porcoes": 4, "ingredientes": [], "modo_de_preparo": ["x"]}
        self.assertEqual(GRAMS_PER_PORTION["proteina"], gramas_por_porcao(r))

    def test_porcoes_zero_nao_divide_por_zero(self):
        self.assertEqual(1750, gramas_por_porcao(_recipe(porcoes=0)))

    def test_calculate_recipe_portions_continua_funcionando(self):
        porcoes, peso, alertas = calculate_recipe_portions(_recipe())
        self.assertIsInstance(porcoes, int)
        self.assertGreater(porcoes, 0)
        self.assertGreater(peso, 0)


class UnitWeightSanityTest(unittest.TestCase):
    def _calc(self, ingredientes, tipo="proteina"):
        r = {
            "titulo": "Teste",
            "tipo": tipo,
            "porcoes": 1,
            "ingredientes": ingredientes,
            "modo_de_preparo": ["x"],
        }
        return calculate_recipe_portions(r)

    def test_erva_fresca_em_un_nao_pesa_120g(self):
        porcoes, peso, _ = self._calc([
            {"nome": "Salsinha", "quantidade": [{"quantidade": 8, "unidade_de_medida": "un"}]},
            {"nome": "Hortelã", "quantidade": [{"quantidade": 4, "unidade_de_medida": "un"}]},
        ])
        self.assertEqual(60.0, peso)
        self.assertEqual(1, porcoes)

    def test_ramo_e_folha_preservam_peso_pequeno(self):
        _, peso, _ = self._calc([
            {"nome": "Salsinha", "quantidade": [{"quantidade": 8, "unidade_de_medida": "ramo"}]},
            {"nome": "Folhas de louro", "quantidade": [{"quantidade": 2, "unidade_de_medida": "folha"}]},
        ])
        self.assertEqual(46.0, peso)  # 8*5 + 2*3

    def test_raspas_de_limao_pesam_so_a_casca(self):
        _, peso, _ = self._calc([
            {"nome": "Raspas de limão", "quantidade": [{"quantidade": 1, "unidade_de_medida": "un"}]},
        ])
        self.assertEqual(5.0, peso)

    def test_recipe_almondega_regressao_porcoes(self):
        # 500g patinho (x0.7) + ervas em un (8*5 + 4*5 + 3*5 + 4*5) + raspas 5 + iogurte 170 ...
        recipe_path = ROOT / "recipes" / "almondega-aperitivo-na-air-fryer.json"
        recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
        porcoes, peso, alertas = calculate_recipe_portions(recipe)
        self.assertEqual(735.0, round(peso, 1))
        self.assertEqual(5, porcoes)
        self.assertEqual([], alertas)


class ValidateOptionalWeightsTest(unittest.TestCase):
    def _run_validate(self, recipe):
        with tempfile.TemporaryDirectory() as tmp:
            sandbox = Path(tmp)
            (sandbox / "recipes").mkdir()
            (sandbox / "recipes" / "arroz-teste.json").write_text(json.dumps(recipe, ensure_ascii=False), encoding="utf-8")
            env = dict(os.environ)
            # validador usa RECIPES_DIR relativo ao arquivo; copiamos o script
            (sandbox / "scripts").mkdir()
            shutil.copy(SCRIPTS / "validate_recipes.py", sandbox / "scripts" / "validate_recipes.py")
            shutil.copy(SCRIPTS / "portion_calculator.py", sandbox / "scripts" / "portion_calculator.py")
            return subprocess.run([sys.executable, "scripts/validate_recipes.py"], cwd=str(sandbox), text=True, capture_output=True, env=env)

    def test_receita_sem_campos_novos_valida(self):
        r = self._run_validate(_recipe())
        self.assertEqual(0, r.returncode, r.stderr + r.stdout)

    def test_campos_novos_validos_passam(self):
        recipe = _recipe()
        recipe["peso_cozido_total_g"] = 1750
        recipe["gramas_por_porcao"] = 145.83
        r = self._run_validate(recipe)
        self.assertEqual(0, r.returncode, r.stderr + r.stdout)

    def test_campos_novos_invalidos_falham(self):
        recipe = _recipe()
        recipe["gramas_por_porcao"] = -5
        r = self._run_validate(recipe)
        self.assertEqual(1, r.returncode)


if __name__ == "__main__":
    unittest.main()
