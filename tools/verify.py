#!/usr/bin/env python3
"""Static audit for the ClaimWindow site.

    python3 tools/verify.py

Checks, without a browser:
  * every page has a title, description, canonical, og:url, one h1, unique ids
  * every internal link and asset resolves to a real file (relative paths only,
    so the site survives being served from /claimwindow/)
  * every element id that app.js touches exists in the page that runs it
  * every label points at a real field; every image has alt text
  * HTML parses without unclosed tags; CSS braces balance
  * JS files compile
  * sitemap and robots agree with the pages
  * the site serves over HTTP: every page and asset returns 200
  * the engine test suite passes (if quickjs is installed)

Exit code 0 means everything passed.
"""
from __future__ import annotations

import http.server
import json
import re
import socket
import socketserver
import sys
import threading
import time
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://wish3333.github.io/claimwindow/"
PAGES = [
    "index.html",
    "claim-deadline.html",
    "reimbursement-estimate.html",
    "diy-vs-service.html",
    "tracker.html",
    "missing-from-inbound-30-days.html",
    "fba-fuel-surcharge-3-5.html",
    "cost-basis-reimbursement.html",
    "privacy.html",
]
ASSETS = [
    "styles.css", "calc.js", "app.js",
    "data/fees-2026.js", "data/claim-windows.js", "data/recovery-services.js",
    "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png",
    "og.png", "robots.txt", "sitemap.xml",
]

SECTION_PAGE = {
    "fee calculator (index)": "index.html",
    "claim deadline": "claim-deadline.html",
    "reimbursement estimator": "reimbursement-estimate.html",
    "DIY vs service": "diy-vs-service.html",
    "tracker": "tracker.html",
}
# ids that JS creates at runtime
DYNAMIC_IDS = {"tr-empty-sample", "tr-empty-inner"}

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}

errors: list[str] = []
warnings: list[str] = []
checks = 0


def ok(cond: bool, message: str) -> bool:
    global checks
    checks += 1
    if not cond:
        errors.append(message)
    return cond


def warn(cond: bool, message: str) -> None:
    global checks
    checks += 1
    if not cond:
        warnings.append(message)


class Doc(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tags: list[tuple[str, dict]] = []
        self.stack: list[tuple[str, int]] = []
        self.unclosed: list[str] = []
        self.ids: list[str] = []
        self.labels: list[str] = []
        self.imgs_without_alt = 0
        self.text_by_tag: dict[str, list[str]] = {}
        self._current: str | None = None
        self.h1_count = 0
        self.scripts: list[str] = []
        self.links: list[str] = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if tag == "label" and attrs.get("for"):
            self.labels.append(attrs["for"])
        if tag == "img" and "alt" not in attrs:
            self.imgs_without_alt += 1
        if tag == "h1":
            self.h1_count += 1
        if tag == "script" and attrs.get("src"):
            self.scripts.append(attrs["src"])
        if tag == "link" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag in VOID:
            return
        self.stack.append((tag, self.getpos()[0]))
        self._current = tag

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                # anything above this is unclosed
                for t, line in self.stack[i + 1:]:
                    self.unclosed.append(f"<{t}> opened at line {line} never closed")
                del self.stack[i:]
                break
        self._current = None

    def handle_data(self, data):
        if self._current:
            self.text_by_tag.setdefault(self._current, []).append(data)


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def local_targets(html: str) -> list[str]:
    """Every href/src in the document that points at something local."""
    out = []
    for m in re.finditer(r'(?:href|src)="([^"]+)"', html):
        url = m.group(1).strip()
        if not url or url.startswith("#"):
            continue
        if re.match(r"^[a-z]+:", url) or url.startswith("//"):
            continue
        out.append(url)
    return out


def resolve(page: str, url: str) -> Path:
    clean = url.split("#")[0].split("?")[0]
    return (ROOT / clean).resolve()


def audit_page(page: str) -> None:
    text = read(ROOT / page)
    doc = Doc()
    doc.feed(text)

    ok(text.lstrip().lower().startswith("<!doctype html>"), f"{page}: missing doctype")
    ok('lang="en"' in text, f"{page}: missing lang attribute")
    ok('charset="utf-8"' in text, f"{page}: missing charset")
    ok('name="viewport"' in text and "width=device-width" in text, f"{page}: missing mobile viewport")

    m = re.search(r"<title>(.*?)</title>", text, re.S)
    title = m.group(1).strip() if m else ""
    ok(bool(title), f"{page}: missing title")
    warn(len(title) <= 72, f"{page}: title is {len(title)} characters (over 72)")

    m = re.search(r'<meta name="description" content="([^"]*)"', text)
    desc = m.group(1) if m else ""
    ok(bool(desc), f"{page}: missing meta description")
    warn(50 <= len(desc) <= 185, f"{page}: description is {len(desc)} characters")

    canonical = re.search(r'<link rel="canonical" href="([^"]+)"', text)
    ok(bool(canonical), f"{page}: missing canonical")
    expected = BASE + ("" if page == "index.html" else page)
    if canonical:
        ok(canonical.group(1) == expected, f"{page}: canonical is {canonical.group(1)}, expected {expected}")

    og_url = re.search(r'<meta property="og:url" content="([^"]+)"', text)
    ok(bool(og_url) and og_url.group(1) == expected, f"{page}: og:url mismatch")
    og_img = re.search(r'<meta property="og:image" content="([^"]+)"', text)
    ok(bool(og_img) and og_img.group(1) == BASE + "og.png", f"{page}: og:image mismatch")

    ok(doc.h1_count == 1, f"{page}: {doc.h1_count} h1 elements (expected 1)")
    dupes = {i for i in doc.ids if doc.ids.count(i) > 1}
    ok(not dupes, f"{page}: duplicate ids {sorted(dupes)}")
    ok(doc.imgs_without_alt == 0, f"{page}: {doc.imgs_without_alt} images without alt")
    ok(not doc.unclosed, f"{page}: unclosed tags {doc.unclosed[:4]}")

    ids = set(doc.ids)
    for target in doc.labels:
        ok(target in ids, f"{page}: label for '{target}' points at nothing")
    for target in doc.labels:
        ok(any(t == "input" or t == "select" or t == "textarea" for t, a in doc.tags if a.get("id") == target),
           f"{page}: label for '{target}' is not a form field")

    # links and assets
    for url in local_targets(text):
        ok(not url.startswith("/"), f"{page}: absolute path '{url}' breaks under /claimwindow/")
        path = resolve(page, url)
        ok(path.exists(), f"{page}: '{url}' does not exist")
    for url in re.finditer(r'property="og:image" content="([^"]+)"', text):
        pass

    # nav marks exactly one current page, except for pages that are not in the nav
    nav_pages = {"index.html", "claim-deadline.html", "reimbursement-estimate.html",
                 "diy-vs-service.html", "tracker.html"}
    count = text.count('aria-current="page"')
    if page in nav_pages:
        ok(count == 1, f"{page}: {count} aria-current markers")
    else:
        ok(count == 0, f"{page}: has an aria-current marker but is not in the nav")

    # data-page wiring
    m = re.search(r'<body data-page="([^"]+)"', text)
    ok(bool(m), f"{page}: missing data-page")
    if m:
        page_key = m.group(1)
        app = read(ROOT / "app.js")
        known = re.search(r"KNOWN_PAGES = \[([^\]]+)\]", app)
        known_keys = set(re.findall(r"'(\w+)'", known.group(1))) if known else set()
        ok(page_key in known_keys, f"{page}: app.js does not know data-page '{page_key}'")


def audit_js_ids() -> None:
    app = read(ROOT / "app.js")
    parts = re.split(r"/\* -+ (.*?) -+ \*/", app)
    # parts: [preamble, title1, body1, title2, body2, ...]
    used: dict[str, set[str]] = {}
    for i in range(1, len(parts) - 1, 2):
        title = parts[i].strip()
        body = parts[i + 1]
        for key, page in SECTION_PAGE.items():
            if title.startswith(key):
                found = set(re.findall(r"'#([A-Za-z0-9_-]+)'", body))
                used.setdefault(page, set()).update(found)
    ok(bool(used), "app.js: could not map any section to a page")

    for page, ids in used.items():
        text = read(ROOT / page)
        page_ids = set(re.findall(r'id="([^"]+)"', text))
        for i in sorted(ids - page_ids - DYNAMIC_IDS):
            errors.append(f"{page}: app.js uses #{i} but the page has no such id")
        checks_add(1)

    # affiliate keys used in markup must exist in the config
    keys = set(re.findall(r'data-affiliate="([^"]+)"', "".join(read(ROOT / p) for p in PAGES)))
    config = set(re.findall(r"^\s{2}(\w+): \{", app, re.M))
    for k in sorted(keys - config):
        errors.append(f"data-affiliate=\"{k}\" has no entry in AFFILIATE_LINKS")


def checks_add(n: int) -> None:
    global checks
    checks += n


def audit_css() -> None:
    css = read(ROOT / "styles.css")
    ok(css.count("{") == css.count("}"), "styles.css: unbalanced braces")
    ok("url(http://" not in css and "src=\"http://" not in css, "styles.css: insecure http resource")
    ok("min-height: 48px" in css, "styles.css: inputs lack a 48px touch height")
    ok("@media" in css, "styles.css: no media queries")
    ok("prefers-reduced-motion" in css, "styles.css: no reduced-motion fallback")
    # fixed widths that would overflow a 360px phone
    for w in re.findall(r"(?<!max-)(?<!min-)width:\s*(\d{3,})px", css):
        ok(int(w) <= 360, f"styles.css: fixed width {w}px will overflow a 360px screen")


def audit_sitemap() -> None:
    sm = read(ROOT / "sitemap.xml")
    locs = re.findall(r"<loc>([^<]+)</loc>", sm)
    ok(len(locs) == len(PAGES), f"sitemap lists {len(locs)} urls, site has {len(PAGES)} pages")
    for loc in locs:
        ok(loc.startswith(BASE), f"sitemap url {loc} is not under {BASE}")
        rel = loc[len(BASE):] or "index.html"
        ok((ROOT / rel).exists(), f"sitemap points at missing file {rel}")
    for page in PAGES:
        expected = BASE + ("" if page == "index.html" else page)
        ok(expected in locs, f"sitemap is missing {expected}")

    robots = read(ROOT / "robots.txt")
    ok("Sitemap: " + BASE + "sitemap.xml" in robots, "robots.txt: wrong or missing sitemap line")
    ok("User-agent: *" in robots, "robots.txt: missing user-agent block")


def audit_js_syntax() -> str:
    try:
        import quickjs
    except ImportError:
        return "skipped (quickjs not installed)"
    ctx = quickjs.Context()
    for rel in ["calc.js", "app.js", "data/fees-2026.js", "data/claim-windows.js",
                "data/recovery-services.js", "tests/engine.test.js"]:
        src = read(ROOT / rel)
        try:
            ctx.eval("new Function(" + json.dumps(src) + ")")
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{rel}: does not compile — {exc}")
        checks_add(1)
    return "ok"


def audit_engine_tests() -> str:
    try:
        import quickjs
    except ImportError:
        return "skipped (quickjs not installed)"
    ctx = quickjs.Context()
    for rel in ["data/fees-2026.js", "data/claim-windows.js", "data/recovery-services.js",
                "calc.js", "tests/engine.test.js"]:
        ctx.eval(read(ROOT / rel))
    summary = json.loads(ctx.eval("JSON.stringify(CW_TESTS.run())"))
    for r in summary["results"]:
        if not r["pass"]:
            errors.append(f"engine test failed: {r['name']} (expected {r['expected']!r}, got {r['actual']!r})")
    checks_add(summary["total"])
    return f"{summary['passed']}/{summary['total']} assertions"


def audit_http() -> str:
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def log_message(self, *args):  # silence
            pass

    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]

    httpd = socketserver.TCPServer(("127.0.0.1", port), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    time.sleep(0.3)

    tested = 0
    try:
        paths = PAGES + ASSETS + ["tests/engine-tests.html", "tests/engine.test.js"]
        for rel in paths:
            url = f"http://127.0.0.1:{port}/{rel}"
            try:
                with urllib.request.urlopen(url, timeout=5) as r:
                    status = r.status
                    body = r.read()
                ok(status == 200, f"HTTP {rel}: {status}")
                ok(len(body) > 0, f"HTTP {rel}: empty body")
            except Exception as exc:  # noqa: BLE001
                errors.append(f"HTTP {rel}: {exc}")
            tested += 1
        # a wrong path must 404 rather than hang
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/nope.html", timeout=5)
        except urllib.error.HTTPError as exc:
            ok(exc.code == 404, f"404 handling returned {exc.code}")
    finally:
        httpd.shutdown()
    return f"{tested} files served"


def main() -> int:
    for f in PAGES + ASSETS + ["tests/engine-tests.html", "tests/engine.test.js",
                               "tests/run_tests.py", "tools/make-assets.py"]:
        ok((ROOT / f).exists(), f"missing file: {f}")

    for page in PAGES:
        audit_page(page)

    audit_js_ids()
    audit_css()
    audit_sitemap()
    syntax = audit_js_syntax()
    tests = audit_engine_tests()
    served = audit_http()

    print(f"checks run: {checks}")
    print(f"js syntax: {syntax}")
    print(f"engine tests: {tests}")
    print(f"http: {served}")
    for w in warnings:
        print(f"WARN  {w}")
    if errors:
        print(f"\n{len(errors)} problem(s):")
        for e in errors:
            print(f"  ✗ {e}")
        return 1
    print("\nall checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
