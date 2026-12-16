import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))


class RecipeEditDeleteTest(unittest.TestCase):
    def test_recipe_form_exposes_edit_delete_and_new_modes(self):
        html = (ROOT / "static/recipes.html").read_text(encoding="utf-8")
        self.assertIn('id="recipe-form-title"', html)
        self.assertIn('id="recipe-mode"', html)
        self.assertIn('id="btn-new-from-link"', html)
        self.assertIn('id="btn-new-from-text"', html)
        self.assertIn('id="btn-delete-recipe"', html)

    def test_recipes_js_sends_explicit_edit_and_delete_operations(self):
        js = (ROOT / "static/recipes.js").read_text(encoding="utf-8")
        issue = (ROOT / "static/recipe-issue.js").read_text(encoding="utf-8")
        # Recipe save builds the issue in the pure module; delete stays in recipes.js.
        self.assertIn("**Operação:** EDITAR", issue)
        self.assertIn("**Arquivo alvo:** recipes/", issue)
        self.assertIn("**Não criar nova receita**", issue)
        self.assertIn("RecipeIssue.buildRecipeIssue", js)
        self.assertIn('recipe-issue.js', (ROOT / "static/recipes.html").read_text(encoding="utf-8"))
        self.assertIn("function deleteRecipe", js)
        self.assertIn("[Excluir receita]", js)
        self.assertIn("labels: 'excluir-receita'", js)
        self.assertIn("btn-new-from-link", js)
        self.assertIn("btn-new-from-text", js)

    def test_nova_receita_workflow_accepts_edit_and_uses_real_output(self):
        workflow = (ROOT / ".github/workflows/nova-receita.yml").read_text(encoding="utf-8")
        self.assertIn("startsWith(github.event.issue.title, '[Receita')", workflow)
        self.assertIn("id: recipe", workflow)
        self.assertIn("steps.recipe.outputs.recipe_title", workflow)
        self.assertNotIn("${RECIPE_TITLE:-nova receita}", workflow)

    def test_delete_recipe_workflow_exists(self):
        workflow = ROOT / ".github/workflows/excluir-receita.yml"
        self.assertTrue(workflow.exists())
        text = workflow.read_text(encoding="utf-8")
        self.assertIn("excluir-receita", text)
        self.assertIn("scripts/delete_recipe.py", text)
        self.assertIn("python3 scripts/validate_recipes.py", text)
        self.assertIn("git rm", text)

    def test_delete_recipe_slug_strips_json_extension(self):
        js = (ROOT / "static/recipes.js").read_text(encoding="utf-8")
        # `/\.json$/i` remove a extensão; `/\\.json$/i` (barra dupla) não casa e deixa `.json` no slug.
        self.assertIn(r"const slug = id.replace(/\.json$/i, '');", js)
        self.assertNotIn(r"id.replace(/\\.json$/i, '')", js)

    def test_recipe_agent_parses_edit_operation_without_creating_new_recipe(self):
        from recipe_agent import parse_recipe_operation

        raw = """**Operação:** EDITAR
**Arquivo alvo:** recipes/frango-empanado.json
**Slug alvo:** frango-empanado
**Título atual:** Frango Empanado
**Não criar nova receita**
..."""
        operation = parse_recipe_operation(raw)
        self.assertEqual("edit", operation["mode"])
        self.assertEqual("frango-empanado.json", operation["target_file"])
        self.assertEqual("frango-empanado", operation["target_slug"])

    def test_recipe_agent_edit_uses_target_file_and_fails_if_missing(self):
        from recipe_agent import process_recipe_text

        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"
            recipes.mkdir()
            target = recipes / "frango-empanado.json"
            target.write_text("{}", encoding="utf-8")

            recipe = {
                "titulo": "Frango Empanado Editado",
                "tipo": "proteina",
                "tags": ["frango"],
                "ingredientes": [{"nome": "Frango", "quantidade": [{"quantidade": 1, "unidade_de_medida": "kg"}]}],
                "modo_de_preparo": ["Assar."],
            }
            raw = """**Operação:** EDITAR
**Arquivo alvo:** recipes/frango-empanado.json
**Slug alvo:** frango-empanado
**Não criar nova receita**
Frango Empanado Editado"""
            with patch("recipe_agent.RECIPES_DIR", str(recipes)), \
                 patch("recipe_agent.extract_recipe_json", return_value=recipe), \
                 patch("recipe_agent.calculate_recipe_portions", return_value=(1, 150, [])), \
                 patch("recipe_agent.augment_raw_text_with_links", side_effect=lambda text: text), \
                 patch.dict("os.environ", {}, clear=False):
                _, filename = process_recipe_text(raw, "teste")

            self.assertEqual("frango-empanado.json", filename)
            self.assertTrue(target.exists())
            self.assertFalse((recipes / "frango-empanado-editado.json").exists())

        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"
            recipes.mkdir()
            with patch("recipe_agent.RECIPES_DIR", str(recipes)), \
                 patch("recipe_agent.extract_recipe_json", return_value=recipe), \
                 patch("recipe_agent.calculate_recipe_portions", return_value=(1, 150, [])), \
                 patch("recipe_agent.augment_raw_text_with_links", side_effect=lambda text: text):
                with self.assertRaises(ValueError):
                    process_recipe_text(raw, "teste")

    def test_recipe_agent_can_extract_public_recipe_link_text(self):
        from recipe_agent import extract_recipe_urls, html_to_text, augment_raw_text_with_links

        raw = "**URL da receita:** https://example.com/receita https://example.com/foto.jpg\nOperação: CRIAR"
        self.assertEqual(["https://example.com/receita"], extract_recipe_urls(raw))
        rendered = html_to_text("<html><script>x</script><h1>Titulo</h1> <p>Receita</p></html>")
        self.assertIn("Titulo", rendered)
        self.assertIn("Receita", rendered)
        self.assertNotIn("x", rendered)
        with patch("recipe_agent.fetch_url_text", return_value="Ingredientes:\n- 1 kg de frango"):
            augmented = augment_raw_text_with_links("URL da receita: https://example.com/receita")
        self.assertIn("CONTEÚDO EXTRAÍDO DE https://example.com/receita", augmented)
        self.assertIn("1 kg de frango", augmented)

    def test_delete_recipe_resolves_safe_target(self):
        from delete_recipe import resolve_target

        with tempfile.TemporaryDirectory() as tmp:
            recipes = Path(tmp) / "recipes"
            recipes.mkdir()
            target = recipes / "frango-empanado.json"
            target.write_text("{}", encoding="utf-8")
            resolved = resolve_target("recipes/frango-empanado.json", recipes)
            self.assertEqual(target.resolve(), resolved)
            with self.assertRaises(ValueError):
                resolve_target("../secret.json", recipes)
            with self.assertRaises(FileNotFoundError):
                resolve_target("inexistente.json", recipes)


if __name__ == "__main__":
    unittest.main()
