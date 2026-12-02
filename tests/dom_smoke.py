#!/usr/bin/env python3
"""Run the real app.js against a minimal DOM, headless.

    python3 tests/dom_smoke.py

The HTML of each interactive page is parsed into a tree, handed to the DOM shim
in tests/dom.js, and then app.js is executed and driven the way a person would:
a value changes, a button is clicked, a form is submitted. Every assertion reads
back what the user would see in the result panel.

This exists because the sandbox has no browser that can open a local page. It
does not check pixels or CSS layout, only that the wiring computes and paints
the right numbers.
"""
from __future__ import annotations

import json
import sys
from html.parser import HTMLParser
from pathlib import Path

try:
    import quickjs
except ImportError:
    sys.exit("quickjs is not installed. Run: pip install quickjs")

ROOT = Path(__file__).resolve().parent.parent
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
        "meta", "source", "track", "wbr"}

failures: list[str] = []
checks = 0


class Tree(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = {"tag": "document", "attrs": {}, "children": []}
        self.stack = [self.root]
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        node = {"tag": tag, "attrs": {k: (v if v is not None else "") for k, v in attrs}, "children": []}
        self.stack[-1]["children"].append(node)
        if tag in ("script", "style"):
            self.skip += 1
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        node = {"tag": tag, "attrs": {k: (v if v is not None else "") for k, v in attrs}, "children": []}
        self.stack[-1]["children"].append(node)

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i]["tag"] == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if self.skip:
            return
        if data.strip():
            self.stack[-1]["children"].append({"text": data})


def body_tree(page: str) -> dict:
    parser = Tree()
    parser.feed((ROOT / page).read_text(encoding="utf-8"))

    def find(node):
        if node.get("tag") == "body":
            return node
        for child in node.get("children", []):
            if child.get("tag"):
                hit = find(child)
                if hit:
                    return hit
        return None

    body = find(parser.root)
    if body is None:
        raise SystemExit(f"{page}: no body")
    return body


def new_ctx(page: str, seed_storage: str | None = None):
    ctx = quickjs.Context()
    if seed_storage:
        ctx.eval("globalThis.__seedStorage = " + json.dumps(seed_storage))
    ctx.eval((ROOT / "tests/dom.js").read_text(encoding="utf-8"))
    ctx.eval("__buildDOM(" + json.dumps(body_tree(page)) + ")")
    for rel in ["data/fees-2026.js", "data/claim-windows.js", "data/recovery-services.js",
                "calc.js", "app.js"]:
        ctx.eval((ROOT / rel).read_text(encoding="utf-8"))
    ctx.eval("document.fire('DOMContentLoaded')")
    return ctx


def get(ctx, ident: str, prop: str = "textContent"):
    return json.loads(ctx.eval(f"JSON.stringify((document.getElementById({json.dumps(ident)}) || {{}}).{prop} ?? null)"))


def set_value(ctx, ident: str, value: str, event: str = "input"):
    ctx.eval(f"(function(){{var el=document.getElementById({json.dumps(ident)});"
             f"el.value={json.dumps(value)};el.fire('{event}');}})()")


def click(ctx, ident: str):
    ctx.eval(f"(function(){{var el=document.getElementById({json.dumps(ident)});"
             f"if(!el) throw new Error('no element {ident}');el.fire('click');}})()")


def check(name: str, actual, expected_contains: str | None = None, equals=None, absent=None):
    global checks
    checks += 1
    text = "" if actual is None else str(actual)
    if equals is not None and text != str(equals):
        failures.append(f"{name}: expected {equals!r}, got {text!r}")
    if expected_contains is not None and expected_contains not in text:
        failures.append(f"{name}: expected to contain {expected_contains!r}, got {text!r}")
    if absent is not None and absent in text:
        failures.append(f"{name}: should not contain {absent!r}, got {text!r}")


def no_exception(name: str, ctx, code: str):
    global checks
    checks += 1
    try:
        ctx.eval(code)
    except Exception as exc:  # noqa: BLE001
        failures.append(f"{name}: threw {exc}")


def test_fees() -> None:
    ctx = new_ctx("index.html")
    # Defaults: 12 oz large standard, $24.99, today (peak in this sandbox).
    check("fees initial fee", get(ctx, "fee-true"), equals="$4.64")
    check("fees initial card is the peak card", get(ctx, "fee-card"), equals="$4.48")
    check("fees initial surcharge", get(ctx, "fee-sur"), equals="+$0.16")
    check("fees component label", get(ctx, "fee-context"), expected_contains="12 oz")
    check("fees badge says peak", get(ctx, "fee-badge"), expected_contains="peak")

    # 1 lb: $4.89 peak card + $0.17 surcharge.
    set_value(ctx, "f-weight", "16")
    check("1 lb true fee", get(ctx, "fee-true"), equals="$5.06")
    check("1 lb card", get(ctx, "fee-card"), equals="$4.89")

    # Price band boundaries.
    set_value(ctx, "f-price", "10")
    check("price $10 stays in the middle band", get(ctx, "fee-context"), expected_contains="$10 to $50")
    set_value(ctx, "f-price", "9.99")
    check("price $9.99 is the low band", get(ctx, "fee-context"), expected_contains="Under $10")
    set_value(ctx, "f-price", "24.99")

    # Weight unit conversion.
    set_value(ctx, "f-weightunit", "lb", "change")
    set_value(ctx, "f-weight", "1")
    check("1 lb entered in pounds matches 16 oz", get(ctx, "fee-true"), equals="$5.06")
    set_value(ctx, "f-weightunit", "oz", "change")
    set_value(ctx, "f-weight", "12")

    # A sample click should fill every field and repaint.
    click(ctx, "btn-sample")
    check("sample fee", get(ctx, "fee-true"), equals="$4.64")
    check("sample payout", get(ctx, "fee-payout"), equals="$16.60")
    check("sample profit row shown", get(ctx, "fee-profit"), expected_contains="margin")
    check("sample impact mentions 500 units", get(ctx, "fee-impact"), expected_contains="500 units a month")
    check("inline mobile total", get(ctx, "fee-inline-true"), equals="$4.64")

    # Errors are shown instead of a number.
    set_value(ctx, "f-weight", "0")
    check("zero weight is an error", get(ctx, "fee-errors"), expected_contains="weight")
    check("zero weight clears the big number", get(ctx, "fee-true"), equals="—")
    set_value(ctx, "f-weight", "12")

    # Oversized small standard asks for a manual fee.
    set_value(ctx, "f-tier", "smallStandard", "change")
    set_value(ctx, "f-weight", "20")
    check("too heavy for small standard", get(ctx, "fee-errors"), expected_contains="standard-size limit")

    # Manual fee mode applies only the surcharge.
    set_value(ctx, "f-tier", "manual", "change")
    set_value(ctx, "f-manual", "10")
    check("manual fee with surcharge", get(ctx, "fee-true"), equals="$10.35")

    # Europe drops to 1.5% and switches to manual entry.
    set_value(ctx, "f-marketplace", "EU", "change")
    check("EU surcharge 1.5%", get(ctx, "fee-true"), equals="$10.15")
    check("EU hint is visible", json.loads(ctx.eval(
        "JSON.stringify(document.getElementById('market-hint').hidden)")), equals=False)
    no_exception("EU switch", ctx, "document.getElementById('f-referral').fire('input')")


def test_deadline() -> None:
    ctx = new_ctx("claim-deadline.html")
    set_value(ctx, "dl-date", "2026-11-02")
    check("closed window badge", get(ctx, "dl-badge"), equals="Window closed")
    check("d-day is zero when closed", get(ctx, "dl-dnum"), equals="0")
    check("closed headline names the date", get(ctx, "dl-headline"), expected_contains="Dec 2, 2026")
    check("caveat shown for inbound", get(ctx, "dl-caveat-text"), expected_contains="nine months")
    check("steps rendered", get(ctx, "dl-steps"), expected_contains="Contents tab")
    check("sources rendered", get(ctx, "dl-sources"), expected_contains="SellerKit")
    check("ics disabled when closed", json.loads(ctx.eval(
        "JSON.stringify(document.getElementById('dl-ics').disabled)")), equals=True)

    set_value(ctx, "dl-date", "2026-11-15")
    check("12 days left", get(ctx, "dl-dnum"), equals="12")
    check("12 days is a warn tone", get(ctx, "dl-badge"), equals="Keep it moving")
    check("window opens Nov 29", get(ctx, "dl-open"), equals="Nov 29, 2026")
    check("window closes Dec 15", get(ctx, "dl-close"), equals="Dec 15, 2026")

    set_value(ctx, "dl-date", "2026-11-25")
    check("not open yet", get(ctx, "dl-badge"), equals="Not yet open")
    check("six days until it opens", get(ctx, "dl-dnum"), equals="6")
    check("unit label for a closed window", get(ctx, "dl-dunit"), expected_contains="until you can file")

    # Switching case type updates the variant control and the copy.
    set_value(ctx, "dl-case", "returns", "change")
    check("returns case context", get(ctx, "dl-context"), expected_contains="Customer return")
    check("returns hint", get(ctx, "dl-starthint"), expected_contains="refund")
    check("variant field hidden for returns", json.loads(ctx.eval(
        "JSON.stringify(document.getElementById('dl-variant-field').hidden)")), equals=True)

    set_value(ctx, "dl-case", "fee-error", "change")
    check("fee error shows the variant select", json.loads(ctx.eval(
        "JSON.stringify(document.getElementById('dl-variant-field').hidden)")), equals=False)
    set_value(ctx, "dl-variant", "nonitemized", "change")
    check("non-itemized deadline", get(ctx, "dl-closenote"), expected_contains="18 months")

    # A table row can load a case.
    no_exception("pick case button", ctx,
                 "document.querySelectorAll('[data-pick-case]')[2].fire('click')")
    check("picked case is returns", ctx.eval("document.getElementById('dl-case').value"), equals="returns")


def test_reimbursement() -> None:
    ctx = new_ctx("reimbursement-estimate.html")
    check("default payout", get(ctx, "rb-big"), equals="$240.00")
    check("per unit", get(ctx, "rb-perunit"), equals="$12.00")
    check("sale value", get(ctx, "rb-sale"), equals="$754.60")
    check("gap", get(ctx, "rb-gap"), expected_contains="514.60")
    check("impact explains the gap", get(ctx, "rb-impact"), expected_contains="sourcing-cost rule")

    # Post-order claims use the refund value instead.
    set_value(ctx, "rb-basis", "post", "change")
    check("return claim valued at refund minus referral", get(ctx, "rb-perunit"), equals="$42.49")
    check("valuation label switches", get(ctx, "rb-perunitlabel"), expected_contains="Refund value")

    # The $5,000 cap.
    set_value(ctx, "rb-basis", "pre", "change")
    set_value(ctx, "rb-cost", "7000")
    check("cap per unit", get(ctx, "rb-perunit"), equals="$5,000.00")
    check("cap warning", get(ctx, "rb-warnings"), expected_contains="insurance")

    # Empty cost is allowed but warned about.
    set_value(ctx, "rb-cost", "0")
    check("zero cost warns about the estimate", get(ctx, "rb-warnings"), expected_contains="estimate")

    # Bad input shows an error and keeps the layout.
    set_value(ctx, "rb-units", "0")
    check("zero units errors", get(ctx, "rb-errors"), expected_contains="units")


def test_services() -> None:
    ctx = new_ctx("diy-vs-service.html")
    check("DIY net after time", get(ctx, "sv-big"), equals="$7,995.00")
    check("DIY wins at the default", get(ctx, "sv-badge"), expected_contains="own time")
    check("five rows", get(ctx, "sv-body"), expected_contains="TrueOps")
    check("row shows Refunzo", get(ctx, "sv-body"), expected_contains="Refunzo")
    check("note mentions hours", get(ctx, "sv-note"), expected_contains="hours")

    # If the time is worth more than the commission, the service should win.
    set_value(ctx, "sv-hours", "60")
    set_value(ctx, "sv-rate", "300")
    check("service wins when time is expensive", get(ctx, "sv-badge"), expected_contains="wins here")
    check("badge names the cheapest net option", get(ctx, "sv-badge"), expected_contains="TrueOps")


def test_tracker() -> None:
    ctx = new_ctx("tracker.html")
    check("starts empty", get(ctx, "tr-total"), equals="0")
    check("empty state offers samples", get(ctx, "tr-list"), expected_contains="Load sample")

    click(ctx, "tr-sample")
    check("five samples", get(ctx, "tr-total"), equals="5")
    check("two close within a week", get(ctx, "tr-s7"), equals="2")
    check("one already closed", get(ctx, "tr-closed"), equals="1")
    check("list shows a D-day", get(ctx, "tr-list"), expected_contains="D-4")
    check("list names the shipment", get(ctx, "tr-list"), expected_contains="Q4 restock")
    check("list marks the closed one", get(ctx, "tr-list"), expected_contains="Closed 5d ago")

    # Adding a shipment from the form.
    ctx.eval("document.getElementById('tr-name').value='NEW-TEST-1'")
    set_value(ctx, "tr-date", "2026-12-01")
    no_exception("submit tracker form", ctx,
                 "document.getElementById('tr-form').fire('submit')")
    check("six rows after adding", get(ctx, "tr-total"), equals="6")
    check("new row visible", get(ctx, "tr-list"), expected_contains="NEW-TEST-1")

    # Removal by id.
    no_exception("remove row", ctx, "document.querySelectorAll('[data-remove]')[0].fire('click')")
    check("five rows after removing one", get(ctx, "tr-total"), equals="5")

    # Persistence: a fresh page load reads the same storage.
    saved = ctx.eval("__dumpStorage()")
    ctx2 = new_ctx("tracker.html", seed_storage=saved)
    check("list survives a reload", get(ctx2, "tr-total"), equals="5")

    # CSV import.
    csv = "name,claim,start,units\nIMP-1,Missing from inbound shipment,2026-11-20,120\nIMP-2,Customer return never came back,2026-10-01,3"
    ctx.eval("document.getElementById('tr-import-text').value=" + json.dumps(csv))
    click(ctx, "tr-import-btn")
    check("import added two rows", get(ctx, "tr-import-note"), expected_contains="2 added")
    check("import total", get(ctx, "tr-total"), equals="7")

    # Exports run without throwing.
    no_exception("csv export", ctx, "document.getElementById('tr-csv').fire('click')")
    no_exception("ics export", ctx, "document.getElementById('tr-ics').fire('click')")


def main() -> int:
    test_fees()
    test_deadline()
    test_reimbursement()
    test_services()
    test_tracker()
    print(f"{checks - len(failures)}/{checks} UI assertions passed")
    for f in failures:
        print(f"FAIL  {f}")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
