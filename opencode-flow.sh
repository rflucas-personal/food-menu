#!/bin/bash
###############################################################################
# Food Menu — Fluxo de Trabalho Open Code
#
# Fluxo A local opcional; NÃO substitui o GitHub Actions `nova-receita.yml` (OpenCode CLI,
# `opencode/hy4-flash-free`, `OPENCODE_API_KEY`+`OPENCODE_MODEL`, sem Gemini) nem `ci.yml`.
# `opencode-flow.sh nova-receita` salva receita JÁ ESTRUTURADA; não usa OpenCode CLI para extrair texto livre,
# não exige `OPENCODE_API_KEY`, `OPENCODE_MODEL`, `GITHUB_TOKEN`, `GEMINI_API_KEY`; `opencode_recipe_agent` não faz APIs externas.
# `nova-receita` local = `opencode_recipe_agent.py --save <arquivo.json>`; `validar`=`validate_recipes.py`; `calibrar`=`fix_portions.py`.
# Fluxo B `nova-receita.yml` = `scripts/structure_recipe_with_opencode.py`. `EXCLUIR`=`excluir-receita.yml`, não aqui.
#
# Comandos:
#   ./opencode-flow.sh nova-receita <arquivo_receita.json> [fonte]
#   ./opencode-flow.sh validar
#   ./opencode-flow.sh calibrar
#   ./opencode-flow.sh listar
#   ./opencode-flow.sh iniciar
###############################################################################

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$SCRIPT_DIR"
cd "$PROJECT_DIR"

CMD="${1:-}"

case "$CMD" in
  nova-receita)
    RECEITA_FILE="${2:-}"
    SOURCE="${3:-Open Code}"
    if [[ -z "$RECEITA_FILE" ]]; then
      echo "Uso: ./opencode-flow.sh nova-receita <arquivo_receita.json> [fonte]"
      exit 1
    fi
    if [[ ! -f "$RECEITA_FILE" ]]; then
      echo "❌ Arquivo não encontrado: $RECEITA_FILE"
      exit 1
    fi
    echo "🍳 Processando receita com Open Code..."
    python3 scripts/opencode_recipe_agent.py --save "$RECEITA_FILE" --source "$SOURCE"
    ;;
  validar)
    echo "🔍 Validando integridade das receitas..."
    python3 scripts/validate_recipes.py
    ;;
  calibrar)
    echo "🍳 Re-calibrando porções de todas as receitas..."
    python3 scripts/fix_portions.py
    ;;
  listar)
    echo "📚 Listando receitas..."
    python3 scripts/opencode_recipe_agent.py --list
    ;;
  iniciar)
    echo "🚀 Iniciando servidor Food Menu..."
    ./run.sh
    ;;
  *)
    echo "Uso: ./opencode-flow.sh <comando> [args]"
    echo ""
    echo "Comandos disponíveis:"
    echo "  nova-receita <arquivo.json> [fonte]  Processar e salvar uma nova receita"
    echo "  validar                               Validar integridade de todas as receitas"
    echo "  calibrar                              Re-calibrar porções de todas as receitas"
    echo "  listar                                Listar todas as receitas cadastradas"
    echo "  iniciar                               Iniciar o servidor Flask (http://localhost:3000)"
    exit 1
    ;;
esac
