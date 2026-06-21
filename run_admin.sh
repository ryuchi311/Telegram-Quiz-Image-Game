#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV="$ROOT_DIR/.venv"
PYTHON="$VENV/bin/python"

if [ ! -x "$PYTHON" ]; then
  echo "Creating virtual environment..."
  if ! command -v python3 >/dev/null 2>&1; then
    echo "python3 not found on PATH. Install Python 3.8+ and try again." >&2
    exit 1
  fi
  python3 -m venv "$VENV"
fi

echo "Upgrading pip and installing requirements..."
"$PYTHON" -m pip install --upgrade pip
if [ -f "$ROOT_DIR/requirements.txt" ]; then
  "$PYTHON" -m pip install -r "$ROOT_DIR/requirements.txt"
fi

echo "Running admin portal..."
"$PYTHON" -m streamlit run "$ROOT_DIR/admin.py" --server.port 8000 --server.headless true
