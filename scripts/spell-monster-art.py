"""特技・武器の絵を「無料モンスター素材屋」の素材から作る。

合うモンスターがいない特技は、J. W. Bjerk さんの「Painterly Spell Icons」part 1〜4
（OpenGameArt・CC-BY 3.0）のアイコンを使う。
モンスターや物の絵をそのまま札にすると、特技ではなくユニットや武器・防具の札に見える。
特技は BACK のアイコンを背景にして、技を放っている絵にする（武器の sw_steel だけはそのまま）。

    python scripts/spell-monster-art.py <モンスター素材フォルダ> <アイコンのzipを展開したフォルダ> [カードid,カードid,...]

モンスター素材フォルダには素材サイトの 256/512px の透過PNG（<モンスターid>.png）を置く
（D:/音MAD素材/AI/モンスター/特技、アイコンは D:/音MAD素材/AI/その他/painterly-spell-icons）。
public/hoshifuda/card/<カードid>.webp（256px）に書き出す。
ユニットで使っているモンスターは選ばない（同じ絵は check-cards.ts がはじく）。
"""

import glob
import os
import sys

from PIL import Image, ImageEnhance, ImageFilter

# カードid → 素材サイトのモンスターid
ART = {
    # 武器は剣の姿のモンスター（赤目の魔剣）のほかは scripts/item-art.py（実物の写真）で作る。
    # 獣や人の絵だと、武器なのにモンスターの札に見える
    "sw_steel": "living_sword",  # 赤目の魔剣
    "sw_sweep": "gale_funnel",  # 大旋風
    "pr_raise": "mon-0976-offsetsegment-regrower",  # イノリム
    "pr_full_raise": "mon-1004-threefold-regrowth-falsegod",  # イノリオン
    "bt_seiken": "mon-0889-janiform-threshold-warden",  # 正拳突き
    "bt_pull": "mon-0470-twinend-knotdragger",  # たぐり寄せの縄
    "bt_sweep_leg": "mon-0899-whitecrown-zhuyan",  # 足払い
    "mg_tome": "living_book",  # しゃべる魔導書
    "mg_fireball": "will_o_wisp",  # エンラ
    "mg_storm": "thunder_cloud",  # シビラ
    "mg_meteor": "crystal_spirit",  # 降りそそぐ星晶
    "mg_inferno": "fire_elemental",  # エンマグラ
    "pr_light": "water_elemental",  # ユアミ
    "pr_holyshield": "cursed_shield",  # 生きた大盾
    "pr_purify": "cursed_mirror",  # 封じの鏡
    "pr_bless": "pegasus",  # ペガサスの祝福
    "pr_judgement": "angel",  # ダンザ
    "pr_doom": "living_bell",  # 終わりの鐘
    "mk_spark": "gremlin",  # 火打ちの小鬼
    "mk_offering": "haunted_candelabrum",  # 生贄の燭台
    "mk_bats": "bat",  # 血吸いコウモリ
    "mk_gate": "door_mimic",  # 冥府の扉
    "mc_feed": "barometz",  # ごちそうの木
    "th_hand": "crawling_hand",  # 忍びよる手
    "as_omen": "demon_eye",  # 凶星の眼
    "as_collapse": "living_boulder",  # 落ちる魔岩
    "t_pot": "cauldron_beast",  # 秘伝の大鍋
}

# カードid → Painterly Spell Icons のファイル名（いちばん強い段階の絵）
ICON = {
    "sw_slash": "slice-orange-3.png",  # 鎌爪の斬撃
    "sw_warcry": "haste-fire-3.png",  # 三管のつのぶえ
    "sw_execute": "slice-sky-3.png",  # 首狩りの一閃
    "sw_fang": "enchant-red-3.png",  # ヴァンパイアの細剣
    "sw_whet": "enchant-orange-3.png",  # 刃研ぎの砥石
    "sw_chronicle": "runes-orange-3.png",  # 戦記の書
    "mg_icebolt": "ice-sky-3.png",  # 霜の刃
    "mg_blizzard": "needles-sky-3.png",  # 氷雨
    "mc_scale": "runes-royal-3.png",  # 市の天秤
    "th_trap": "shielding-eerie-3.png",  # トラばさみ
    "as_crystal": "light-magenta-3.png",  # 黒曜の水晶
    "as_fate": "runes-blue-3.png",  # 運命の羅針盤
    "as_flood": "fog-magenta-3.png",  # あふれる夢
    "bt_jab": "explosion-orange-3.png",  # はやての拳
    "bt_focus": "light-air-fire-3.png",  # 気合いため
    "bt_kick": "wind-red-3.png",  # 旋風脚
    "bt_finisher": "fire-arrows-3.png",  # 百裂拳
    "mk_howl": "wild-eerie-3.png",  # 人狼の遠吠え
    "t_ki": "fireball-sky-3.png",  # 気功弾
    "t_palm": "air-burst-air-3.png",  # 掌底
    "t_breath": "wind-grasp-air-3.png",  # 息吹
    "t_anvil": "explosion-red-3.png",  # 鍛えの金床
    "t_bell": "protect-sky-3.png",  # 守りの鈴
    "sw_meteor_slash": "beam-orange-3.png",  # 流星一閃
    "n_heaven_judge": "light-sky-3.png",  # 天の裁き
    "mg_mana_burst": "explosion-magenta-3.png",  # ホロビア
    "mk_devour": "horror-red-3.png",  # はらわた喰らい
    "mg_ice_cage": "ice-jade-3.png",  # 凍てつく檻
    "t_ice": "ice-blue-3.png",  # 氷塊
}

# 特技のカードid → 背景にする Painterly Spell Icons のファイル名（ICON で使っていないもの）
BACK = {
    "sw_sweep": "wind-sky-3.png",
    "pr_raise": "heal-jade-3.png",
    "pr_full_raise": "heal-royal-3.png",
    "bt_seiken": "beam-red-3.png",
    "bt_pull": "wind-blue-3.png",
    "bt_sweep_leg": "air-burst-jade-3.png",
    "mg_tome": "runes-magenta-3.png",
    "mg_fireball": "lighting-fire-3.png",
    "mg_storm": "lightning-blue-3.png",
    "mg_meteor": "needles-royal-3.png",
    "mg_inferno": "needles-fire-3.png",
    "pr_light": "heal-sky-3.png",
    "pr_holyshield": "protect-royal-3.png",
    "pr_purify": "shielding-spirit-3.png",
    "pr_bless": "light-royal-3.png",
    "pr_judgement": "beam-royal-3.png",
    "pr_doom": "horror-eerie-3.png",
    "mk_spark": "lightning-orange-3.png",
    "mk_offering": "shielding-fire-3.png",
    "mk_bats": "rip-magenta-3.png",
    "mk_gate": "light-eerie-3.png",
    "mc_feed": "leaf-jade-3.png",
    "th_hand": "fog-blue-3.png",
    "as_omen": "lightning-magenta-3.png",
    "as_collapse": "rock-royal-3.png",
    "t_pot": "fog-acid-3.png",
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


def cast(fg: Image.Image, back: str) -> Image.Image:
    """効果の絵を背景にして、モンスターや物を少し小さく重ねる（ふちを光らせて背景から浮かせる）"""
    bg = Image.open(back).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    bg = ImageEnhance.Brightness(bg).enhance(0.8).convert("RGBA")
    n = round(SIZE * 0.8)
    fg = fg.resize((n, n), Image.LANCZOS)
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    layer.paste(fg, ((SIZE - n) // 2, (SIZE - n) // 2), fg)
    a = layer.getchannel("A")
    glow = Image.new("RGBA", (SIZE, SIZE), (255, 250, 225, 0))
    glow.putalpha(a.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.75)))
    bg.alpha_composite(glow)
    bg.alpha_composite(layer)
    return bg.convert("RGB")


if __name__ == "__main__":
    src_dir = sys.argv[1]
    only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
    files = {os.path.basename(p): p for p in glob.glob(os.path.join(glob.escape(sys.argv[2]), "**", "*.png"), recursive=True) if "MACOSX" not in p}
    for cid, mid in ART.items():
        if only and cid not in only:
            continue
        im = make(os.path.join(src_dir, mid + ".png"))
        if cid in BACK:
            im = cast(im, files[BACK[cid]])
        im.save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
    for cid, name in ICON.items():
        if only and cid not in only:
            continue
        Image.open(files[name]).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
