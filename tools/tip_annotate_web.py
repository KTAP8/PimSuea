"""
tip_annotate_web.py — Standalone launcher for the Tip annotate UI.

The UI/API live in tip_annotate_blueprint.py (also mounted in the ops console at /print-tools).

Usage:
  pip install -r requirements-annotate.txt
  python tip_annotate_web.py
  open http://127.0.0.1:5053
"""

from __future__ import annotations

import sys
from pathlib import Path

from flask import Flask

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from tip_annotate_blueprint import STATIC_DIR, bp, catalog_status  # noqa: E402

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")
app.register_blueprint(bp)

if __name__ == "__main__":
    print("Tip Annotate UI → http://127.0.0.1:5053")
    available, errors = catalog_status()
    print("  Catalog mockups:", "enabled (backend/.env Supabase)" if available else "disabled — " + ", ".join(errors))
    app.run(host="127.0.0.1", port=5053, debug=False)
