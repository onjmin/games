"""特技・武器の絵を「無料モンスター素材屋」の素材から作る。

合うモンスターがいない特技は、J. W. Bjerk さんの「Painterly Spell Icons」part 1〜4
（OpenGameArt・CC-BY 3.0）のアイコンを使う。

    python scripts/spell-monster-art.py <モンスター素材フォルダ> <アイコンのzipを展開したフォルダ> [カードid,カードid,...]

モンスター素材フォルダには素材サイトの 256/512px の透過PNG（<モンスターid>.png）を置く。
public/hoshifuda/card/<カードid>.webp（256px）に書き出す。
ユニットで使っているモンスターは選ばない（同じ絵は check-cards.ts がはじく）。
"""

import glob
import os
import sys

from PIL import Image

# カードid → 素材サイトのモンスターid
ART = {
    "sw_steel": "living_sword",  # 赤目の魔剣
    "sw_great": "minotaur",  # ミノタウロスの大斧
    "sw_sweep": "gale_funnel",  # 大旋風
    "sw_bandit_saber": "mon-0925-twinblade-rubbleclip",  # 山賊の曲刀
    "sw_maneater": "saber_tooth",  # 人食いの刃
    "sw_thunder": "mon-0553-threeblade-resonance-cradle",  # 雷鳴の大剣
    "sw_lightning": "mon-0876-valkyrie-spearwarden",  # 稲妻の剣
    "mc_abacus": "mon-0439-rockpan-marketbalance",  # 商人のそろばん
    "mc_gem_abacus": "mon-0592-singlecrest-softtripod-sovereign",  # 踊る宝石のそろばん
    "mc_mallet_abacus": "mon-0846-maulclaw-forgeback",  # 打ち出のそろばん
    "pr_charity_staff": "mon-0427-wingstaff-marsh-heron",  # 博愛の杖
    "pr_eros_bow": "mon-0367-arrowwing-swallow",  # 恋の弓
    "bt_eagle_claw": "mon-0333-scythehand-therizino",  # 大鷲の爪
    "th_bronze_knife": "mon-0319-razorshell-sinker",  # 青銅のナイフ
    "pr_raise": "mon-0976-offsetsegment-regrower",  # 蘇生の祈り
    "pr_full_raise": "mon-1004-threefold-regrowth-falsegod",  # 完全なる蘇生
    "pr_zao_staff": "mon-0652-offsetloop-roadstay",  # 蘇りの杖
    "pr_revive_staff": "mon-0826-reachspan-joiner",  # 復活の大杖
    "bt_seiken": "mon-0889-janiform-threshold-warden",  # 正拳突き
    "bt_pull": "mon-0470-twinend-knotdragger",  # たぐり寄せの縄
    "bt_sweep_leg": "mon-0899-whitecrown-zhuyan",  # 足払い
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
    "mg_mana_burst": "explosion-magenta-3.png",  # マナの大解放
    "mk_devour": "horror-red-3.png",  # はらわた喰らい
    "mk_barrier_floor": "lightning-magenta-3.png",  # 邪気の床
    "mg_ice_cage": "ice-jade-3.png",  # 凍てつく檻
    "t_ice": "ice-blue-3.png",  # 氷塊
    "t_light_orb": "light-royal-3.png",  # 光の玉
    "t_coin": "haste-royal-3.png",  # コイン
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
    for cid, mid in ART.items():
        if only and cid not in only:
            continue
        make(os.path.join(src_dir, mid + ".png")).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
    files = {os.path.basename(p): p for p in glob.glob(os.path.join(glob.escape(sys.argv[2]), "**", "*.png"), recursive=True) if "MACOSX" not in p}
    for cid, name in ICON.items():
        if only and cid not in only:
            continue
        Image.open(files[name]).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
