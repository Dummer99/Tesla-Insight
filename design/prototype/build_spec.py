import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS = ROOT / "assets"


def read(p):
    return p.read_text(encoding="utf-8")


def main():
    css = read(SRC / "spec.css").replace("__MANROPE__", read(ASSETS / "manrope-latin.b64").strip())
    html = read(SRC / "spec.html").replace("/*__CSS__*/", css)
    out = ROOT / "design-spec.html"
    out.write_text(html, encoding="utf-8")
    print("built", out.name, f"{out.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
