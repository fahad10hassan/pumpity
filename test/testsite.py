"""Makes test/site: a copy of dist/ with the Firebase config switched off,
so the tests never sign in to, or write to, the real Firebase project."""
import os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def make():
    src, dst = os.path.join(ROOT, "dist"), os.path.join(ROOT, "test", "site")
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(src, dst)
    path = os.path.join(dst, "index.html")
    with open(path, encoding="utf-8") as f:
        html = f.read()
    html, n = re.subn(r"const FIREBASE_CONFIG = \{[^\n]*\};", "const FIREBASE_CONFIG = null;", html)
    assert n == 1 or "const FIREBASE_CONFIG = null;" in html, "FIREBASE_CONFIG line not found"
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    return dst
