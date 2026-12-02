#!/usr/bin/env python3
"""Run the ClaimWindow engine tests without a browser, using quickjs.

    python3 tests/run_tests.py

Loads data/*.js, calc.js and tests/engine.test.js in that order, then calls
CW_TESTS.run(). Exits non-zero if any assertion fails, so it can gate a deploy.
"""
import json
import pathlib
import sys

try:
    import quickjs
except ImportError:  # pragma: no cover
    sys.exit("quickjs is not installed. Run: pip install quickjs")

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = [
    "data/fees-2026.js",
    "data/claim-windows.js",
    "data/recovery-services.js",
    "calc.js",
    "tests/engine.test.js",
]


def main() -> int:
    ctx = quickjs.Context()
    for rel in FILES:
        path = ROOT / rel
        if not path.exists():
            sys.exit(f"missing file: {rel}")
        ctx.eval(path.read_text(encoding="utf-8"))

    summary = json.loads(ctx.eval("JSON.stringify(CW_TESTS.run())"))
    for r in summary["results"]:
        if not r["pass"]:
            print(f"FAIL  {r['name']}\n      expected {r['expected']!r}, got {r['actual']!r}")
    print(f"\n{summary['passed']}/{summary['total']} assertions passed, {summary['failed']} failed")
    return 0 if summary["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
