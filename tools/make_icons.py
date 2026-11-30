"""
Gera os ícones PNG do ENDUR: fundo laranja em degradê com kettlebell claro.
O desenho é o mesmo do icons/icon.svg.

Como rodar (na pasta ENDUR, no PowerShell):
    python -m pip install pillow
    python tools/make_icons.py

Saída:
    icons/apple-touch-icon.png  (180x180, sem transparência)
    apple-touch-icon.png        (cópia na raiz, que o iPhone também procura)
    icons/icon-192.png          (192x192)
    icons/icon-512.png          (512x512)
    icons/icon-maskable-512.png (512x512, símbolo menor = margem de segurança)
"""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
SS = 4  # supersampling

BG_A = (255, 140, 66)    # topo-esquerda
BG_B = (226, 58, 12)     # base-direita
BELL_TOP = (255, 255, 255)
BELL_BOTTOM = (255, 228, 212)


def diagonal_gradient(size: int, a, b) -> Image.Image:
    small = 128
    img = Image.new("RGB", (small, small))
    px = img.load()
    for y in range(small):
        for x in range(small):
            t = min(1.0, max(0.0, (x * 0.45 + y * 0.85) / (small * 1.3)))
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img.resize((size, size), Image.BICUBIC)


def vertical_gradient(size: int, top, bottom, y0: float, y1: float) -> Image.Image:
    col = Image.new("RGB", (1, size))
    for y in range(size):
        t = 0.0 if y <= y0 else 1.0 if y >= y1 else (y - y0) / (y1 - y0)
        col.putpixel((0, y), tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return col.resize((size, size))


def draw_icon(size: int, scale: float = 1.0) -> Image.Image:
    big = size * SS
    k = big / 512

    def P(x, y):
        return ((256 + (x - 256) * scale) * k, (276 + (y - 276) * scale) * k)

    def L(v):
        return v * scale * k

    def box(x0, y0, x1, y1):
        a, b = P(x0, y0)
        c, d = P(x1, y1)
        return [a, b, c, d]

    img = diagonal_gradient(big, BG_A, BG_B)

    # brilho suave no topo do fundo
    glow = Image.new("L", (big, big), 0)
    ImageDraw.Draw(glow).ellipse([-big * 0.3, -big * 0.75, big * 1.3, big * 0.45], fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(big * 0.08)).point(lambda v: int(v * 0.22))
    img.paste(Image.new("RGB", (big, big), (255, 255, 255)), (0, 0), glow)

    # máscara do kettlebell
    mask = Image.new("L", (big, big), 0)
    m = ImageDraw.Draw(mask)
    m.rounded_rectangle(box(156, 96, 356, 268), radius=L(90), fill=255)   # alça
    m.rounded_rectangle(box(202, 138, 310, 268), radius=L(52), fill=0)    # janela da alça
    m.ellipse(box(132, 186, 380, 434), fill=255)                          # corpo
    m.rectangle(box(100, 414, 412, 460), fill=0)                          # corta a base
    m.rounded_rectangle(box(184, 402, 328, 428), radius=L(11), fill=255)  # base reta

    # sombra projetada
    sh = mask.filter(ImageFilter.GaussianBlur(L(16)))
    sh = ImageChops.offset(sh, 0, round(L(16))).point(lambda v: int(v * 0.32))
    img.paste(Image.new("RGB", (big, big), (120, 24, 0)), (0, 0), sh)

    # kettlebell em degradê claro
    _, y0 = P(0, 96)
    _, y1 = P(0, 428)
    img.paste(vertical_gradient(big, BELL_TOP, BELL_BOTTOM, y0, y1), (0, 0), mask)

    # "E" de ENDUR vazado no corpo
    e = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(e)
    d.rounded_rectangle(box(222, 262, 246, 368), radius=L(6), fill=255)  # haste
    d.rounded_rectangle(box(222, 262, 296, 284), radius=L(6), fill=255)  # topo
    d.rounded_rectangle(box(222, 304, 284, 326), radius=L(6), fill=255)  # meio
    d.rounded_rectangle(box(222, 346, 296, 368), radius=L(6), fill=255)  # base
    e = ImageChops.multiply(e, mask)
    img.paste(diagonal_gradient(big, BG_A, BG_B), (0, 0), e)

    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    targets = [
        (OUT / "apple-touch-icon.png", 180, 1.0),
        (ROOT / "apple-touch-icon.png", 180, 1.0),
        (OUT / "icon-192.png", 192, 1.0),
        (OUT / "icon-512.png", 512, 1.0),
        (OUT / "icon-maskable-512.png", 512, 0.76),
    ]
    for path, size, scale in targets:
        draw_icon(size, scale).convert("RGB").save(path, "PNG", optimize=True)
        print(f"ok  {path.relative_to(ROOT)}  ({size}x{size})")


if __name__ == "__main__":
    main()
