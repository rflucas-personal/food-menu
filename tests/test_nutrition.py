import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import nutrition_store as ns  # noqa: E402


def entry(nome='Teste', **overrides):
    base = {
        'nome': nome,
        'sinonimos': ['teste sinônimo'],
        'por_100g': {
            'kcal': 100.0, 'proteina_g': 10.0, 'carboidrato_g': 10.0,
            'gordura_g': 2.0, 'fibra_g': 1.0, 'sodio_mg': 50.0,
        },
        'parte_comestivel': 1.0,
        'fonte': {'tabela': 'TACO', 'id': 1, 'descricao': 'Teste'},
        'confianca': 'alta',
    }
    base.update(overrides)
    return base


class NutritionStoreTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = ns.load()

    def test_norm_key(self):
        self.assertEqual(ns.norm_key('Pimenta-do-reino'), 'pimenta do reino')
        self.assertEqual(ns.norm_key('Açafrão (cúrcuma)'), 'acafrao curcuma')
        self.assertEqual(ns.norm_key('  Grão-de-bico  '), 'grao de bico')

    def test_resolve_exact_and_synonyms(self):
        for nome, key in [
            ('Peito de frango', 'peito de frango'),
            ('frango peito', 'peito de frango'),
            ('peito de frango sem pele', 'peito de frango'),
            ('tomate', 'tomate'),
            ('tomate cereja', 'tomate cereja'),
            ('salmão', 'postas de salmao'),
            ('mandioquinha', 'batata baroa'),
        ]:
            kind, got, _ = ns.resolve(nome, self.data)
            self.assertEqual(kind, 'alimento', nome)
            self.assertEqual(got, key, nome)

    def test_resolve_descriptive_recipe_names(self):
        for nome, key in [
            ('Mandioquinha (batata-baroa) descascada e picada', 'batata baroa'),
            ('Pimentão vermelho picado', 'pimentao vermelho'),
            ('Tomate italiano maduro', 'tomate italiano'),
            ('Água suficiente para cobrir na panela + cerca de ½ xícara (chá) da água do cozimento reservada', 'agua'),
        ]:
            kind, got, _ = ns.resolve(nome, self.data)
            self.assertEqual(kind, 'alimento', nome)
            self.assertEqual(got, key, nome)

    def test_resolve_ignored(self):
        for nome in ['Chimichurri', 'Temperos a gosto', 'Temperos a gosto: cheiro-verde, pimenta-do-reino ou noz-moscada']:
            kind, _, motivo = ns.resolve(nome, self.data)
            self.assertEqual(kind, 'ignorado', nome)
            self.assertTrue(motivo)

    def test_resolve_does_not_confuse_compounds(self):
        # Prefixo não pode casar "leite de coco" com "leite" nem "óleo de soja" com azeite.
        self.assertEqual(ns.resolve('Leite de coco', self.data)[0], None)
        self.assertEqual(ns.resolve('Óleo de soja', self.data)[0], None)

    def test_repo_data_is_valid(self):
        self.assertEqual(ns.validate_data(self.data), [])

    def test_repo_recipes_are_covered(self):
        cov = ns.coverage(self.data, str(ROOT / 'recipes'))
        self.assertGreater(cov['recipes'], 0)
        self.assertEqual(cov['missing'], [])

    def test_all_entries_have_source_and_confidence(self):
        for key, e in self.data['alimentos'].items():
            self.assertTrue(e['fonte']['tabela'], key)
            self.assertTrue(e['fonte']['descricao'], key)
            self.assertIn(e['confianca'], ns.CONFIANCAS, key)

    def test_taco_license_is_recorded(self):
        lic = self.data['fontes']['TACO']['licenca'].lower()
        self.assertIn('reprodução', lic)
        self.assertIn('citada a fonte', lic)

    def test_nutrition_for_grams(self):
        frango = self.data['alimentos']['peito de frango']
        got = ns.nutrition_for_grams(frango, 200)
        self.assertEqual(got['kcal'], 238.0)
        self.assertEqual(got['proteina_g'], 43.0)
        # parte_comestivel entra na conta: 200 g de banana com casca = 140 g comestíveis.
        banana = self.data['alimentos']['banana da terra']
        got = ns.nutrition_for_grams(banana, 200)
        self.assertAlmostEqual(got['kcal'], 128.0 * 1.4, places=2)

    def test_negative_or_zero_grams(self):
        frango = self.data['alimentos']['peito de frango']
        self.assertEqual(ns.nutrition_for_grams(frango, 0)['kcal'], 0.0)
        self.assertEqual(ns.nutrition_for_grams(frango, -10)['kcal'], 0.0)
        self.assertEqual(ns.nutrition_for_grams(frango, 'x')['kcal'], 0.0)

    def test_enrich_taco_copies_values_from_table(self):
        taco = {1: {
            'descricao': 'Frango, peito, sem pele, cru',
            'composicao_centesimal': {'energia_kcal': 119, 'proteina_g': 21.5, 'carboidrato_g': 0, 'lipideos_g': 3.0, 'fibra_alimentar_g': None},
            'minerais': {'sodio_mg': 56},
        }}
        e = {'nome': 'Peito de frango', 'fonte': {'tabela': 'TACO', 'id': 1}, 'confianca': 'alta'}
        out = ns.enrich_entry(e, taco)
        self.assertEqual(out['por_100g']['kcal'], 119.0)
        self.assertEqual(out['por_100g']['fibra_g'], 0.0)
        self.assertEqual(out['fonte']['descricao'], 'Frango, peito, sem pele, cru')

    def test_enrich_taco_unknown_id_is_rejected(self):
        with self.assertRaises(ValueError):
            ns.enrich_entry({'nome': 'X', 'fonte': {'tabela': 'TACO', 'id': 99}, 'confianca': 'alta'}, {})

    def test_enrich_manual_requires_note(self):
        e = {'nome': 'X', 'por_100g': entry('X')['por_100g'], 'fonte': {'tabela': 'Rótulo', 'descricao': 'X'}, 'confianca': 'baixa'}
        with self.assertRaises(ValueError):
            ns.enrich_entry(e, {})

    def test_enrich_usda_sets_defaults(self):
        e = {'nome': 'X', 'por_100g': entry('X')['por_100g'], 'fonte': {'tabela': 'USDA FDC', 'id': 1, 'descricao': 'X'}, 'confianca': 'alta'}
        out = ns.enrich_entry(e, {})
        self.assertEqual(out['fonte']['versao'], 'SR Legacy 2018-04')
        self.assertEqual(out['fonte']['ano'], 2018)

    def test_duplicate_alias_is_rejected(self):
        data = {'alimentos': {
            'a': entry('A', sinonimos=['comum']),
            'b': entry('B', sinonimos=['comum']),
        }}
        _, errors = ns.build_index(data)
        self.assertTrue(any('comum' in e for e in errors))

    def test_invalid_range_is_rejected(self):
        bad = entry('Ruim')
        bad['por_100g']['kcal'] = 2000
        self.assertTrue(any('fora da faixa' in e for e in ns.validate_entry(bad)))

    def test_energy_mismatch_is_rejected(self):
        bad = entry('Incoerente')
        bad['por_100g'].update({'kcal': 100.0, 'proteina_g': 0.0, 'carboidrato_g': 0.0, 'gordura_g': 0.0})
        self.assertTrue(any('incoerente' in e for e in ns.validate_entry(bad)))

    def test_generated_js_data_is_in_sync(self):
        import build_nutrition_js as bj
        expected = bj.render(self.data)
        actual = (ROOT / 'static/nutrition-data.js').read_text(encoding='utf-8')
        self.assertEqual(actual, expected)
        self.assertTrue(bj.check(self.data, str(ROOT / 'static/nutrition-data.js')))
        browser = bj.payload(self.data)
        self.assertEqual(len(browser['alimentos']), len(self.data['alimentos']))
        self.assertEqual(browser['ignorados'], self.data['ignorados'])
        # Dados de fonte/nota ficam só na base completa.
        self.assertNotIn('fonte', browser['alimentos']['peito de frango'])
        self.assertIn('fonte', self.data['alimentos']['peito de frango'])

    def test_merge_entries(self):
        data = {'versao': 1, 'alimentos': {}, 'ignorados': {}}
        new = entry('Novo')
        self.assertEqual(ns.merge_entries(data, [new]), [])
        self.assertIn('novo', data['alimentos'])
        self.assertTrue(any('já existe' in e for e in ns.merge_entries(data, [new])))
        self.assertEqual(ns.merge_entries(data, [entry('Novo', sinonimos=['outro'])], replace=True), [])


if __name__ == '__main__':
    unittest.main()
