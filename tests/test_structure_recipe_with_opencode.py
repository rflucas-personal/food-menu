import json
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import structure_recipe_with_opencode as sw  # noqa: E402

RECIPE = {
    "titulo": "Arroz Teste",
    "tipo": "acompanhamento",
    "tags": ["teste"],
    "ingredientes": [{"nome": "Arroz", "quantidade": [{"quantidade": 1, "unidade_de_medida": "kg"}]}],
    "modo_de_preparo": ["Cozinhar."],
    "fonte": "teste",
}


class ExtractJsonTest(unittest.TestCase):
    def test_extract_plain_json(self):
        self.assertEqual(RECIPE, sw._extract_json(json.dumps(RECIPE)))

    def test_extract_fenced_json(self):
        self.assertEqual(RECIPE, sw._extract_json("texto\n```json\n" + json.dumps(RECIPE) + "\n```\nfim"))

    def test_extract_embedded_json(self):
        self.assertEqual(RECIPE, sw._extract_json("prefixo " + json.dumps(RECIPE) + " sufixo"))

    def test_extract_none(self):
        self.assertIsNone(sw._extract_json("sem json"))
        self.assertIsNone(sw._extract_json(""))


class OpenCodeEventsTest(unittest.TestCase):
    def test_json_lines_events(self):
        events = "\n".join([
            json.dumps({"type": "session", "id": "x"}),
            json.dumps({"type": "message", "text": "```json\n" + json.dumps(RECIPE) + "\n```"}),
        ])
        self.assertEqual(RECIPE, sw._json_from_opencode_events(events))

    def test_plain_stdout(self):
        self.assertEqual(RECIPE, sw._json_from_opencode_events(json.dumps(RECIPE)))


class StructureWithOpencodeTest(unittest.TestCase):
    def test_runs_opencode_cli_and_parses_json(self):
        proc = subprocess.CompletedProcess(args=[], returncode=0, stdout=json.dumps(RECIPE), stderr="")
        with mock.patch.object(sw.subprocess, "run", return_value=proc) as run:
            got = sw.structure_with_opencode("1 kg arroz...", model="opencode/hy4-flash-free", bin_spec="npx opencode-ai@latest")
        self.assertEqual(RECIPE, got)
        cmd = run.call_args.args[0]
        self.assertIn("run", cmd)
        self.assertIn("-y", cmd)
        self.assertIn("opencode-ai@latest", cmd)
        self.assertEqual("npx", cmd[0])
        self.assertIn("--format", cmd)
        self.assertIn("json", cmd)
        self.assertIn("--model", cmd)
        self.assertIn("opencode/hy4-flash-free", cmd)
        self.assertNotIn("recipe_agent", " ".join(cmd))
        self.assertNotIn("gemini", " ".join(cmd).lower())
        self.assertNotIn("GEMINI_API_KEY", " ".join(cmd))

    def test_uses_opencode_bin(self):
        proc = subprocess.CompletedProcess(args=[], returncode=0, stdout=json.dumps(RECIPE), stderr="")
        with mock.patch.object(sw.subprocess, "run", return_value=proc) as run:
            sw.structure_with_opencode("x", model="", bin_spec="opencode")
        cmd = run.call_args.args[0]
        self.assertEqual("opencode", cmd[0])
        self.assertEqual("run", cmd[1])

    def test_npx_adds_yes(self):
        cmd = sw._opencode_cmd("/tmp/o.json", "", "npx opencode-ai@latest", "/tmp/in.txt")
        self.assertIn("-y", cmd)


class UrlFetchTest(unittest.TestCase):
    def test_html_to_text_remove_scripts_e_preserva_receita(self):
        html = (
            "<html><head><style>.x{color:red}</style><script>alert('x')</script></head>"
            "<body><nav>Menu</nav><h1>Bolo</h1><p>2 ovos</p><ul><li>1 xícara de farinha</li></ul>"
            "<p>Serve: 8 porções</p></body></html>"
        )
        text = sw._html_to_text(html)
        self.assertIn("Bolo", text)
        self.assertIn("2 ovos", text)
        self.assertIn("1 xícara de farinha", text)
        self.assertIn("Serve: 8 porções", text)
        self.assertNotIn("alert", text)
        self.assertNotIn("color:red", text)

    def test_expand_urls_anexa_conteudo_buscado(self):
        raw = "**URL da receita:** https://exemplo.com/receita"
        fetched = "Ingredientes\n500 g de carne\nServe: 4 porções" + " " * 200
        out = sw.expand_urls(raw, fetch=lambda url: fetched)
        self.assertIn(raw, out)
        self.assertIn("500 g de carne", out)
        self.assertIn("https://exemplo.com/receita", out)

    def test_expand_urls_falha_de_rede_mantem_texto_original(self):
        raw = "https://exemplo.com/quebrado"
        def boom(url):
            raise RuntimeError("offline")
        out = sw.expand_urls(raw, fetch=boom)
        self.assertEqual(raw, out)

    def test_expand_urls_sem_url_nao_altera(self):
        raw = "500 g de carne\nModo de preparo"
        self.assertEqual(raw, sw.expand_urls(raw))


if __name__ == "__main__":
    unittest.main()
