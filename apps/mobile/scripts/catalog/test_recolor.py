"""Tests del recolor sobre imágenes sintéticas generadas acá (nunca imágenes del proveedor).

Uso: ~/Developer/OWNLEVEL-local/catalog-venv/bin/python -m unittest discover -s scripts/catalog -p 'test_*.py'
(lo corre también el test de Jest `src/catalog/catalog-recolor.test.ts` cuando el entorno existe).
"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import recolor  # noqa: E402

BG = (214, 241, 252)
DARK = (39, 39, 42)
FIGURE = (40, 60, 120)
HOLE_SIZE = 6  # 36 px: hueco de fondo encerrado, se rellena (>= ENCLOSED_MIN_AREA)
SPECK = (25, 25)  # 2x2 = 4 px: mota encerrada, queda como está


def synthetic(width=40, height=40, jitter=True):
    """Fondo celeste con ruido leve, una figura sólida con un borde antialias y un hueco cerrado de fondo adentro."""
    pixels = []
    for y in range(height):
        for x in range(width):
            p = BG
            if jitter:
                p = (BG[0] + (x + y) % 3 - 1, BG[1] + (x * y) % 3 - 1, BG[2] + (x % 2))
            inside = 10 <= x < 30 and 10 <= y < 30
            edge = (x in (9, 30) and 9 <= y <= 30) or (y in (9, 30) and 9 <= x <= 30)
            hole = (17 <= x < 17 + HOLE_SIZE and 17 <= y < 17 + HOLE_SIZE) or (
                SPECK[0] <= x < SPECK[0] + 2 and SPECK[1] <= y < SPECK[1] + 2)
            if inside and not hole:
                p = FIGURE
            elif edge:
                p = tuple((BG[c] + FIGURE[c]) // 2 for c in range(3))  # mezcla 50 % (antialias)
            elif hole:
                p = BG
            pixels.append(p)
    return pixels, width, height


class RecolorTest(unittest.TestCase):
    def test_background_from_border_median(self):
        pixels, w, h = synthetic(jitter=False)
        self.assertEqual(recolor.background_color(pixels, w, h), BG)

    def test_fills_background_connected_to_border(self):
        pixels, w, h = synthetic()
        out, stats = recolor.recolor_pixels(pixels, w, h, DARK)
        self.assertEqual(out[0], DARK)
        self.assertEqual(out[w * h - 1], DARK)
        self.assertEqual(out[5 * w + 35], DARK)
        self.assertGreater(stats["filled"], 0.6)

    def test_figure_untouched(self):
        pixels, w, h = synthetic()
        out, _ = recolor.recolor_pixels(pixels, w, h, DARK)
        for y in range(10, 30):
            for x in range(10, 30):
                index = y * w + x
                if pixels[index] == FIGURE:
                    self.assertEqual(out[index], FIGURE)

    def test_enclosed_hole_is_filled_but_small_speck_is_kept_and_reported(self):
        self.assertGreaterEqual(HOLE_SIZE * HOLE_SIZE, recolor.ENCLOSED_MIN_AREA)
        pixels, w, h = synthetic(jitter=False)
        out, stats = recolor.recolor_pixels(pixels, w, h, DARK)
        self.assertEqual(out[19 * w + 19], DARK)
        self.assertEqual(out[SPECK[1] * w + SPECK[0]], BG)
        self.assertAlmostEqual(stats["enclosedFilled"], round(HOLE_SIZE * HOLE_SIZE / (w * h), 4))
        self.assertAlmostEqual(stats["enclosedBackground"], round(4 / (w * h), 4))

    def test_enclosed_min_area_is_configurable(self):
        pixels, w, h = synthetic(jitter=False)
        out, stats = recolor.recolor_pixels(pixels, w, h, DARK, enclosed_min_area=10_000)
        self.assertEqual(out[19 * w + 19], BG)
        self.assertEqual(stats["enclosedFilled"], 0)

    def test_antialias_edge_shifts_toward_dark_but_keeps_figure_part(self):
        pixels, w, h = synthetic(jitter=False)
        out, stats = recolor.recolor_pixels(pixels, w, h, DARK, tolerance=28)
        edge = 9 * w + 20
        original = pixels[edge]
        shifted = out[edge]
        self.assertGreater(stats["softened"], 0)
        # Mezcla 50 % fondo / figura → 50 % oscuro / figura (± redondeo).
        expected = tuple((DARK[c] + FIGURE[c]) / 2 for c in range(3))
        self.assertTrue(all(abs(shifted[c] - expected[c]) <= 2 for c in range(3)), (original, shifted, expected))

    def test_background_fraction_projection(self):
        self.assertEqual(recolor.background_fraction(BG, FIGURE, BG), 1.0)
        self.assertEqual(recolor.background_fraction(FIGURE, FIGURE, BG), 0.0)
        self.assertEqual(recolor.background_fraction((100, 100, 100), None, BG), 0.0)

    def test_does_not_mutate_input(self):
        pixels, w, h = synthetic()
        copy = list(pixels)
        recolor.recolor_pixels(pixels, w, h, DARK)
        self.assertEqual(pixels, copy)

    def test_rejects_inconsistent_size(self):
        with self.assertRaises(ValueError):
            recolor.recolor_pixels([BG] * 10, 4, 4, DARK)

    def test_parse_hex(self):
        self.assertEqual(recolor.parse_hex("#27272A"), (39, 39, 42))
        with self.assertRaises(ValueError):
            recolor.parse_hex("#123")

    def test_file_roundtrip_with_pillow(self):
        try:
            from PIL import Image
        except ImportError:  # pragma: no cover - el entorno sin Pillow solo corre los tests puros
            self.skipTest("Pillow no disponible")
        recolor.check_pillow()
        with tempfile.TemporaryDirectory() as folder:
            source = os.path.join(folder, "in.webp")
            target = os.path.join(folder, "out.webp")
            image = Image.new("RGB", (recolor.SIZE, recolor.SIZE), BG)
            for x in range(200, 312):
                for y in range(150, 400):
                    image.putpixel((x, y), FIGURE)
            image.save(source, format="WEBP", lossless=True)
            stats = recolor.recolor_file(source, target, DARK, recolor.DEFAULT_TOLERANCE)
            with Image.open(target) as result:
                self.assertEqual(result.size, (recolor.SIZE, recolor.SIZE))
                corner = result.convert("RGB").getpixel((5, 5))
                center = result.convert("RGB").getpixel((256, 270))
            self.assertTrue(all(abs(corner[c] - DARK[c]) <= 6 for c in range(3)))
            self.assertTrue(all(abs(center[c] - FIGURE[c]) <= 8 for c in range(3)))
            self.assertEqual(stats["background"], "#D6F1FC")

    def test_file_rejects_wrong_size(self):
        try:
            from PIL import Image
        except ImportError:  # pragma: no cover
            self.skipTest("Pillow no disponible")
        with tempfile.TemporaryDirectory() as folder:
            source = os.path.join(folder, "in.webp")
            Image.new("RGB", (100, 100), BG).save(source, format="WEBP")
            with self.assertRaises(SystemExit):
                recolor.recolor_file(source, os.path.join(folder, "out.webp"), DARK, recolor.DEFAULT_TOLERANCE)


if __name__ == "__main__":
    unittest.main()
