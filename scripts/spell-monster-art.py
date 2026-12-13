"""特技・武器の絵を「無料モンスター素材屋」の素材から作る。

素材サイトの 256/512px の透過PNG（id.png）を置いたフォルダを引数にわたす：
    python scripts/spell-monster-art.py <素材フォルダ>
public/hoshifuda/card/<カードid>.webp（256px）に書き出す。
ユニットで使っているモンスターは選ばない（同じ絵は check-cards.ts がはじく）。
"""

import os
import sys

from PIL import Image

# カードid → 素材サイトのモンスターid
ART = {
    "sw_steel": "living_sword",  # 赤目の魔剣
    "sw_great": "minotaur",  # ミノタウロスの大斧
    "sw_sweep": "gale_funnel",  # 大旋風
    "mg_tome": "living_book",  # しゃべる魔導書
    "mg_fireball": "will_o_wisp",  # 青い鬼火
    "mg_storm": "thunder_cloud",  # 雷雲
    "mg_meteor": "crystal_spirit",  # 降りそそぐ星晶
    "mg_inferno": "fire_elemental",  # 溶岩の怒り
    "pr_light": "water_elemental",  # いやしの泉
    "pr_holyshield": "cursed_shield",  # 生きた大盾
    "pr_purify": "cursed_mirror",  # 封じの鏡
    "pr_bless": "pegasus",  # ペガサスの祝福
    "pr_judgement": "angel",  # 裁きの天秤
    "pr_doom": "living_bell",  # 終わりの鐘
    "mk_spark": "gremlin",  # 火打ちの小鬼
    "mk_offering": "haunted_candelabrum",  # 生贄の燭台
    "mk_bats": "bat",  # 血吸いコウモリ
    "mk_gate": "door_mimic",  # 冥府の扉
    "mc_feed": "barometz",  # ごちそうの木
    "th_hand": "crawling_hand",  # 忍びよる手
    "as_omen": "demon_eye",  # 凶星の眼
    "as_collapse": "living_boulder",  # 落ちる魔岩
    "t_knife": "masked_bandit",  # くすねの小刀
    "t_salve": "cauldron_beast",  # きずぐすり
}

SIZE, PAD = 256, 5
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda", "card")


def make(src: str) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bbox = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        im = im.crop(bbox)
    s = (SIZE - PAD * 2) / max(im.size)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    return canvas


if __name__ == "__main__":
    src_dir = sys.argv[1]
    for cid, mid in ART.items():
        make(os.path.join(src_dir, mid + ".png")).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
