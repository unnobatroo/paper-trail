"""Vercel entry point: the REST API as a serverless function.

The built review app is static files on Vercel's CDN. Every other address reaches this function
under its own path: /api/*, and /promises/*, whose pages get their preview tags here. Don't
rewrite those in vercel.json: the function would see the rewritten path.
"""

import os
import sys
from pathlib import Path

# The package lives under src/, which Vercel doesn't put on the path by itself.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

# a function has no worker, and what it leaves running after its answer dies: `maintenance
# save-copies` saves the copies of confirmed sources later. before the app reads its settings.
os.environ.setdefault("SAVE_COPIES", "false")

from paper_trail.api.app import app

__all__ = ["app"]
