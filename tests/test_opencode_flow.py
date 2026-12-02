import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class OpenCodeFlowTest(unittest.TestCase):
    def test_opencode_flow_resolves_project_dir_to_repo_root(self):
        """opencode-flow.sh está na raiz; PROJECT_DIR deve ser a própria raiz, não o diretório pai."""
        script = (ROOT / "opencode-flow.sh").read_text(encoding="utf-8")
        self.assertIn('PROJECT_DIR="$SCRIPT_DIR"', script)
        self.assertNotIn('PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"', script)

    def test_opencode_flow_listar_runs(self):
        """`./opencode-flow.sh listar` (criar/validar dependem disso) não pode quebrar por PROJECT_DIR errado."""
        result = subprocess.run(
            ["bash", str(ROOT / "opencode-flow.sh"), "listar"],
            cwd=str(ROOT),
            text=True,
            capture_output=True,
        )
        self.assertEqual(0, result.returncode, result.stderr + result.stdout)
        self.assertIn("receitas", result.stdout.lower())

    def test_opencode_flow_calibrar_references_existing_script(self):
        script = (ROOT / "opencode-flow.sh").read_text(encoding="utf-8")
        self.assertIn("python3 scripts/fix_portions.py", script)
        self.assertTrue((ROOT / "scripts" / "fix_portions.py").exists())


if __name__ == "__main__":
    unittest.main()
