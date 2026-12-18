#!/usr/bin/env python3
"""F4.1 · Variante oscura de las ilustraciones del catálogo (contrato §3.5, D5 b; decisiones 2 a y 3 a).

Recolorea el fondo uniforme de cada ilustración a un tono oscuro neutro de la paleta (lo pasa el script de
importación desde los tokens de marca). Es recolor, permitido por el término 4 de la licencia del proveedor:
no quita el fondo, no amplía, no cambia la figura.

Algoritmo, puro y determinista:
1. Color de fondo = mediana por canal de los píxeles del borde.
2. Máscara = relleno desde los bordes (4 vecinos) de los píxeles a distancia RGB <= tolerancia del fondo.
   Además, los huecos de fondo encerrados por la figura o el aparato (entre brazo y torso, dentro de un marco)
   se rellenan igual si tienen al menos ENCLOSED_MIN_AREA píxeles: son fondo, y en oscuro quedarían como manchas
   celestes. Las motas más chicas quedan como están (pueden ser brillos de la figura); se informa cuántos píxeles.
3. Borde suave (antialias): cada píxel fuera de la máscara que la toca se modela como mezcla del fondo con el
   píxel de figura vecino más lejano del fondo; la fracción de fondo estimada se corre hacia el tono oscuro en la
   misma proporción. La figura (lo que no toca la máscara) no se toca.

Se ejecuta solo en la copia local ignorada por git, con Pillow fijado, en un entorno virtual fuera del repo
(`~/Developer/OWNLEVEL-local/catalog-venv`). Nunca procesa ni escribe nada dentro de git.

Uso: python recolor.py --dark '#27272A' --jobs jobs.json   (jobs: [[entrada, salida], ...]; imprime JSON por línea)
     python recolor.py --check                            (verifica la versión de Pillow)
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import deque
from typing import Sequence

PILLOW_VERSION = "13.0.0"
SIZE = 512
DEFAULT_TOLERANCE = 28.0
ENCLOSED_MIN_AREA = 32
WEBP_QUALITY = 90

Pixel = tuple[int, int, int]


def parse_hex(value: str) -> Pixel:
    text = value.strip().lstrip("#")
    if len(text) != 6:
        raise ValueError(f"color inválido: {value}")
    return (int(text[0:2], 16), int(text[2:4], 16), int(text[4:6], 16))


def distance(a: Pixel, b: Pixel) -> float:
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) ** 0.5


def border_indices(width: int, height: int) -> list[int]:
    seen: set[int] = set()
    out: list[int] = []
    for x in range(width):
        for index in (x, (height - 1) * width + x):
            if index not in seen:
                seen.add(index)
                out.append(index)
    for y in range(height):
        for index in (y * width, y * width + width - 1):
            if index not in seen:
                seen.add(index)
                out.append(index)
    return out


def background_color(pixels: Sequence[Pixel], width: int, height: int) -> Pixel:
    border = [pixels[i] for i in border_indices(width, height)]
    channels = []
    for channel in range(3):
        values = sorted(p[channel] for p in border)
        channels.append(values[len(values) // 2])
    return (channels[0], channels[1], channels[2])


def background_fraction(pixel: Pixel, figure: Pixel | None, bg: Pixel) -> float:
    """Fracción de fondo de un píxel de borde, modelado como mezcla de `bg` y `figure` (proyección, 0..1)."""
    if figure is None or distance(figure, bg) <= distance(pixel, bg):
        return 0.0
    axis = tuple(bg[c] - figure[c] for c in range(3))
    length = sum(a * a for a in axis)
    if length == 0:
        return 0.0
    along = sum((pixel[c] - figure[c]) * axis[c] for c in range(3)) / length
    return max(0.0, min(1.0, along))


def _component(start: int, width: int, height: int, eligible: list[bool], seen: bytearray) -> list[int]:
    """Componente 4-conexa de píxeles elegibles desde `start`; marca `seen`."""
    seen[start] = 1
    queue: deque[int] = deque([start])
    out: list[int] = []
    while queue:
        index = queue.popleft()
        out.append(index)
        x, y = index % width, index // width
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < width and 0 <= ny < height:
                n = ny * width + nx
                if eligible[n] and not seen[n]:
                    seen[n] = 1
                    queue.append(n)
    return out


def recolor_pixels(
    pixels: Sequence[Pixel], width: int, height: int, dark: Pixel, tolerance: float = DEFAULT_TOLERANCE,
    enclosed_min_area: int = ENCLOSED_MIN_AREA,
) -> tuple[list[Pixel], dict]:
    """Devuelve los píxeles nuevos y estadísticas. No modifica la entrada."""
    if len(pixels) != width * height:
        raise ValueError("tamaño de píxeles inconsistente")
    bg = background_color(pixels, width, height)
    dist = [distance(p, bg) for p in pixels]
    eligible = [d <= tolerance for d in dist]
    mask = bytearray(width * height)
    seen = bytearray(width * height)
    for index in border_indices(width, height):
        if eligible[index] and not seen[index]:
            for n in _component(index, width, height, eligible, seen):
                mask[n] = 1
    from_border = sum(mask)
    enclosed = enclosed_filled = 0
    for index in range(width * height):
        if eligible[index] and not seen[index]:
            component = _component(index, width, height, eligible, seen)
            if len(component) >= enclosed_min_area:
                for n in component:
                    mask[n] = 1
                enclosed_filled += len(component)
            else:
                enclosed += len(component)

    shift = (dark[0] - bg[0], dark[1] - bg[1], dark[2] - bg[2])
    out = list(pixels)
    filled = softened = 0
    for index, inside in enumerate(mask):
        if inside:
            out[index] = dark
            filled += 1
            continue
        x, y = index % width, index // width
        touches = False
        figure = -1
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1),
                       (x - 1, y - 1), (x + 1, y - 1), (x - 1, y + 1), (x + 1, y + 1)):
            if 0 <= nx < width and 0 <= ny < height:
                n = ny * width + nx
                if mask[n]:
                    touches = touches or (nx == x or ny == y)
                elif figure < 0 or dist[n] > dist[figure]:
                    figure = n
        if not touches:
            continue
        weight = background_fraction(pixels[index], pixels[figure] if figure >= 0 else None, bg)
        if weight <= 0:
            continue
        p = pixels[index]
        out[index] = tuple(max(0, min(255, round(p[c] + weight * shift[c])))
                           for c in range(3))  # type: ignore[assignment]
        softened += 1
    total = width * height
    stats = {
        "background": "#%02X%02X%02X" % bg,
        "filled": round(filled / total, 4),
        "fromBorder": round(from_border / total, 4),
        "enclosedFilled": round(enclosed_filled / total, 4),
        "softened": round(softened / total, 4),
        "enclosedBackground": round(enclosed / total, 4),
    }
    return out, stats


def check_pillow():
    import PIL  # noqa: PLC0415

    if PIL.__version__ != PILLOW_VERSION:
        raise SystemExit(f"Pillow {PIL.__version__} instalado; el script fija {PILLOW_VERSION}.")
    from PIL import features  # noqa: PLC0415

    if not features.check("webp"):
        raise SystemExit("Pillow sin soporte WebP.")
    return PIL


def recolor_file(source: str, target: str, dark: Pixel, tolerance: float) -> dict:
    from PIL import Image  # noqa: PLC0415

    with Image.open(source) as image:
        if image.size != (SIZE, SIZE):
            raise SystemExit(f"{source}: {image.size[0]}x{image.size[1]}, se esperaba {SIZE}x{SIZE}.")
        rgb = image.convert("RGB")
    width, height = rgb.size
    pixels = list(rgb.get_flattened_data())
    out, stats = recolor_pixels(pixels, width, height, dark, tolerance)
    result = Image.new("RGB", (width, height))
    result.putdata(out)
    result.save(target, format="WEBP", quality=WEBP_QUALITY, method=6)
    return {"source": source, "target": target, "width": width, "height": height, **stats}


def main(argv: Sequence[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--dark")
    parser.add_argument("--jobs")
    parser.add_argument("--tolerance", type=float, default=DEFAULT_TOLERANCE)
    args = parser.parse_args(argv)
    check_pillow()
    if args.check:
        print(json.dumps({"pillow": PILLOW_VERSION, "size": SIZE, "tolerance": args.tolerance}))
        return 0
    if not args.dark or not args.jobs:
        parser.error("--dark y --jobs son obligatorios")
    dark = parse_hex(args.dark)
    with open(args.jobs, encoding="utf-8") as handle:
        jobs = json.load(handle)
    for source, target in jobs:
        print(json.dumps(recolor_file(source, target, dark, args.tolerance)), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
