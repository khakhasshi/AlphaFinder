"""Isolate all test exports and ledger initialization from the developer's workspace."""
import os
from tempfile import TemporaryDirectory
from pathlib import Path

_scratch = TemporaryDirectory(prefix="alphafinder-test-")
os.environ["ALPHAFINDER_PROJECTS_DIR"] = str(Path(_scratch.name) / "projects")
os.environ["ALPHAFINDER_LEDGER_PATH"] = str(Path(_scratch.name) / "ledger.sqlite")
