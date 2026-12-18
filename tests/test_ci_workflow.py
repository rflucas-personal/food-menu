import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class CiWorkflowTest(unittest.TestCase):
    def test_ci_runs_validate_recipes_and_unit_tests(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        self.assertIn("python3 scripts/validate_recipes.py", workflow)
        self.assertIn("python3 scripts/validate_nutrition.py", workflow)
        self.assertIn("python3 -m unittest discover -s tests", workflow)


if __name__ == "__main__":
    unittest.main()
