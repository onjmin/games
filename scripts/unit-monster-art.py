"""ユニットの絵を「無料モンスター素材屋」の素材から作る（ひねった仕掛けのカード）。

    python scripts/unit-monster-art.py <モンスター素材フォルダ>

モンスター素材フォルダには素材サイトの透過PNG（<モンスターid>-256.png か -512.png）を置く。
public/hoshifuda/card/<カードid>.webp（256px）と、レジェンドレアは big/<カードid>.webp（512px）に書き出す。
512px の素材がないものは 256px を拡大する。切りぬき・余白は spell-monster-art.py と同じ。
"""

import os
import sys

from PIL import Image

# カードid → 素材サイトのモンスターid（ファイル名の -256/-512 より前）
ART = {
    "n_dandelion": "mon-0376-puffball-dandelion",  # 綿玉タンポポ
    "n_knell": "mon-0678-hushbulb-knell",  # 静か球の弔鐘
    "n_mask": "living_mask",  # 呪いの仮面
    "th_cuttlefish": "mon-0317-inkveil-cuttlefish",  # 墨紗コウイカ
    "n_cocoon": "mon-0287-inverseaxiom_cocoon",  # 裏法の繭
    "t_nightwing": "mon-0261-arcbone_nightwing",  # 弧骨の夜翼
    "n_fan": "mon-0618-drowsewind-fan",  # 眠風の首振り
    "n_gyre": "mon-0251-verticalgyre_warden",  # 縦渦の瀬主
    "n_sleeper": "mon-0974-doublecarapace-dormant-colossus",  # 眠り巨像
    "n_pudding": "mon-0739-threecup-pudding",  # ぷるぷる三つ足
    "n_mole": "giant_mole",  # 穴ぐらモグラ
    "as_toad": "giant-frog",  # 雨読みのガマ
    "as_tanuki": "mon-0177-bake_danuki",  # 見習い化け狸
    "t_ck_stone": "mon-0411-ridgebolster-stonebeast",  # 石像（ASTK姉貴の歌で石になったユニット）
}
LEGEND = {"n_dandelion", "n_knell", "n_sleeper"}

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda")


def make(src: str, size: int) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bbox = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        im = im.crop(bbox)
    pad = round(size * 5 / 256)
    s = (size - pad * 2) / max(im.size)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return canvas


def source(src_dir: str, mid: str) -> str:
    for size in ("512", "256"):
        p = os.path.join(src_dir, f"{mid}-{size}.png")
        if os.path.exists(p):
            return p
    raise FileNotFoundError(mid)


if __name__ == "__main__":
    src_dir = sys.argv[1]
    for cid, mid in ART.items():
        src = source(src_dir, mid)
        make(src, 256).save(os.path.join(ROOT, "card", cid + ".webp"), "WEBP", quality=88, method=6)
        if cid in LEGEND:
            make(src, 512).save(os.path.join(ROOT, "big", cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
