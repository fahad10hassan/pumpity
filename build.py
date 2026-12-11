"""Build Pumpity from src/ into two pages that share everything but where the data is kept.

  dist/index.html      the web app (pumpity.netlify.app): Firebase for backup. Netlify publishes dist/ as it is.
  artifact/index.html  the page that lives inside Claude: Claude's own database, so Claude can read and write the data.

Run:  python3 build.py"""
import os, re, shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, DIST, ART = os.path.join(ROOT, "src"), os.path.join(ROOT, "dist"), os.path.join(ROOT, "artifact")
os.makedirs(DIST, exist_ok=True)
os.makedirs(ART, exist_ok=True)

SEARCH = ("Pumpity is a personal gym training tracker. A person ticks off the sets of each day's workout with a rest timer, "
          "finishes and locks each exercise, keeps a list of personal records, and logs daily weight, calories and steps against targets. "
          "Dark phone-sized screen with an orange accent. Also called a workout log, lifting tracker or fitness diary.")


def read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return f.read()


def page(target):
    cloud = "cloud_web.js" if target == "web" else "cloud_claude.js"
    js = "const TARGET = '%s';\n" % target + "\n".join(read(n) for n in ("data.js", "app1.js", cloud, "app2.js"))
    assert "</script" not in js.lower(), "closing script tag inside JS"
    html = read("shell.html").replace("/*__CSS__*/", read("style.css")).replace("/*__JS__*/", js)
    if target == "claude":
        # Inside Claude there is no home screen icon and no offline file; the page needs a search line instead.
        for line in ('<link rel="apple-touch-icon" href="icon.png">\n', '<link rel="icon" type="image/png" href="icon.png">\n'):
            assert line in html
            html = html.replace(line, "")
        assert len(SEARCH) < 600 and "<title>Pumpity</title>\n" in html
        html = html.replace("<title>Pumpity</title>\n", '<title>Pumpity</title>\n<meta name="claude:search" content="%s">\n' % SEARCH)
        html = re.sub(r"\n     Needs two small files next to it:[^\n]*", "\n     This copy runs inside Claude and keeps its data in the page's own database. -->", html, count=1)
        assert html.index("-->") < html.index("<html"), "the opening comment must close before the page starts"
    return html


with open(os.path.join(DIST, "index.html"), "w", encoding="utf-8") as f:
    f.write(page("web"))
for name in ("sw.js", "icon.png"):
    shutil.copy(os.path.join(SRC, name), os.path.join(DIST, name))
# version.txt lets anyone check which release is live: https://pumpity.netlify.app/version.txt
ver = re.search(r"const APP_VER = '([^']+)'", read("data.js")).group(1)
with open(os.path.join(DIST, "version.txt"), "w", encoding="utf-8") as f:
    f.write("Pumpity " + ver + "\n")
with open(os.path.join(ART, "index.html"), "w", encoding="utf-8") as f:
    f.write(page("claude"))

print("built", {n: os.path.getsize(os.path.join(DIST, n)) for n in sorted(os.listdir(DIST))},
      {"artifact/index.html": os.path.getsize(os.path.join(ART, "index.html"))})
