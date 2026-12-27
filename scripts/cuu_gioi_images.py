#!/usr/bin/env python3
"""Tạo ảnh nhẹ (WebP) cho tranh chín giới và sảnh Walhalla từ ảnh PNG gốc.

Cách chạy: python3 scripts/cuu_gioi_images.py <thư mục tranh 1.png … 9.png> <thư mục Walhalla đã giải nén>
Tranh cây Yggdrasil: python3 scripts/cuu_gioi_images.py --cay <thư mục CAY-3x2-*.png, CAY-21x9-*.png>
Huy hiệu: python3 scripts/cuu_gioi_images.py --huy-hieu <thư mục HH-giới-số.png>; xong thì thêm số giới vào ART trong js/journey.js.
Ấn vẽ lại: python3 scripts/cuu_gioi_images.py --an <ảnh Ấn.png> <tên mới, ví dụ an-9c>; xong thì sửa tên trong sealSrc ở js/journey.js.
Huy hiệu Valkyrie: python3 scripts/cuu_gioi_images.py --valkyrie <thư mục VK-0-….png … VK-3-….png>
Tranh đầu câu chuyện: python3 scripts/cuu_gioi_images.py --truyen <thư mục tranh 1.png … 9.png>
Ảnh gốc không nằm trong repo. Thay tranh thì đổi cả tên file (trình duyệt có thể còn giữ ảnh cũ).
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "img" / "cuu-gioi"
# Khung cắt quanh hình chính của từng tranh: cạnh, trái, trên (phần trăm chiều rộng ảnh gốc).
CROPS = {1: (74, 11, 18), 2: (70, 14, 28), 3: (74, 14, 6), 4: (84, 6, 12), 5: (82, 9, 5), 6: (72, 14, 16), 7: (78, 22, 12), 8: (70, 15, 10), 9: (80, 10, 8)}
SKINS = {"rung-thieng": "", "cuc-quang": "-CUC-QUANG", "binh-minh": "-BINH-MINH"}


def save(image, name, width, quality=86):
    height = round(image.height * width / image.width)
    path = OUT / name
    image.resize((width, height), Image.LANCZOS).save(path, "WEBP", quality=quality, method=6)
    print(f"{path.stat().st_size / 1024:7.1f} KB  {name}")


def tree(folder):
    """Cây thế giới ở trang chủ: bản 3x2 cho điện thoại, bản 21x9 cho màn rộng."""
    for skin in SKINS:
        for ratio, width, box in (("3x2", 1170, (0.92, 0.89, 0.99, 0.98)), ("21x9", 1920, (0.935, 0.855, 0.99, 0.97))):
            image = Image.open(Path(folder) / f"CAY-{ratio}-{skin.upper()}.png").convert("RGB")
            # Dấu của công cụ vẽ nằm trên phần sương: phủ bằng mảng sương ngay bên trái, mép mờ dần.
            left, top, right, bottom = (round(v * (image.width if i % 2 == 0 else image.height)) for i, v in enumerate(box))
            patch = image.crop((2 * left - right, top, left, bottom))
            mask = Image.new("L", patch.size, 0)
            edge = patch.width // 10
            mask.paste(255, (edge, edge, patch.width - edge, patch.height - edge))
            image.paste(patch, (left, top), mask.filter(ImageFilter.GaussianBlur(edge / 2)))
            save(image, f"cay-{ratio}-{skin}.webp", width, 80)


def badges(folder):
    for path in sorted(Path(folder).glob("HH-[1-9]-[1-5].png")):
        image = Image.open(path).convert("RGBA")
        # Bỏ lề trong suốt để vòng khung chạm mép ảnh.
        image = image.crop(image.getchannel("A").point(lambda a: 255 if a > 127 else 0).getbbox())
        for width in (192, 384):
            save(image, f"{path.stem.lower()}-{width}.webp", width)


def valkyrie(folder):
    """Bốn huy hiệu Valkyrie: ba đôi cánh vốn cùng khung nên cắt chung một ô vuông, Huyền Thoại cắt sát hình."""
    for path in sorted(Path(folder).glob("VK-[0-3]-*.png")):
        image = Image.open(path).convert("RGBA")
        left, top, right, bottom = image.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
        side, x, y = max(right - left, bottom - top), (left + right) // 2, (top + bottom) // 2
        image = image.crop((x - side // 2, y - side // 2, x - side // 2 + side, y - side // 2 + side))
        for width in (240, 480) if "-3-" in path.name else (240,):
            save(image, f"../valkyrie/{path.stem.lower()}-{width}.webp", width)


def seal(path, name):
    """Ấn vẽ lại: đưa khung về đúng cỡ và vị trí như các Ấn khác (chiếm 1152/1254 cạnh ảnh)."""
    image = Image.open(path).convert("RGBA")
    image = image.crop(image.getchannel("A").point(lambda a: 255 if a > 127 else 0).getbbox())
    side = round(max(image.size) * 1254 / 1152)
    canvas = Image.new("RGBA", (side, side))
    canvas.paste(image, ((side - image.width) // 2, (side - image.height) // 2))
    for width in (192, 384):
        save(canvas, f"{name}-{width}.webp", width)


def tales(folder):
    """Tranh ngang 16:9 đầu câu chuyện, cắt từ 9 tranh vuông (bỏ dấu công cụ vẽ ở góc dưới bên phải)."""
    for n, top in {1: 22, 2: 32, 3: 8, 4: 29, 5: 12, 6: 16, 7: 24, 8: 14, 9: 8}.items():
        image = Image.open(Path(folder) / f"{n}.png").convert("RGB")
        side, top = image.width, round(image.height * top / 100)
        save(image.crop((0, top, side, top + side * 9 // 16)), f"gioi-{n}-rong-960.webp", 960, 78)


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
    if sys.argv[1] == "--cay":
        tree(sys.argv[2])
    elif sys.argv[1] == "--an":
        seal(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == "--truyen":
        tales(sys.argv[2])
    elif sys.argv[1] == "--valkyrie":
        valkyrie(sys.argv[2])
    elif sys.argv[1] == "--huy-hieu":
        badges(sys.argv[2])
    else:
        main(*sys.argv[1:3])
