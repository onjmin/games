"""特技の絵を、技を描いたアイコンから作る。CraftPix.net の技のアイコン集（OpenGameArt・OGA-BY 3.0）と、
J. W. Bjerk さんの「Painterly Spell Icons」part 1〜4（OpenGameArt・CC-BY 3.0）。

特技の絵は技の効果だけにする。モンスター・人・物が描いてあると、背景をつけても
ユニットや武器・防具の札に見える。武器の赤目の魔剣だけ「無料モンスター素材屋」の剣のモンスターを使う。

    python scripts/spell-monster-art.py <モンスター素材フォルダ> <アイコンのzipを展開したフォルダ> [カードid,カードid,...]

モンスター素材フォルダには素材サイトの 256/512px の透過PNG（<モンスターid>.png）を置く
（D:/音MAD素材/AI/モンスター/特技、アイコンは D:/音MAD素材/AI/その他/painterly-spell-icons）。
public/hoshifuda/card/<カードid>.webp（256px）に書き出す。
"""

import glob
import os
import sys

from PIL import Image

# カードid → 素材サイトのモンスターid
ART = {
    # 武器は剣の姿のモンスター（赤目の魔剣）のほかは scripts/item-art.py（実物の写真）で作る。
    # 獣や人の絵だと、武器なのにモンスターの札に見える
    "sw_steel": "living_sword",  # 赤目の魔剣
}

# カードid → Painterly Spell Icons のファイル名（いちばん強い段階の絵）
ICON = {
    "sw_slash": "slice-orange-3.png",  # 鎌爪の斬撃
    "t_guard_gem": "light-royal-3.png",  # とらわれの宝玉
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

# カードid → CraftPix.net の技のアイコン集（OpenGameArt・OGA-BY 3.0）の (集, ファイル名)。
# その特技でやること（竜巻・拳・復活の光など）が描いてある絵を選ぶ。
# 集は D:/音MAD素材/AI/その他/oga-craftpix-<集>/files/PNG に展開した
# （Free RPG Skill Icons for Knight・48 Paladin Skills・RPG Warlock Skills・RPG Night Elf Skills Icon Pack・48 Swordsman Skills Icon Pack）
CRAFTPIX = "D:/音MAD素材/AI/その他/oga-craftpix-%s/files/PNG/%s.png"
SKILL = {
    "sw_sweep": ("knight", "active10"),  # 大旋風
    "pr_raise": ("paladin", "35"),  # イノリム
    "pr_full_raise": ("paladin", "12"),  # イノリオン
    "bt_seiken": ("knight", "active8"),  # 正拳突き
    "bt_pull": ("warlock", "13"),  # たぐり寄せの縄
    "bt_sweep_leg": ("swordsman", "23"),  # 足払い
    "mg_tome": ("warlock", "40"),  # しゃべる魔導書
    "mg_fireball": ("warlock", "11"),  # エンラ
    "mg_storm": ("nightelf", "29"),  # シビラ
    "mg_meteor": ("nightelf", "49"),  # 降りそそぐ星晶
    "mg_inferno": ("warlock", "6"),  # エンマグラ
    "pr_light": ("paladin", "1"),  # ユアミ
    "pr_holyshield": ("paladin", "41"),  # 生きた大盾
    "pr_purify": ("paladin", "47"),  # 封じの鏡
    "pr_bless": ("paladin", "18"),  # ペガサスの祝福
    "pr_judgement": ("paladin", "33"),  # ダンザ
    "pr_doom": ("warlock", "37"),  # 終わりの鐘
    "mk_spark": ("nightelf", "34"),  # 火打ちの小鬼
    "mk_offering": ("warlock", "4"),  # 生贄の燭台
    "mk_bats": ("warlock", "1"),  # 血吸いコウモリ
    "mk_gate": ("warlock", "36"),  # 冥府の扉
    "mc_feed": ("nightelf", "25"),  # ごちそうの木
    "th_hand": ("nightelf", "11"),  # 忍びよる手
    "as_omen": ("warlock", "42"),  # 凶星の眼
    "as_collapse": ("nightelf", "43"),  # 落ちる魔岩
    "t_pot": ("warlock", "45"),  # 秘伝の大鍋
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
    only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
    files = {os.path.basename(p): p for p in glob.glob(os.path.join(glob.escape(sys.argv[2]), "**", "*.png"), recursive=True) if "MACOSX" not in p}
    for cid, mid in ART.items():
        if only and cid not in only:
            continue
        im = make(os.path.join(src_dir, mid + ".png"))
        im.save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
    for cid, name in ICON.items():
        if only and cid not in only:
            continue
        Image.open(files[name]).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
    for cid, pack in SKILL.items():
        if only and cid not in only:
            continue
        Image.open(CRAFTPIX % pack).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
