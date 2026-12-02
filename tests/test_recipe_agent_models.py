import inspect
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
WORKFLOWS = ROOT / ".github" / "workflows"

import sys
sys.path.insert(0, str(SCRIPTS))
import recipe_agent  # noqa: E402


class RecipeAgentModelTest(unittest.TestCase):
    def test_no_retired_gemini_models(self):
        src = inspect.getsource(recipe_agent)
        for retired in ["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.5-flash"]:
            self.assertNotIn(retired, src, f"modelo aposentado {retired} ainda referenciado")

    def test_uses_current_gemini_model(self):
        sdk = inspect.getsource(recipe_agent.call_gemini_sdk)
        rest = inspect.getsource(recipe_agent.call_gemini_rest)
        self.assertIn("gemini-3.8-flash", sdk + rest + inspect.getsource(recipe_agent._gemini_model_list))

    def test_nova_receita_has_concurrency_and_excludes_delete(self):
        wf = (WORKFLOWS / "nova-receita.yml").read_text(encoding="utf-8")
        self.assertIn("concurrency:", wf)
        self.assertIn("excluir-receita", wf)
        self.assertIn("[Excluir receita]", wf)

    def test_excluir_receita_only_on_open_issues(self):
        wf = (WORKFLOWS / "excluir-receita.yml").read_text(encoding="utf-8")
        self.assertIn("github.event.issue.state == 'open'", wf)


if __name__ == "__main__":
    unittest.main()
