import base64
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS = ROOT / "assets"


def read(p):
    return p.read_text(encoding="utf-8")


def main():
    css = read(SRC / "base.css") + "\n" + read(SRC / "app.css")
    font_b64 = read(ASSETS / "manrope-latin.b64").strip()
    css = css.replace("__MANROPE__", font_b64)

    html = (
        read(SRC / "head.html")
        + "\n"
        + read(SRC / "screens-2.html")
        + "\n"
        + read(SRC / "screens-3.html")
    )
    html = html.replace("<!--__SPRITE__-->", read(SRC / "sprite.html"))
    html = html.replace("/*__CSS__*/", css)
    html = html.replace("/*__JS__*/", read(SRC / "app.js"))

    out = ROOT / "tesla-insight-v3.html"
    out.write_text(html, encoding="utf-8")
    print("built", out.name, f"{out.stat().st_size/1024:.1f} KB")


if __name__ == "__main__":
    main()
