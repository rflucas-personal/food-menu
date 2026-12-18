import json
import os
import stat
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import nutrition_fill_opencode as nf  # noqa: E402
import nutrition_store as ns  # noqa: E402

STUB = """#!/usr/bin/env python3
import json, sys
payload = {
    "alimentos": [{
        "nome": "Ingrediente Novo",
        "sinonimos": ["novo ingrediente"],
        "por_100g": {"kcal": 50, "proteina_g": 5, "carboidrato_g": 5,
                      "gordura_g": 1, "fibra_g": 1, "sodio_mg": 20},
        "fonte": {"tabela": "USDA FDC", "id": 999, "descricao": "Teste, cru"},
        "confianca": "alta"
    }],
    "ignorados": {"tempero exotico": "Sem fonte confiável."}
}
print(json.dumps({"type": "text", "text": json.dumps(payload, ensure_ascii=False)}))
"""


def _recipe(ingredients):
    return {
        "titulo": "Teste",
        "porcoes": 2,
        "tags": [],
        "tipo": "proteina",
        "ingredientes": [{"nome": n, "quantidade": [{"quantidade": 100, "unidade_de_medida": "g"}]} for n in ingredients],
        "modo_de_preparo": ["Misture."],
        "fonte": "teste",
    }


class NutritionFillTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.data_path = self.dir / "alimentos.json"
        self.data_path.write_text(json.dumps(ns.load(), ensure_ascii=False), encoding="utf-8")
        self.recipes = self.dir / "recipes"
        self.recipes.mkdir()
        (self.recipes / "teste.json").write_text(
            json.dumps(_recipe(["Peito de frango", "Ingrediente Novo"]), ensure_ascii=False),
            encoding="utf-8",
        )
        self.taco = self.dir / "taco.json"
        self.taco.write_text(json.dumps({"alimentos": []}), encoding="utf-8")
        self.stub = self.dir / "opencode-stub"
        self.stub.write_text(STUB, encoding="utf-8")
        self.stub.chmod(self.stub.stat().st_mode | stat.S_IEXEC)

    def tearDown(self):
        self.tmp.cleanup()

    def test_fills_missing_ingredient_without_touching_existing(self):
        before = ns.load(str(self.data_path))
        rc = nf.main([
            "--data", str(self.data_path),
            "--recipes", str(self.recipes),
            "--taco", str(self.taco),
            "--opencode-bin", str(self.stub),
        ])
        self.assertEqual(rc, 0)
        after = ns.load(str(self.data_path))
        self.assertIn("ingrediente novo", after["alimentos"])
        self.assertEqual(after["alimentos"]["ingrediente novo"]["por_100g"]["kcal"], 50.0)
        # Entrada pré-existente permanece intacta.
        self.assertEqual(after["alimentos"]["peito de frango"], before["alimentos"]["peito de frango"])
        self.assertIn("tempero exotico", after["ignorados"])
        self.assertEqual(ns.coverage(after, str(self.recipes))["missing"], [])

    def test_dry_run_does_not_write(self):
        before = self.data_path.read_text(encoding="utf-8")
        rc = nf.main([
            "--data", str(self.data_path),
            "--recipes", str(self.recipes),
            "--taco", str(self.taco),
            "--opencode-bin", str(self.stub),
            "--dry-run",
        ])
        self.assertEqual(rc, 0)
        self.assertEqual(self.data_path.read_text(encoding="utf-8"), before)

    def test_no_missing_ingredient_skips_model(self):
        (self.recipes / "teste.json").write_text(
            json.dumps(_recipe(["Peito de frango"]), ensure_ascii=False), encoding="utf-8"
        )
        marker = self.dir / "chamou"
        self.stub.write_text(f"#!/bin/sh\ntouch {marker}\nexit 42\n", encoding="utf-8")
        rc = nf.main([
            "--data", str(self.data_path),
            "--recipes", str(self.recipes),
            "--taco", str(self.taco),
            "--opencode-bin", str(self.stub),
        ])
        self.assertEqual(rc, 0)
        self.assertFalse(marker.exists())

    def test_invalid_agent_payload_fails_without_writing(self):
        self.stub.write_text(
            '#!/usr/bin/env python3\nimport json\nprint(json.dumps({"type":"text","text":'
            '\'{"alimentos":[{"nome":"X"}]}\'}))\n',
            encoding="utf-8",
        )
        before = self.data_path.read_text(encoding="utf-8")
        rc = nf.main([
            "--data", str(self.data_path),
            "--recipes", str(self.recipes),
            "--taco", str(self.taco),
            "--opencode-bin", str(self.stub),
        ])
        self.assertEqual(rc, 1)
        self.assertEqual(self.data_path.read_text(encoding="utf-8"), before)

    def test_candidates_prefer_specific_token(self):
        taco = {
            1: {"id": 1, "descricao": "Queijo, ricota", "composicao_centesimal": {}, "minerais": {}},
            2: {"id": 2, "descricao": "Bolo, coco", "composicao_centesimal": {}, "minerais": {}},
            3: {"id": 3, "descricao": "Creme de Leite", "composicao_centesimal": {}, "minerais": {}},
        }
        got = nf.candidates("Creme de ricota", taco)
        self.assertIn(1, [a["id"] for a in got[:2]])  # "Queijo, ricota" precisa aparecer
        self.assertNotIn(2, [a["id"] for a in got[:2]])  # "Bolo, coco" não deve aparecer


if __name__ == "__main__":
    unittest.main()
