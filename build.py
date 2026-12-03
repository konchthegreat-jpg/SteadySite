#!/usr/bin/env python3
"""STEADY site builder. No dependencies beyond Python 3.8+.

    python3 build.py                 build src/ into public/ (the deployable site)
    python3 build.py --check         build, then verify every local link, image, script and #anchor
    python3 build.py --standalone    also write dist-standalone/: each page with its CSS and JS inlined
    python3 build.py --serve         build, then serve public/ at http://localhost:8000

Layout of src/:
    src/partials/head.html, nav.html, footer.html   shared chrome
    src/pages/*.html                                one file per page: front matter + body
    src/static/                                     copied as-is (assets/, img/, docs/)

Front matter keys (between --- lines at the top of a page):
    title, description          <title> and meta description
    active                      nav item to highlight (index, research, log, anatomy, flight, proposals)
    layout                      "page" (default: nav + body + footer) or "app" (full-screen 3D shell, no footer)
    scripts                     space-separated files in assets/js, loaded after site.js
    nav_right                   HTML for the right side of the nav bar
    body_class, extra_head      optional
"""
import argparse
import http.server
import pathlib
import re
import shutil
import socketserver
import sys
from html.parser import HTMLParser
from urllib.parse import unquote, urlparse

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "public"
STANDALONE = ROOT / "dist-standalone"


def read(p):
    return p.read_text(encoding="utf-8")


def parse_page(text, name):
    if not text.startswith("---\n"):
        raise SystemExit(f"{name}: missing front matter")
    end = text.index("\n---\n", 4)
    meta = {}
    for line in text[4:end].splitlines():
        if not line.strip():
            continue
        key, _, val = line.partition(":")
        meta[key.strip()] = val.strip()
    return meta, text[end + 5:]


def esc_attr(s):
    return s.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")


def render(name, meta, body, partials):
    for req in ("title", "description"):
        if req not in meta:
            raise SystemExit(f"{name}: front matter needs '{req}'")
    head = partials["head"]
    head = head.replace("{{title}}", esc_attr(meta["title"]))
    head = head.replace("{{description}}", esc_attr(meta["description"]))
    head = head.replace("{{extra_head}}", meta.get("extra_head", ""))
    head = head.replace("{{body_class}}", meta.get("body_class", ""))

    nav = partials["nav"].replace("{{nav_right}}", meta.get("nav_right", ""))
    active = meta.get("active")
    if active:
        target = f'href="{active}.html"'
        nav = nav.replace(target, target + ' aria-current="page"')

    layout = meta.get("layout", "page")
    footer = partials["footer"] if layout == "page" else ""

    scripts = ["site.js"] + meta.get("scripts", "").split()
    tags = "\n".join(f'<script src="assets/js/{s}"></script>' for s in scripts)

    html = (head + "\n" + nav + "\n" + body.strip() + "\n\n" + footer +
            '\n<div id="errTrap" role="alert"></div>\n\n' + tags + "\n</body>\n</html>\n")
    left = re.findall(r"\{\{[a-z_]+\}\}", html)
    if left:
        raise SystemExit(f"{name}: unresolved tokens {sorted(set(left))}")
    return html


def build():
    partials = {k: read(SRC / "partials" / f"{k}.html") for k in ("head", "nav", "footer")}
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(SRC / "static", OUT)
    pages = sorted((SRC / "pages").glob("*.html"))
    for page in pages:
        meta, body = parse_page(read(page), page.name)
        html = render(page.name, meta, body, partials)
        (OUT / page.name).write_text(html, encoding="utf-8")
        print(f"  {page.name:<16} {len(html) / 1024:6.1f} KB")
    print(f"Built {len(pages)} pages into {OUT.relative_to(ROOT)}/")
    return pages


class Refs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs, self.ids = [], set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        for key in ("href", "src", "data-full", "data-original"):
            if a.get(key):
                self.refs.append(a[key])


def check():
    """Every local file reference must exist; every #anchor must exist on its page."""
    pages = {p.name: p for p in OUT.glob("*.html")}
    parsed = {}
    for name, p in pages.items():
        r = Refs()
        r.feed(read(p))
        parsed[name] = r
    js_ids = set()
    for js in (OUT / "assets" / "js").glob("*.js"):
        js_ids |= set(re.findall(r"getElementById\('([\w-]+)'\)", read(js)))
        js_ids |= set(re.findall(r"hash === '#([\w-]+)'", read(js)))
    problems = 0
    for name, r in parsed.items():
        for ref in r.refs:
            u = urlparse(ref)
            if u.scheme in ("http", "https", "mailto", "tel", "data", "javascript"):
                continue
            path, frag = unquote(u.path), u.fragment
            target = name if not path else path
            if path and not (OUT / path).exists():
                print(f"  MISSING  {name}: {ref}")
                problems += 1
                continue
            if frag and target.endswith(".html"):
                if target in parsed and frag not in parsed[target].ids and frag not in js_ids:
                    print(f"  ANCHOR   {name}: {ref} (no id='{frag}' in {target})")
                    problems += 1
    if problems:
        raise SystemExit(f"Check failed: {problems} problem(s)")
    print(f"Check passed: {sum(len(r.refs) for r in parsed.values())} references across {len(parsed)} pages")


def standalone():
    """Single-file copies: local CSS and JS inlined. Images and PDFs stay as files next to them."""
    if STANDALONE.exists():
        shutil.rmtree(STANDALONE)
    STANDALONE.mkdir()
    for sub in ("img", "docs", "assets/img"):
        if (OUT / sub).exists():
            shutil.copytree(OUT / sub, STANDALONE / sub)
    for p in OUT.glob("*.html"):
        html = read(p)
        html = re.sub(r'<link rel="stylesheet" href="(assets/css/[^"]+)">',
                      lambda m: "<style>\n" + read(OUT / m.group(1)) + "\n</style>", html)
        html = re.sub(r'<script src="(assets/js/[^"]+)"></script>',
                      lambda m: "<script>\n" + read(OUT / m.group(1)).replace("</script", "<\\/script") + "\n</script>", html)
        (STANDALONE / p.name).write_text(html, encoding="utf-8")
    print(f"Standalone pages written to {STANDALONE.relative_to(ROOT)}/")


def serve(port=8000):
    handler = lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=str(OUT), **k)
    with socketserver.TCPServer(("", port), handler) as httpd:
        print(f"Serving public/ at http://localhost:{port}  (Ctrl+C to stop)")
        httpd.serve_forever()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--standalone", action="store_true")
    ap.add_argument("--serve", action="store_true")
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    build()
    if args.check:
        check()
    if args.standalone:
        standalone()
    if args.serve:
        try:
            serve(args.port)
        except KeyboardInterrupt:
            sys.exit(0)
