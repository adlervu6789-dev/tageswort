#!/usr/bin/env python3
"""Tạo hình cây cho chủ đề Bình minh và Cực quang từ 4 ảnh cây gốc (nền xanh rừng).

Cách chạy: python3 scripts/rank_theme_trees.py <thư mục 04-Cay-Yggdrasil>   (cần Pillow và numpy)
Chỉ đổi màu trời, núi, nước; giữ nguyên cây và gò đất. Kết quả: img/rank/v1/CAY-<n>-<chủ đề>-<chiều rộng>.webp.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE = (1536, 1024)
WIDTHS = (480, 768, 1536)
NAMES = ("CAY-1-Mam-non", "CAY-2-Cay-non", "CAY-3-Co-thu", "CAY-4-Tan-vang")
# Gò đất nằm cùng chỗ trong cả 4 ảnh (toạ độ theo khung 768 × 512).
ISLAND = [(128, 388), (170, 364), (240, 346), (310, 336), (370, 328), (440, 334), (520, 350), (600, 370), (652, 388)]

# Đường bao rộng quanh cây lớn (ảnh 3 và 4), để không lẫn mây và sườn núi.
BIG_TREE = [(145, 185), (215, 100), (310, 50), (410, 22), (510, 75), (595, 130), (645, 185), (625, 222), (560, 250), (470, 254), (432, 262),
            (432, 288), (500, 304), (600, 345), (655, 392), (130, 392), (200, 332), (300, 296), (330, 262), (250, 248), (160, 225)]


def rgb(*values):
    return np.array(values, np.float32) / 255


def as_image(mask):
    return Image.fromarray((np.clip(mask, 0, 1) * 255).astype("uint8"))


def blur(mask, radius):
    return np.asarray(as_image(mask).filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255


def cool_mask(a):
    """1 = màu lạnh hoặc tối (trời, núi, nước); 0 = cây, đất, ánh vàng."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    top, low = a.max(-1), a.min(-1)
    d = top - low + 1e-6
    hue = np.where(top == r, ((g - b) / d) % 6, np.where(top == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    sat = d / (top + 1e-6)
    cool = np.clip((hue - 95) / 35, 0, 1) * np.clip((sat - .06) / .12, 0, 1)
    dark = np.clip((.16 - top) / .10, 0, 1) * .75
    grey = np.clip((.16 - sat) / .10, 0, 1) * .7
    return blur(np.maximum(cool, np.maximum(dark, grey)), 2.4)


def tree_mask(images, index):
    """Vùng cây và gò đất. Ba ảnh sau chung một cảnh nền, nên phần khác nhau chính là cây."""
    w, h = SIZE
    k = w / 768
    island = Image.new("L", SIZE)
    ImageDraw.Draw(island).polygon([(x * k, y * k) for x, y in ISLAND] + [(640 * k, 394 * k), (140 * k, 394 * k)], fill=255)
    mask = np.asarray(island, np.float32) / 255
    a = images[index]
    if index >= 2:
        diff = (np.abs(a - images[1]).max(-1) > .19).astype(np.float32)
        shape = Image.new("L", SIZE)
        ImageDraw.Draw(shape).polygon([(x * k, y * k) for x, y in BIG_TREE], fill=255)
        box = np.asarray(shape, np.float32) / 255
        im = as_image(diff * box).filter(ImageFilter.MedianFilter(5))
        im = im.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
        # Bỏ vụn nhỏ (sương, sườn núi) nằm ngoài tán cây.
        solid = blur(np.asarray(im, np.float32) / 255, 14) > .42
        part = np.asarray(im, np.float32) / 255 * solid
        # Khoảng trời lộ giữa các cành: xanh lam đều màu, còn lá thì xanh lục hoặc vàng.
        soft = np.asarray(as_image(a).filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
        sr, sg, sb = soft[..., 0], soft[..., 1], soft[..., 2]
        grain = blur(np.clip(np.abs(a - soft).max(-1) * 8, 0, 1), 4)
        sky = np.clip((sb / (sg + .01) - .86) / .06, 0, 1) * np.clip((sb / (sr + .01) - 1.5) / .3, 0, 1)
        sky = sky * np.clip((sb - .12) / .06, 0, 1) * np.clip((.42 - grain) / .12, 0, 1)
        mask = np.maximum(mask, part * (1 - sky))
    else:
        # Cây nhỏ: màu lá và thân (lục, nâu) khác hẳn trời lam hoặc hồng phía sau.
        top, bottom, left, right = (.40, .67, .38, .60) if index == 0 else (.27, .68, .35, .66)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        part = np.clip((g / (b + .02) - (1.35 if index == 0 else .86)) / .1, 0, 1) * np.clip((g / (r + .02) - (.98 if index == 0 else .62)) / .06, 0, 1)
        box = np.zeros_like(part)
        box[int(top * h):int(bottom * h), int(left * w):int(right * w)] = 1
        if index == 1:  # dưới tán chỉ còn thân cây
            box[int(.485 * h):, :int(.45 * w)] = 0
            box[int(.485 * h):, int(.53 * w):] = 0
        mask = np.maximum(mask, part * box)
    return blur(mask, 1.2)


def ramp(light, *stops):
    out = np.zeros(light.shape[:2] + (3,), np.float32)
    points = [p for p, _ in stops]
    for c in range(3):
        out[..., c] = np.interp(light[..., 0], points, [s[c] for _, s in stops])
    return out


def recolour(images, index, theme):
    a = images[index]
    light = (a @ np.array([.25, .6, .15], np.float32))[..., None]
    keep = (1 - cool_mask(a))[..., None]
    tree = tree_mask(images, index)[..., None]
    if theme == "cuc-quang":
        back = ramp(light, (0, rgb(13, 16, 40)), (.4, rgb(66, 62, 140)), (1, rgb(196, 180, 255)))
        keep = np.maximum(keep, tree * .8)
        return a * keep + back * (1 - keep)
    h = light.shape[0]
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    back = ramp(light, (0, rgb(128, 130, 124)), (.05, rgb(176, 166, 160)), (.13, rgb(226, 204, 186)), (.3, rgb(246, 226, 202)), (1, rgb(255, 250, 238)))
    glow = np.clip(1 - np.abs(y - .46) / .4, 0, 1) * .28
    back = back * (1 - glow) + rgb(255, 226, 190) * glow
    warm = np.clip(a ** .8 * 1.08, 0, 1)
    water = np.clip((y - .765) / .02, 0, 1)
    keep = np.maximum(tree, keep * water * .7)
    if index == 0:  # ảnh mầm non có sẵn mây hồng, giữ lại
        keep = np.maximum(keep, (1 - cool_mask(a))[..., None] * (1 - water) * np.clip(light * 1.6, 0, 1) * .8)
    return warm * keep + back * (1 - keep)


def main(source):
    out = Path(__file__).resolve().parent.parent / "img" / "rank" / "v1"
    images = [np.asarray(Image.open(Path(source) / (n + ".png")).convert("RGB").resize(SIZE, Image.LANCZOS), np.float32) / 255 for n in NAMES]
    total = 0
    for index in range(3):  # CAY-4 lấy từ tranh của bộ nhận diện
        for theme in ("binh-minh", "cuc-quang"):
            image = as_image(recolour(images, index, theme))
            for width in WIDTHS:
                target = out / f"CAY-{index + 1}-{theme}-{width}.webp"
                image.resize((width, width * 2 // 3), Image.LANCZOS).save(target, "WEBP", quality=80, method=4)
                total += target.stat().st_size
    print(f"8 hình, tổng {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main(sys.argv[1])
