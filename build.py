"""Build Pumpity: put the CSS and JS from src/ into one dist/index.html, and copy sw.js and icon.png next to it.
Run:  python3 build.py
Netlify publishes the dist/ folder as it is. There is no build step on Netlify."""
import os, re, shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, DIST = os.path.join(ROOT, "src"), os.path.join(ROOT, "dist")
os.makedirs(DIST, exist_ok=True)


def read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return f.read()


js = "\n".join(read(n) for n in ("data.js", "app1.js", "app2.js"))
assert "</script" not in js.lower(), "closing script tag inside JS"
html = read("shell.html").replace("/*__CSS__*/", read("style.css")).replace("/*__JS__*/", js)
with open(os.path.join(DIST, "index.html"), "w", encoding="utf-8") as f:
    f.write(html)
for name in ("sw.js", "icon.png"):
    shutil.copy(os.path.join(SRC, name), os.path.join(DIST, name))
# version.txt lets anyone check which release is live: https://pumpity.netlify.app/version.txt
ver = re.search(r"const APP_VER = '([^']+)'", read("data.js")).group(1)
with open(os.path.join(DIST, "version.txt"), "w", encoding="utf-8") as f:
    f.write("Pumpity " + ver + "\n")

print("built", {n: os.path.getsize(os.path.join(DIST, n)) for n in sorted(os.listdir(DIST))})
