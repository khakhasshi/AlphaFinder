"""Bridge the research archive and the current engine using a public trial ID."""

import argparse
import csv
import json
import re
from pathlib import Path

from alphafinder.config import PROJECTS_DIR
from alphafinder.dsl.compiler import compile_market_dsl
from alphafinder_research.orchestrator import orient_factor

ROOT = Path(__file__).resolve().parents[1]


def project(row):
    key = row["key"]
    if not re.fullmatch(r"[A-Z0-9]{3}-W[12]-[0-9]{2}", key) or row["direction"] not in {
        "1",
        "-1",
    }:
        raise ValueError("Invalid trial ID or direction")
    result = json.loads((ROOT / "examples/demo.afproj.json").read_text())
    result["universe"].update(dateStart="2022-01-03", dateEnd="2024-06-28")
    expression = orient_factor(row["expression"], int(row["direction"]))
    compiled = compile_market_dsl(expression, "2022-01-03", "2024-06-28")
    if not compiled.ok:
        raise ValueError(f"{key}: {compiled.diagnostics}")
    result["projectId"] = f"af_{key}"
    result["activeFactorName"] = key
    result["dslModules"]["entry_alpha"] = expression
    result["meta"].update(
        name=f"Demo with {key}",
        fileName=f"{key}.afproj.json",
        description="Frozen direction from AlphaFinder-Research. Demo portfolio rules, not a protocol replay.",
        tags=["demo", key],
        author="AlphaFinder Research",
    )
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("admissions", type=Path)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--key")
    group.add_argument("--check-all", action="store_true")
    args = parser.parse_args()
    with args.admissions.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    if not rows or len(rows) != len({r["key"] for r in rows}):
        parser.error("Empty or duplicate records")
    if args.check_all:
        for row in rows:
            project(row)
        print(f"{len(rows)} oriented expressions compiled")
        return
    row = next((r for r in rows if r["key"] == args.key), None)
    if row is None:
        parser.error("Trial not in admissions")
    result = project(row)
    PROJECTS_DIR.mkdir(exist_ok=True, parents=True)
    path = PROJECTS_DIR / result["meta"]["fileName"]
    with path.open("x", encoding="utf-8") as dest:
        json.dump(result, dest, indent=2, ensure_ascii=False)
        dest.write("\n")
    print(path)


if __name__ == "__main__":
    main()
