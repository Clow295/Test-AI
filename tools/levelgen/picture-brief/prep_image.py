#!/usr/bin/env python3
"""prep_image — chuẩn bị ảnh mẫu để gửi cho mô hình nhìn: thu về cạnh dài ≤ 1568 px, nền trong suốt ghép lên nền xám, ghi PNG (hoặc JPEG nếu > 3 MB).

    python3 -I prep_image.py ANH.(png|jpg|webp|gif) RA_KHONG_DUOI      → in đường dẫn file ra (RA.png hoặc RA.jpg)
"""
import os
import sys

from PIL import Image


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    src, dst = sys.argv[1], sys.argv[2]
    im = Image.open(src)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, (200, 200, 200, 255))
        bg.alpha_composite(im)
        im = bg
    im = im.convert('RGB')
    w, h = im.size
    m = max(w, h)
    if m > 1568:
        s = 1568 / m
        im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.NEAREST if m <= 128 else Image.LANCZOS)
    elif m <= 128:   # pixel-art nhỏ: phóng nguyên số lần để mô hình nhìn rõ từng ô
        k = max(1, 640 // m)
        im = im.resize((w * k, h * k), Image.NEAREST)
    out = dst + '.png'
    im.save(out)
    if os.path.getsize(out) > 3 * 1024 * 1024:
        os.remove(out)
        out = dst + '.jpg'
        im.save(out, quality=90)
    print(out, im.size)
    return 0


if __name__ == '__main__':
    sys.exit(main())
