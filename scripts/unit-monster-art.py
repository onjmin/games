"""ユニットの絵を「無料モンスター素材屋」の素材から作る（ひねった仕掛けのカード）。

    python scripts/unit-monster-art.py <モンスター素材フォルダ> [カードid,カードid,...]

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
    "n_giant": "stitched_horror",  # 縫い合わせの巨人（前のオーガの絵はサイクロプスとほぼ同じだった）
    "n_knell": "mon-0678-hushbulb-knell",  # 静か球の弔鐘
    "n_mask": "living_mask",  # 呪いの仮面
    "th_cuttlefish": "mon-0317-inkveil-cuttlefish",  # 墨紗コウイカ
    "n_cocoon": "mon-0287-inverseaxiom_cocoon",  # 裏法の繭
    "t_nightwing": "mon-0261-arcbone_nightwing",  # 弧骨の夜翼
    "n_fan": "mon-0618-drowsewind-fan",  # 眠風の首振り
    "n_gyre": "mon-0251-verticalgyre_warden",  # 縦渦の瀬主
    "n_sleeper": "mon-0974-doublecarapace-dormant-colossus",  # 眠り巨像
    "bt_tampknuckle": "mon-0782-tampknuckle-bracer",  # つちこぶしのふんばり
    "bt_palmbeat": "mon-0712-palmbeat-captain",  # 掌打ちの拍子番
    "pr_prayer": "mon-0288-brinepouch_supplicant",  # よみがえりの祈り手
    "n_asura_lord": "mon-0166-four_armed_asura",  # 四腕の破壊魔神
    "mg_headwraith": "mon-0374-windmane-headwraith",  # 風髪の首霊
    "n_light_spirit": "mon-0189-light_spirit",  # 白金の光霊
    "n_echo_regent": "mon-0998-unevencrown-echo-regent",  # 不揃い冠の木霊主
    "n_snow_giant": "mon-0464-passbearing-snow-giant",  # 峠越えの雪入道
    "mg_cursed_shelf": "mon-0280-blindledge_tree",  # 盲棚の菌樹
    "n_headless_robe": "mon-0664-headless-archivefold",  # 首なしの綴じ衣
    "n_empty_poncho": "mon-0621-rainwait-poncho",  # 空袖の雨待ち
    "n_bow_flea": "mon-0378-bowback-flea",  # 弓背ノミ
    "mk_eightgrip": "mon-0702-eightgrip-sealwarden",  # 八握りの封印番
    "n_stack_stone": "mon-0858-offsetstone-hillrocker",  # 身代わりの重ね石
    "bt_lanecrusher": "mon-0686-sunkenhead-lanecrusher",  # 沈み頭の車線潰し
    "n_pudding": "mon-0739-threecup-pudding",  # ぷるぷる三つ足
    "n_mole": "giant_mole",  # 穴ぐらモグラ
    "as_toad": "giant-frog",  # 雨読みのガマ
    "as_tanuki": "mon-0177-bake_danuki",  # 見習い化け狸
    # ライバルズのあとの弾のしくみのカード
    "n_cheer_cat": "mon-0429-cradlebur-chestnut",  # おうえん栗坊
    "n_watch_gargoyle": "mon-0687-sideknuckle-hushshell",  # 横拳の見張り
    "n_hype_imp": "mon-0748-tripod-tuftmarshal",  # はしゃぎヒヨコ
    "n_hype_mage": "mon-0395-thunderfork-spirit",  # 高ぶる雷叉の精
    "n_rival_blade": "mon-0323-tailblade-horseshoe",  # 宿命の尾剣ガニ
    "n_braid_kid": "mon-0417-bolstersleeve-stitchling",  # 組ひも童
    "pr_dawn_bird": "mon-0371-mirrortrain-peacock",  # 暁のクジャク
    "pr_dawn_maiden": "mon-0248-towerfin_veil",  # 暁のとばり
    "n_paper_imp": "mon-0487-rolledge-paper-glider",  # 使い走りの紙すべり
    "mc_parasol": "mon-0255-canopybone_wanderer",  # 傘骨お化け
    "th_mirror": "mon-0675-offcenter-mirrorback",  # 鏡うつしの魔物
    "sw_general": "mon-0884-thor-thundermaul",  # 雷槌の将軍
    "n_magma_drake": "mon-0921-walltail-boundarywyrm",  # 壁尾の大竜
    "n_rush_kid": "mon-0335-iceboot-penguin",  # とっしんペンギン
    "bt_hunter_fly": "mon-0347-twiglance-stick-insect",  # 狩人ナナフシ
    "mc_diamond_slime": "mon-0574-triridge-shearcrystal-sovereign",  # 金剛の結晶主
    "n_dark_lord": "mon-0863-sidelid-nightfolder",  # 常闇の魔王
    "sw_blade_crest": "mon-0389-forgejaw-tongs",  # 紋章刻みの火ばさみ
    "mg_circle_mage": "mon-0478-foldheel-paper-croucher",  # 陣描きの紙伏せ
    "pr_bless_cherub": "mon-0445-snowhood-shelterbud",  # 祝福のつぼみ守
    "bt_slide_monk": "mon-0436-snowarch-sledbelly",  # 腹すべりの雪虫
    "mc_chest_spider": "mushroom",  # 宝守りの大キノコ
    "as_oracle_bat": "mon-0835-twinmantle-nightrest",  # お告げの双外套
    "n_dream_demon": "succubus",  # 幸福の夢魔
    "mg_snowman": "mon-0859-fleecerim-snowshaker",  # 雪ふるいの魔物
    "mg_frost_wyvern": "mon-0409-snowtread-flat-ear",  # 氷柱の雪踏み
    "n_flag_veteran": "mon-0766-flagbelly-marshal",  # はっぱ旗の隊長
    "n_herb_piper": "mon-0307-burrowpipe-mole-cricket",  # 薬草売りの土笛ケラ
    "n_thorn_kid": "walking_cactus",  # とげとげサボテン
    "n_king_shadow": "mon-0271-shadowfeeder_carrier",  # 魔王の影
    "mk_lord_minion": "maw_glutton",  # 魔王の手先
    "n_gold_mole": "kobold_miner",  # 金掘りコボルト
    "n_gold_squid": "mon-0869-forkrill-springseeder",  # 泉まきウオ
    "sw_flame_gizmo": "mon-0757-elbowstep-marshal",  # ひじ打ち隊長
    "n_tactics_imp": "mon-0730-paddleclaw-marshal",  # 作戦好きのカニ隊長
    "n_iron_killer": "clockwork_sentinel",  # 鉄の殺戮機
    "n_star_library": "mon-0619-blank-tally-register",  # 白紙の印字機
    "bt_fist_dojo": "mon-0294-echoport_spire",  # 鼓舞の音孔塔
}
LEGEND = {"n_asura_lord", "pr_prayer", "n_dandelion", "n_knell", "n_sleeper", "n_rival_blade", "pr_dawn_maiden", "sw_general", "mc_diamond_slime", "n_dark_lord"}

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
    only = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None
    for cid, mid in ART.items():
        if only and cid not in only:
            continue
        src = source(src_dir, mid)
        make(src, 256).save(os.path.join(ROOT, "card", cid + ".webp"), "WEBP", quality=88, method=6)
        if cid in LEGEND:
            make(src, 512).save(os.path.join(ROOT, "big", cid + ".webp"), "WEBP", quality=88, method=6)
        print(cid)
