import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import opencode_recipe_agent  # noqa: E402


def _recipe(titulo="Receita Teste", qtd=1, **kw):
    r = {
        "titulo": titulo,
        "tipo": "proteina",
        "tags": ["teste"],
        "ingredientes": [{"nome": "Peito de frango", "quantidade": [{"quantidade": qtd, "unidade_de_medida": "kg"}]}],
        "modo_de_preparo": ["Assar."],
        "fonte": "teste",
    }
    r.update(kw)
    return r


class OpenCodeRecipeAgentTest(unittest.TestCase):
    def _run(self, recipe, raw, gh_out, gh_sum, recipes_dir):
        with mock.patch.object(opencode_recipe_agent, "RECIPES_DIR", str(recipes_dir)),              mock.patch.dict(os.environ, {"GITHUB_OUTPUT": gh_out, "GITHUB_STEP_SUMMARY": gh_sum}, clear=False):
            return opencode_recipe_agent.save_recipe(recipe, "teste", raw_context=raw)

    def test_create_writes_github_output_and_summary(self):
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            gh_out = os.path.join(tmp, "out"); gh_sum = os.path.join(tmp, "sum")
            res = self._run(_recipe(), "**Operação:** CRIAR", gh_out, gh_sum, recipes)
            self.assertTrue(res["success"], res)
            self.assertEqual("receita-teste.json", res["filename"])
            self.assertEqual(5, res["porcoes"])  # 1kg frango -> 700g/150
            out = open(gh_out, encoding="utf-8").read()
            for key in ("recipe_title=", "recipe_slug=", "recipe_file=", "recipe_portions=", "is_update="):
                self.assertIn(key, out)
            self.assertIn("recipe_title=Receita Teste", out)
            self.assertIn("recipe_slug=receita-teste", out)
            self.assertIn("recipe_file=recipes/receita-teste.json", out)
            self.assertIn("is_update=false", out)
            self.assertIn("Receita", open(gh_sum, encoding="utf-8").read())

    def test_edit_updates_target_and_no_new_recipe_and_requires_existing(self):
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            target = recipes / "receita-teste.json"
            target.write_text("{}", encoding="utf-8")
            raw_edit = "**Operação:** EDITAR\n**Slug alvo:** receita-teste\n**Arquivo alvo:** recipes/receita-teste.json\n**Não criar nova receita**"
            gh_out = os.path.join(tmp, "out"); gh_sum = os.path.join(tmp, "sum")
            res = self._run(_recipe("Título Novo", qtd=2), raw_edit, gh_out, gh_sum, recipes)
            self.assertTrue(res["success"], res)
            self.assertEqual("receita-teste.json", res["filename"])  # não renomeia
            self.assertTrue(res["is_update"])
            self.assertFalse((recipes / "titulo-novo.json").exists())
            saved = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual("Título Novo", saved["titulo"])
            self.assertEqual(9, saved["porcoes"])  # 2kg frango -> 1400g/150
            self.assertIn("is_update=true", open(gh_out, encoding="utf-8").read())
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            raw_edit = "**Operação:** EDITAR\n**Slug alvo:** nao-existe\n**Não criar nova receita**"
            res = self._run(_recipe(), raw_edit, os.path.join(tmp, "o"), os.path.join(tmp, "s"), recipes)
            self.assertFalse(res["success"])
            self.assertFalse((recipes / "nao-existe.json").exists())
            self.assertFalse((recipes / "receita-teste.json").exists())

    def test_porcoes_always_recalibrated_user_porcoes_ignored(self):
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            res = self._run(_recipe(porcoes=999), "**Operação:** CRIAR", os.path.join(tmp, "o"), os.path.join(tmp, "s"), recipes)
            self.assertTrue(res["success"], res)
            self.assertEqual(5, res["porcoes"])

    def test_save_persiste_peso_gramas_e_versao(self):
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            self._run(_recipe(), "**Operação:** CRIAR", os.path.join(tmp, "o"), os.path.join(tmp, "s"), recipes)
            saved = json.loads((recipes / "receita-teste.json").read_text(encoding="utf-8"))
            self.assertEqual(5, saved["porcoes"])
            self.assertEqual(700.0, saved["peso_cozido_total_g"])
            self.assertEqual(140.0, saved["gramas_por_porcao"])
            self.assertEqual(1, saved["calculo_versao"])

    def test_rendimento_declarado_da_fonte_prevalece(self):
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            r = _recipe(rendimento_declarado={"porcoes": 6, "unidade": "porções"})
            res = self._run(r, "**Operação:** CRIAR", os.path.join(tmp, "o"), os.path.join(tmp, "s"), recipes)
            self.assertTrue(res["success"], res)
            self.assertEqual(6, res["porcoes"])
            saved = json.loads((recipes / "receita-teste.json").read_text(encoding="utf-8"))
            self.assertEqual({"porcoes": 6, "unidade": "porções"}, saved["rendimento_declarado"])
            self.assertEqual(round(700 / 6, 2), saved["gramas_por_porcao"])

    def test_normaliza_aliases_de_unidade(self):
        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"; recipes.mkdir()
            r = _recipe()
            r["ingredientes"] = [
                {"nome": "Salsinha", "quantidade": [{"quantidade": 8, "unidade_de_medida": "Ramos"}]},
                {"nome": "Ovos", "quantidade": [{"quantidade": 2, "unidade_de_medida": "unidades"}]},
            ]
            self._run(r, "**Operação:** CRIAR", os.path.join(tmp, "o"), os.path.join(tmp, "s"), recipes)
            saved = json.loads((recipes / "receita-teste.json").read_text(encoding="utf-8"))
            self.assertEqual("ramo", saved["ingredientes"][0]["quantidade"][0]["unidade_de_medida"])
            self.assertEqual("un", saved["ingredientes"][1]["quantidade"][0]["unidade_de_medida"])

    def test_no_git_or_github_token_used(self):
        src = (ROOT / "scripts" / "opencode_recipe_agent.py").read_text(encoding="utf-8")
        self.assertNotIn("os.getenv(\"GEMINI_API_KEY\"", src)
        self.assertNotIn("os.getenv('GEMINI_API_KEY'", src)
        self.assertNotIn("os.environ.get(\"GEMINI_API_KEY\"", src)
        self.assertNotIn("extract_recipe_json", src)
        self.assertNotIn("call_gemini", src)


if __name__ == "__main__":
    unittest.main()
