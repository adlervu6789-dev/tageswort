#!/usr/bin/env python3
"""Tạo ảnh nhẹ (WebP) cho tranh chín giới và sảnh Walhalla từ ảnh PNG gốc.

Cách chạy: python3 scripts/cuu_gioi_images.py <thư mục tranh 1.png … 9.png> <thư mục Walhalla đã giải nén>
Ảnh gốc không nằm trong repo. Thay tranh thì đổi cả tên file (trình duyệt có thể còn giữ ảnh cũ).
"""
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "img" / "cuu-gioi"
# Khung cắt quanh hình chính của từng tranh: cạnh, trái, trên (phần trăm chiều rộng ảnh gốc).
CROPS = {1: (74, 11, 18), 2: (70, 14, 28), 3: (74, 14, 6), 4: (84, 6, 12), 5: (82, 9, 5), 6: (72, 14, 16), 7: (78, 22, 12), 8: (70, 15, 10), 9: (80, 10, 8)}
SKINS = {"rung-thieng": "", "cuc-quang": "-CUC-QUANG", "binh-minh": "-BINH-MINH"}


def save(image, name, width, quality=86):
    height = round(image.height * width / image.width)
    path = OUT / name
    image.resize((width, height), Image.LANCZOS).save(path, "WEBP", quality=quality, method=6)
    print(f"{path.stat().st_size / 1024:7.1f} KB  {name}")


def main(realms, walhalla):
    for n, (side, left, top) in CROPS.items():
        image = Image.open(Path(realms) / f"{n}.png").convert("RGB")
        side, left, top = (round(image.width * v / 100) for v in (side, left, top))
        save(image.crop((left, top, left + side, top + side)), f"gioi-{n}-144.webp", 144)
    art = Path(walhalla) / "01-Tranh"
    for skin, suffix in SKINS.items():
        # Phần dưới của tranh chỉ là nền trơn, trang tự hòa tranh vào nền nên bỏ đi cho nhẹ.
        tall = Image.open(art / f"WALHALLA-DOC{suffix}.png").convert("RGB")
        save(tall.crop((0, 0, 1024, 660)), f"walhalla-doc-{skin}.webp", 1024, 80)
        wide = Image.open(art / f"WALHALLA-NGANG{suffix}.png").convert("RGB")
        save(wide.crop((0, 0, 1536, 540)), f"walhalla-ngang-{skin}.webp", 1536, 80)
    for n in (1, 2, 3):
        save(Image.open(art / f"KHUNG-{n}.png").convert("RGBA"), f"khung-{n}-384.webp", 384)
    save(Image.open(art / "GHE-TRONG.png").convert("RGBA"), "ghe-trong-640.webp", 640)
    save(Image.open(Path(walhalla) / "03-Nhan-dien/An/KHUNG-AN.png").convert("RGBA"), "khung-an-96.webp", 96)


if __name__ == "__main__":
    main(*sys.argv[1:3])
