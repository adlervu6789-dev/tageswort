#!/usr/bin/env python3
"""Tạo ảnh nhẹ (WebP) cho phần Xếp hạng từ bộ 22 ảnh PNG gốc.

Cách chạy: python3 scripts/rank_images.py <thư mục chứa 01-Canh-truyen, 02-Huy-hieu, 03-La-tu-vung, 04-Cay-Yggdrasil>
           python3 scripts/rank_images.py --hang <thư mục có H5-Loki.png và H6-Bifrost.png>
           python3 scripts/rank_images.py --trees <thư mục 8 ảnh CAY-<1–4>-<binh-minh|cuc-quang>.png>
Ảnh gốc (khoảng 75 MB) không nằm trong repo. Kết quả: img/rank/<phiên bản>/<mã>-<chiều rộng>.webp.
Đổi ảnh thì đổi cả VERSION hoặc TREES ở đây và trong js/rank.js để trình duyệt không dùng ảnh cũ.
"""
import sys
from pathlib import Path

from PIL import Image

VERSION = "v1"
TREES = "v2"  # cây của chủ đề Bình minh và Cực quang
NEW = "v3"  # hình mức 5 Loki và mức 6 Bifröst, thay Kỵ Sĩ và Người Giữ Cầu (đường dẫn: rankSrc trong js/journey.js)
NEW_FILES = {"H5": "H5-Loki.png", "H6": "H6-Bifrost.png"}
TREE_FILES = {f"CAY-{n}-{skin}": f"CAY-{n}-{skin}.png" for n in range(1, 5) for skin in ("binh-minh", "cuc-quang")}
FILES = {
    "LU-KHACH": "01-Canh-truyen/LU-KHACH.png",
    "C1": "01-Canh-truyen/C1-Lu-Khach.png",
    "C2": "01-Canh-truyen/C2-Nguoi-Cham-Cay.png",
    "C3": "01-Canh-truyen/C3-Hoc-Gia.png",
    "C4": "01-Canh-truyen/C4-Su-Gia.png",
    "C5": "01-Canh-truyen/C5-Ky-Si.png",
    "C6": "01-Canh-truyen/C6-Nguoi-Giu-Cau.png",
    "C7": "01-Canh-truyen/C7-Huyen-Thoai.png",
    "KHUNG": "02-Huy-hieu/KHUNG.png",
    "H1": "02-Huy-hieu/H1-Lu-Khach.png",
    "H2": "02-Huy-hieu/H2-Nguoi-Cham-Cay.png",
    "H3": "02-Huy-hieu/H3-Hoc-Gia.png",
    "H4": "02-Huy-hieu/H4-Su-Gia.png",
    "H5": "02-Huy-hieu/H5-Ky-Si.png",
    "H6": "02-Huy-hieu/H6-Nguoi-Giu-Cau.png",
    "H7": "02-Huy-hieu/H7-Huyen-Thoai.png",
    "LA-1": "03-La-tu-vung/LA-1-La-xanh.png",
    "LA-2": "03-La-tu-vung/LA-2-La-vang.png",
    "CAY-1": "04-Cay-Yggdrasil/CAY-1-Mam-non.png",
    "CAY-2": "04-Cay-Yggdrasil/CAY-2-Cay-non.png",
    "CAY-3": "04-Cay-Yggdrasil/CAY-3-Co-thu.png",
    "CAY-4": "04-Cay-Yggdrasil/CAY-4-Tan-vang.png",
}


def widths(key):
    if key == "KHUNG" or key.startswith("H"):
        return (96, 192, 384)
    if key.startswith("LA"):
        return (192, 384)
    if key.startswith("CAY"):
        return (480, 768, 1536)
    return (480, 768, 1254)


def main(source, files=FILES, version=VERSION):
    out = Path(__file__).resolve().parent.parent / "img" / "rank" / version
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for key, name in files.items():
        image = Image.open(Path(source) / name)
        for width in widths(key):
            height = round(image.height * width / image.width)
            target = out / f"{key}-{width}.webp"
            image.resize((width, height), Image.LANCZOS).save(target, "WEBP", quality=82, method=6)
            total += target.stat().st_size
    print(f"{len(files)} ảnh gốc, tổng {total / 1e6:.1f} MB trong {out}")


if __name__ == "__main__":
    if sys.argv[1] == "--trees":
        main(sys.argv[2], TREE_FILES, TREES)
    elif sys.argv[1] == "--hang":
        main(sys.argv[2], NEW_FILES, NEW)
    else:
        main(sys.argv[1])
