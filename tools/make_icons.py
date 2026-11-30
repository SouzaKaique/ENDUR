"""
Gera os ícones PNG do ENDUR (kettlebell laranja com degradê sobre fundo grafite).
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
SS = 4  # supersampling para bordas suaves

BG_CENTER = (34, 36, 43)   # brilho sutil no centro
BG_EDGE = (16, 17, 20)     # #101114
OR_TOP = (255, 146, 84)    # laranja claro
OR_BOTTOM = (240, 78, 24)  # laranja escuro (#ff6a2b no meio)


def radial_bg(size: int) -> Image.Image:
    """Fundo grafite com um brilho radial suave atrás do símbolo."""
    small = 64
    img = Image.new("RGB", (small, small))
    px = img.load()
    c = small / 2
    for y in range(small):
        for x in range(small):
            d = min(1.0, (((x - c) ** 2 + (y - c * 0.9) ** 2) ** 0.5) / (small * 0.62))
            px[x, y] = tuple(round(BG_CENTER[i] + (BG_EDGE[i] - BG_CENTER[i]) * d) for i in range(3))
    return img.resize((size, size), Image.BICUBIC)


def vertical_gradient(size: int, top, bottom, y0: float, y1: float) -> Image.Image:
    grad = Image.new("RGB", (1, 256))
    for i in range(256):
        t = i / 255
        grad.putpixel((0, i), tuple(round(top[k] + (bottom[k] - top[k]) * t) for k in range(3)))
    h = max(1, round(y1 - y0))
    strip = grad.resize((size, h), Image.BICUBIC)
    full = Image.new("RGB", (size, size), bottom)
    full.paste(Image.new("RGB", (size, max(0, round(y0))), top), (0, 0))
    full.paste(strip, (0, max(0, round(y0))))
    return full


def draw_icon(size: int, scale: float = 1.0) -> Image.Image:
    big = size * SS
    k = big / 512

    # converte coordenadas do espaço 512 (centro em 256, 280) aplicando a escala
    def P(x, y):
        return ((256 + (x - 256) * scale) * k, (280 + (y - 280) * scale) * k)

    def L(v):
        return v * scale * k

    def box(x0, y0, x1, y1):
        a, b = P(x0, y0)
        c, d = P(x1, y1)
        return [a, b, c, d]

    # ---- máscara do kettlebell ----
    mask = Image.new("L", (big, big), 0)
    m = ImageDraw.Draw(mask)
    # alça (formato de estádio) com janela
    m.rounded_rectangle(box(146, 84, 366, 270), radius=L(96), fill=255)
    m.rounded_rectangle(box(196, 130, 316, 270), radius=L(58), fill=0)
    # corpo
    m.ellipse(box(122, 182, 390, 450), fill=255)
    # base reta
    m.rectangle(box(100, 430, 412, 470), fill=0)
    m.rounded_rectangle(box(176, 418, 336, 446), radius=L(12), fill=255)

    img = radial_bg(big)

    # sombra suave sob o símbolo
    shadow = mask.filter(ImageFilter.GaussianBlur(L(18)))
    shadow = ImageChops.offset(shadow, 0, round(L(14)))
    img.paste(Image.new("RGB", (big, big), (0, 0, 0)), (0, 0), shadow.point(lambda v: int(v * 0.55)))

    # preenchimento em degradê
    _, top_y = P(0, 84)
    _, bot_y = P(0, 446)
    fill = vertical_gradient(big, OR_TOP, OR_BOTTOM, top_y, bot_y)
    img.paste(fill, (0, 0), mask)

    # brilho no corpo (reflexo no canto superior esquerdo)
    hl = Image.new("L", (big, big), 0)
    ImageDraw.Draw(hl).ellipse(box(168, 220, 262, 300), fill=255)
    hl = hl.filter(ImageFilter.GaussianBlur(L(16)))
    hl = ImageChops.multiply(hl, mask).point(lambda v: int(v * 0.35))
    img.paste(Image.new("RGB", (big, big), (255, 230, 210)), (0, 0), hl)

    # faixa escura discreta perto da base (dá volume)
    band = Image.new("L", (big, big), 0)
    ImageDraw.Draw(band).ellipse(box(150, 360, 362, 470), fill=255)
    band = band.filter(ImageFilter.GaussianBlur(L(22)))
    band = ImageChops.multiply(band, mask).point(lambda v: int(v * 0.25))
    img.paste(Image.new("RGB", (big, big), (120, 30, 0)), (0, 0), band)

    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    targets = [
        (OUT / "apple-touch-icon.png", 180, 1.0),
        (ROOT / "apple-touch-icon.png", 180, 1.0),
        (OUT / "icon-192.png", 192, 1.0),
        (OUT / "icon-512.png", 512, 1.0),
        (OUT / "icon-maskable-512.png", 512, 0.74),  # cabe no círculo seguro de 80%
    ]
    for path, size, scale in targets:
        draw_icon(size, scale).convert("RGB").save(path, "PNG", optimize=True)
        print(f"ok  {path.relative_to(ROOT)}  ({size}x{size})")


if __name__ == "__main__":
    main()
