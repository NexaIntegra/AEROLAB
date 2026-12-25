#!/bin/bash
set -e
cd "$(dirname "$0")"
command -v npm >/dev/null || { echo "Install Node.js 22.14+ with npm first."; exit 1; }
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm install
npm test
npm run build
(sleep 2; open http://127.0.0.1:8765) &
exec .venv/bin/python backend/server.py
