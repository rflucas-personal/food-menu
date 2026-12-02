import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class PagesDeployTest(unittest.TestCase):
    def test_pages_workflow_does_not_use_unsupported_static_site_generator_none(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text(encoding="utf-8")
        self.assertNotIn("static_site_generator: none", workflow)
        self.assertIn("actions/upload-pages-artifact@v3", workflow)
        self.assertIn("path: 'static/'", workflow)
        self.assertIn("actions/deploy-pages@v4", workflow)

    def test_print_link_works_under_github_pages_project_subpath(self):
        script = (ROOT / "static/script.js").read_text(encoding="utf-8")
        self.assertNotIn("window.open(`/print.html", script)
        self.assertIn("window.open(`print.html", script)

    def test_static_site_disables_jekyll(self):
        self.assertTrue((ROOT / "static/.nojekyll").exists())

    def test_single_pages_deployment_workflow(self):
        workflows = (ROOT / ".github/workflows").glob("*.yml")
        deploy_workflows = [
            path.name
            for path in workflows
            if "actions/deploy-pages" in path.read_text(encoding="utf-8")
        ]
        self.assertEqual(["pages.yml"], deploy_workflows)

    def test_static_javascript_parses(self):
        import shutil
        import subprocess

        node = shutil.which("node")
        self.assertIsNotNone(node, "node is required to syntax-check static JS")
        for script in (ROOT / "static").glob("*.js"):
            with self.subTest(script=script.name):
                result = subprocess.run(
                    [node, "--check", str(script)],
                    text=True,
                    capture_output=True,
                )
                self.assertEqual(0, result.returncode, result.stderr)


if __name__ == "__main__":
    unittest.main()
