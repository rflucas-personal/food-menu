#!/usr/bin/env python3
"""
Utilitário para analisar e re-calibrar porções de todas as receitas em recipes/.
Utiliza a lógica de rendimento cru→cozido de scripts/portion_calculator.py.

Além de `porcoes`, persiste os campos aditivos `peso_cozido_total_g`,
`gramas_por_porcao` e `calculo_versao` (idempotente: só grava o que mudou).
"""

import os
import glob
import json
import sys

# Permitir importação de scripts/
sys.path.insert(0, os.path.dirname(__file__))
from portion_calculator import CALC_VERSION, calculate_recipe_portions

RECIPES_DIR = os.path.join(os.path.dirname(__file__), '..', 'recipes')


def _updates_for(recipe: dict) -> dict:
    """Campos de calibração que precisam ser (re)gravados nesta receita."""
    porcoes, peso_cozido, alertas = calculate_recipe_portions(recipe)
    updates = {}

    if recipe.get('porcoes') != porcoes:
        updates['porcoes'] = porcoes
    if recipe.get('calculo_versao') != CALC_VERSION:
        updates['calculo_versao'] = CALC_VERSION

    if peso_cozido > 0:
        total = round(peso_cozido, 2)
        gpp = round(peso_cozido / porcoes, 2)
        if recipe.get('peso_cozido_total_g') != total:
            updates['peso_cozido_total_g'] = total
        if recipe.get('gramas_por_porcao') != gpp:
            updates['gramas_por_porcao'] = gpp
    else:
        for campo in ('peso_cozido_total_g', 'gramas_por_porcao'):
            if campo in recipe:
                updates[campo] = None

    return {
        'updates': updates,
        'porcoes': porcoes,
        'peso': peso_cozido,
        'alertas': alertas,
    }


def run_fix():
    files = sorted(glob.glob(os.path.join(RECIPES_DIR, '*.json')))
    changes = []

    print(f"🍳 Analisando {len(files)} receitas em {RECIPES_DIR}...\n")

    for file_path in files:
        with open(file_path, 'r', encoding='utf-8') as f:
            recipe = json.load(f)

        titulo = recipe.get('titulo', os.path.basename(file_path))
        info = _updates_for(recipe)
        updates = info['updates']

        if updates:
            changes.append({
                'path': file_path,
                'titulo': titulo,
                'old': recipe.get('porcoes'),
                'new': info['porcoes'],
                'peso': info['peso'],
                'alertas': info['alertas'],
                'recipe': recipe,
                'updates': updates,
            })
            campos = ', '.join(f"{k}={v}" for k, v in updates.items())
            print(f"✏️  {titulo}: {recipe.get('porcoes')} → {info['porcoes']} porções (~{info['peso']:.0f}g) [{campos}]")

    print("\n" + "=" * 60)
    print(f"Total analisadas: {len(files)}")
    print(f"Precisam de ajuste: {len(changes)}")

    if changes:
        print("\nAplicando correções...")
        for c in changes:
            for campo, valor in c['updates'].items():
                if valor is None:
                    c['recipe'].pop(campo, None)
                else:
                    c['recipe'][campo] = valor
            with open(c['path'], 'w', encoding='utf-8') as f:
                json.dump(c['recipe'], f, indent=2, ensure_ascii=False)
            for alerta in c['alertas']:
                print(f"   ⚠️  {c['titulo']}: {alerta}")
        print(f"✅ {len(changes)} receitas atualizadas com sucesso!")
    else:
        print("✅ Todas as receitas já estão com porções perfeitamente calibradas!")


if __name__ == '__main__':
    run_fix()
