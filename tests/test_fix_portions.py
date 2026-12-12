import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"


def _recipe(titulo: str, qtd: float, porcoes: int) -> dict:
    return {
        "titulo": titulo,
        "tipo": "proteina",
        "tags": [],
        "porcoes": porcoes,
        "ingredientes": [
            {"nome": "Peito de frango", "quantidade": [{"quantidade": qtd, "unidade_de_medida": "kg"}]}
        ],
        "modo_de_preparo": ["Assar."],
    }


class FixPortionsLocationTest(unittest.TestCase):
    def test_fix_portions_lives_in_scripts_dir(self):
        """AGENTS.md/readme/opencode-flow.sh chamam `python3 scripts/fix_portions.py`."""
        self.assertTrue((SCRIPTS / "fix_portions.py").exists(), "scripts/fix_portions.py ausente")

    def test_fix_portions_scripts_command_works_on_sandbox(self):
        with tempfile.TemporaryDirectory() as tmp:
            sandbox = Path(tmp)
            (sandbox / "scripts").mkdir()
            (sandbox / "recipes").mkdir()
            shutil.copy(SCRIPTS / "fix_portions.py", sandbox / "scripts" / "fix_portions.py")
            shutil.copy(SCRIPTS / "portion_calculator.py", sandbox / "scripts" / "portion_calculator.py")
            # 1 kg frango -> 700g cozido -> round(700/150)=5 porções; gravado com porcoes=1 (descalibrado)
            (sandbox / "recipes" / "frango-teste.json").write_text(
                json.dumps(_recipe("Frango Teste", 1, 1), ensure_ascii=False), encoding="utf-8"
            )
            result = subprocess.run(
                [sys.executable, "scripts/fix_portions.py"],
                cwd=str(sandbox),
                text=True,
                capture_output=True,
            )
            self.assertEqual(0, result.returncode, result.stderr + result.stdout)
            saved = json.loads((sandbox / "recipes" / "frango-teste.json").read_text(encoding="utf-8"))
            self.assertEqual(5, saved["porcoes"], result.stdout)

    def test_fix_portions_noop_when_already_calibrated(self):
        with tempfile.TemporaryDirectory() as tmp:
            sandbox = Path(tmp)
            (sandbox / "scripts").mkdir()
            (sandbox / "recipes").mkdir()
            shutil.copy(SCRIPTS / "fix_portions.py", sandbox / "scripts" / "fix_portions.py")
            shutil.copy(SCRIPTS / "portion_calculator.py", sandbox / "scripts" / "portion_calculator.py")
            (sandbox / "recipes" / "frango-teste.json").write_text(
                json.dumps(_recipe("Frango Teste", 1, 5), ensure_ascii=False), encoding="utf-8"
            )
            # primeira execução grava porcoes/peso/gramas/versão
            first = subprocess.run(
                [sys.executable, "scripts/fix_portions.py"],
                cwd=str(sandbox), text=True, capture_output=True,
            )
            self.assertEqual(0, first.returncode, first.stderr + first.stdout)
            before = (sandbox / "recipes" / "frango-teste.json").read_text(encoding="utf-8")
            # segunda execução é no-op (idempotente)
            second = subprocess.run(
                [sys.executable, "scripts/fix_portions.py"],
                cwd=str(sandbox), text=True, capture_output=True,
            )
            self.assertEqual(0, second.returncode, second.stderr + second.stdout)
            after = (sandbox / "recipes" / "frango-teste.json").read_text(encoding="utf-8")
            self.assertEqual(before, after)
            self.assertIn("já estão com porções perfeitamente calibradas", second.stdout)
            saved = json.loads(after)
            self.assertEqual(5, saved["porcoes"])
            self.assertEqual(700.0, saved["peso_cozido_total_g"])
            self.assertEqual(140.0, saved["gramas_por_porcao"])
            self.assertEqual(1, saved["calculo_versao"])


if __name__ == "__main__":
    unittest.main()
