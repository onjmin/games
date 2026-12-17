"""武器の絵を、実物の写真（パブリックドメイン・CC0）から作る。

モンスター素材には物の絵がないので、武器はメトロポリタン美術館のオープンアクセス（CC0）と
Wikimedia Commons（CC0）の写真を使う。背景は rembg（isnet-general-use）で抜く。
rembg が入っていなければ、ふちからつながった背景色に近いところを抜く（輪の内側などが残る）。
細長いものは rot（度、反時計まわり）でななめにして、カードの四角に大きく入れる。

    python scripts/item-art.py [カードid,カードid,...]   # rembg の入った python で動かす
"""

import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

M = "D:/音MAD素材/AI"
MET = f"{M}/Met/picked"
AB = f"{M}/Commons/abacus"

# カードid → (写真, 回転, 背景を抜くときのゆるさ)
ART = {
    "pr_charity_staff": (f"{MET}/464234.jpg", 0, 34),  # 博愛の杖：Head of a Crozier（Met 464234）
    "pr_zao_staff": (f"{MET}/463132.jpg", 0, 34),  # 蘇りの杖：Lismore Crozier（Met 463132）
    "pr_revive_staff": (f"{MET}/464501.jpg", 0, 34),  # 復活の大杖：Crozier Head（Met 464501）
    "pr_eros_bow": (f"{MET}/25830.jpg", 0, 34),  # 恋の弓：Bow（Met 25830）
    "bt_eagle_claw": (f"{MET}/30162.jpg", 0, 30),  # 大鷲の爪：Tiger's Claw (Bagh Nakh)（Met 30162）
    "th_bronze_knife": (f"{MET}/325829.jpg", 135, 34),  # 青銅のナイフ：Dagger（Met 325829）
    "sw_bandit_saber": (f"{MET}/30975.jpg", 150, 30),  # 山賊の曲刀：Sword (Shamshir)（Met 30975）
    "sw_thunder": (f"{MET}/23367.jpg", 135, 30),  # 雷鳴の大剣：Sword（Met 23367）
    "sw_lightning": (f"{MET}/27458.jpg", 135, 30),  # 稲妻の剣：Sword（Met 27458）
    "sw_maneater": (f"{MET}/31200.jpg", 40, 30),  # 人食いの刃：Saber（Met 31200）。つかが口をあけた獣の頭
    "sw_great": (f"{MET}/30822.jpg", -30, 30),  # ミノタウロスの大斧：Double-bladed Processional Axe（Met 30822）
    "t_knife": (f"{MET}/23061.jpg", -135, 30),  # くすねの小刀：Knife Handle (Kozuka)（Met 23061）
    "mc_abacus": (f"{AB}/full9.jpg", 0, 34),  # 商人のそろばん：Abacus Kit（Commons, CC0）
    "mc_gem_abacus": (f"{AB}/full0.jpg", 0, 34),  # 踊る宝石のそろばん："Swiss Army Knife" Abacus（Commons, CC0）
    "mc_mallet_abacus": (f"{AB}/full4.jpg", 0, 40),  # 打ち出のそろばん：Abacus at Soda Hall（Commons, CC0）
}

SIZE, PAD = 256, 10
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda", "card")


def cut(im: Image.Image, tol: int) -> Image.Image:
    """ふちから塗りつぶして背景を見つけ、透明にする"""
    rgb = im.convert("RGB")
    w, h = rgb.size
    mark = rgb.copy()
    seeds = [(x, y) for x in range(0, w, max(1, w // 24)) for y in (0, h - 1)]
    seeds += [(x, y) for y in range(0, h, max(1, h // 24)) for x in (0, w - 1)]
    for p in seeds:
        if mark.getpixel(p) != (255, 0, 255):
            ImageDraw.floodfill(mark, p, (255, 0, 255), thresh=tol)
    diff = ImageChops.difference(mark, Image.new("RGB", (w, h), (255, 0, 255))).convert("L")
    alpha = diff.point(lambda v: 0 if v == 0 else 255).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    out = im.convert("RGBA")
    out.putalpha(alpha)
    return out


try:
    from rembg import new_session, remove

    SESSION = new_session("isnet-general-use")
except ImportError:
    SESSION = None


def make(src: str, rot: int, tol: int) -> Image.Image:
    im = Image.open(src).convert("RGB")
    im.thumbnail((1400, 1400))
    im = remove(im, session=SESSION) if SESSION else cut(im, tol)
    bbox = im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
    if bbox:
        im = im.crop(bbox)
    if rot:
        im = im.rotate(rot, expand=True, resample=Image.BICUBIC)
        bbox = im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
        if bbox:
            im = im.crop(bbox)
    s = (SIZE - PAD * 2) / max(im.size)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    return canvas


if __name__ == "__main__":
    only = set(sys.argv[1].split(",")) if len(sys.argv) > 1 else None
    for cid, (src, rot, tol) in ART.items():
        if only and cid not in only:
            continue
        make(src, rot, tol).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
