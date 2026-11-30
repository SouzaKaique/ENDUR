"""
Gera os ícones PNG do ENDUR a partir das mesmas formas do icons/icon.svg.

Como rodar (na pasta ENDUR, no PowerShell):
    python -m pip install pillow
    python tools/make_icons.py

Saída em icons/:
    apple-touch-icon.png  (180x180, sem transparência)
    icon-192.png          (192x192)
    icon-512.png          (512x512)
    icon-maskable-512.png (512x512, símbolo menor = margem de segurança)
"""
from pathlib import Path

from PIL import Image, ImageDraw

BG = (16, 17, 20)        # #101114
ORANGE = (255, 106, 43)  # #ff6a2b
SUPERSAMPLE = 4          # desenha grande e reduz, para bordas suaves

OUT = Path(__file__).resolve().parent.parent / "icons"


def draw_icon(size: int, symbol_scale: float = 1.0) -> Image.Image:
    big = size * SUPERSAMPLE
    img = Image.new("RGB", (big, big), BG)
    d = ImageDraw.Draw(img)

    # Coordenadas no espaço 512x512 do SVG, escaladas a partir do centro
    k = big / 512

    def t(x: float, y: float) -> tuple[float, float]:
        return ((256 + (x - 256) * symbol_scale) * k, (262 + (y - 262) * symbol_scale) * k)

    def s(v: float) -> float:
        return v * symbol_scale * k

    # alça: anel oval (rx=112, ry=86, traço 38)
    cx, cy = t(256, 196)
    rx, ry, w = s(112), s(86), s(19)
    d.ellipse([cx - rx - w, cy - ry - w, cx + rx + w, cy + ry + w], fill=ORANGE)
    d.ellipse([cx - rx + w, cy - ry + w, cx + rx - w, cy + ry - w], fill=BG)

    # corpo
    bx, by = t(256, 318)
    br = s(120)
    d.ellipse([bx - br, by - br, bx + br, by + br], fill=ORANGE)

    # base
    x0, y0 = t(176, 414)
    x1, y1 = t(336, 444)
    d.rounded_rectangle([x0, y0, x1, y1], radius=s(12), fill=ORANGE)

    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    targets = [
        ("apple-touch-icon.png", 180, 1.0),
        ("icon-192.png", 192, 1.0),
        ("icon-512.png", 512, 1.0),
        ("icon-maskable-512.png", 512, 0.72),  # cabe no círculo seguro de 80%
    ]
    for name, size, scale in targets:
        path = OUT / name
        draw_icon(size, scale).save(path, "PNG", optimize=True)
        print(f"ok  {path.relative_to(OUT.parent)}  ({size}x{size})")


if __name__ == "__main__":
    main()
