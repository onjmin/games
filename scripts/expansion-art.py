"""星札デュエルの拡張パック（淫夢・クッキー☆）のカードの絵を作る。

素材は D:/音MAD素材 にある他の方の作品。ゲームで使うぶんだけを切りぬき・縮小して
public/hoshifuda/card/<id>.webp（レジェンドレアは big/<id>.webp も）に書き出す。
青や緑の背景（クロマキー）は抜き、縦長の立ち絵は上のほう（顔から胸）を使う。

使い方: python scripts/expansion-art.py
"""

import os

from PIL import Image

M = "D:/音MAD素材"
INM = f"{M}/淫夢/淫夢アルティメットスターターパック2024ver1.1"
CK = f"{M}/クッキー☆/正規化済み汎用クッキー☆静画素材パック/icon"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda")

# カードid → 素材
ART = {
    "im_inmukun": f"{INM}/一軍その１/淫夢くんまとめ/淫夢くん素材/完全勝利した淫夢くんガッツポーズ.png",
    "im_tdn": f"{INM}/一軍その１/TDNまとめ/TDN素材/TDN.png",
    "im_kmr": f"{INM}/一軍その１/KMRまとめ/KMR素材/茶碗の欠片兄貴式新素材/[立つ]/[.半袖 正面]/憂鬱a1.png",
    "im_mur": f"{INM}/一軍その１/MURまとめ/MUR素材/茶碗の欠片兄貴式新素材/[立つ]/[立つ・ポロシャツ正面]/[ポロ はだし]/はだし知将 得意げまばたきa1.png",
    "im_hide": f"{INM}/一軍その４/ひでまとめ/ひで素材/ひでangry face.png",
    "t_im_darkhide": f"{INM}/一軍その４/ひでまとめ/ひで素材/反逆の影　ひで素材/ひでサイボーグ2.png",
    "im_karate": f"{INM}/【INM】オブジェクト/空手部関係/ミウキム.png",
    "im_tnok": f"{INM}/一軍その１/TNOKまとめ/TNOK素材/えらそうなTNOKの顔.png",
    "im_cyclops": f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材/サイクロップス先輩/サイクロプス先輩 立ち.png",
    "im_cyberz": f"{INM}/一軍その３/サイバーZ02(松平ジョー)まとめ/サイバーZ02(松平ジョー)素材/EMT画像2/emt10.png",
    "im_kbtit": f"{INM}/一軍その４/タクヤさんまとめ/タクヤさん素材/KBTIT_にやり-removebg-preview_kao.png",
    "im_bb": f"{INM}/【INM】オブジェクト/アクシード三銃士・カーリー関係/061966bc.jpg",
    # 胴着の AKYS は「気合を溜めるAKYS.mp4」の2秒目のコマ（D:/音MAD素材/AI/ に置いた）
    "im_akys": f"{M}/AI/淫夢/AKYS/気合を溜めるAKYS_2秒.png",
    "t_im_katana": f"{INM}/一軍その４/おじさんまとめ/おじさん素材/刀おじさん/刀１.png",
    "im_ojisan": f"{INM}/一軍その４/おじさんまとめ/おじさん素材/虐待おじさん_立ち.png",
    "im_pinky": f"{INM}/一軍その２/ピンキーまとめ/ピンキー素材/化け物ピンキー.jpg",
    "im_ondisk": f"{INM}/一軍その２/ONDISKまとめ/ONDISK素材/立ち姿ONDISK.png",
    "im_hirano": f"{INM}/一軍その４/平野店長まとめ/平野店長素材/HRN_語り手.png",
    "im_yajuu": f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材/yj_笑う.png",
    "im_go": f"{INM}/一軍その１/GOまとめ/GO素材/黙祷を捧げる神.png",
    "ck_sik": f"{CK}/SIK/SIK_40i.png",
    "ck_ri": f"{CK}/RI/RI_09i.png",
    "ck_bnkrg": f"{CK}/BNKRG/BNKRG_27i_立ち_閃き.png",
    "ck_azs": f"{CK}/AZS/AZS_50i.png",
    "ck_rest": f"{CK}/RU/RU_20i_ぷはー_え.png",
    "ck_ru": f"{CK}/RU/RU_50i.png",
    "ck_udk": f"{CK}/UDK/UDK_35i_凛々しい.png",
    "ck_spark": f"{CK}/UDK/UDK_21i_どけって言ったろ空・・・.png",
    "ck_nyn": f"{CK}/NYN/NYN_56i_捜査官1.png",
    "ck_mz": f"{CK}/MZ/MZ_42i_im4218569_013.png",
    "ck_icg": f"{CK}/ICG/ICG_81i_開いた口が塞がらない.png",
    "ck_snnn": f"{CK}/SNNN/SNNN_63i_アイドルンバももか.png",
    "ck_sz": f"{CK}/SZ/SZ_70i.png",
    "ck_rrm": f"{CK}/RRM/RRM_60i_ヤンデレ_03怒.png",
    "ck_diyusi": f"{CK}/DIYUSI/DIYUSI_35i.png",
    "ck_knn": f"{CK}/KNN/KNN_45i.png",
    "t_ck_knn": f"{CK}/KNN/KNN_63i.png",
    "ck_alc": f"{CK}/HNS/HNS_70i.png",
}
# ニコニコ静画から落とした素材（D:/音MAD素材/AI/ に置いた）。「道路標識☆」杉苔さん im9957633。
# 1枚に標識がならんでいるので、(左, 上, 右, 下) の割合で切りぬく
SIGN = f"{M}/AI/クッキー☆/標識/im9957633_道路標識☆_杉苔.png"
ART["t_ck_stop"] = (SIGN, (0.515, 0.62, 0.616, 0.765))
ART["t_ck_rock"] = (SIGN, (0.482, 0.211, 0.592, 0.39))
ART["t_ck_closed"] = (SIGN, (0.012, 0.746, 0.127, 0.923))

LEGEND = {"im_yajuu", "im_go", "ck_knn", "ck_alc"}
# 上から何割を使うか（立ち絵の上半身だけにしたいもの）
TOP = {"im_cyclops": 0.5}


def key_out(im: Image.Image) -> Image.Image:
    """四隅が青か緑（透明でない）なら、その色を抜く"""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg = max(corners, key=corners.count)
    r, g, b, a = bg
    if a == 0:
        return im
    if not (b > 60 and b > r + 40 and b > g + 40) and not (
        g > 150 and g > r + 80 and g > b + 80
    ):
        return im
    out = []
    for p in im.getdata():
        d = abs(p[0] - r) + abs(p[1] - g) + abs(p[2] - b)
        k = 0 if d < 150 else 255 if d > 220 else int((d - 150) * 255 / 70)
        out.append((*p[:3], min(p[3], k)))
    im.putdata(out)
    return im


def make(cid: str, src, size: int) -> Image.Image:
    if isinstance(src, tuple):
        src, (l, t, r, b) = src
        im = Image.open(src).convert("RGBA")
        w, h = im.size
        im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))
    else:
        im = Image.open(src)
    im = key_out(im)
    bbox = im.getchannel("A").getbbox()
    if bbox:
        im = im.crop(bbox)
    w, h = im.size
    if cid in TOP:
        im = im.crop((0, 0, w, int(h * TOP[cid])))
        bbox = im.getchannel("A").getbbox()
        if bbox:
            im = im.crop(bbox)
        w, h = im.size
    cropped = h > w * 1.15 or cid in TOP
    if cropped:
        im = im.crop((0, 0, w, int(w * 1.15)))
    im.thumbnail((size, size), Image.LANCZOS)
    if im.width < size * 0.6 and im.height < size * 0.6:
        s = size * 0.9 / max(im.size)
        im = im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    x = (size - im.width) // 2
    y = size - im.height if cropped else (size - im.height) // 2
    canvas.paste(im, (x, y), im)
    return canvas


if __name__ == "__main__":
    for cid, src in ART.items():
        make(cid, src, 256).save(os.path.join(OUT, "card", f"{cid}.webp"), quality=85)
        if cid in LEGEND:
            make(cid, src, 512).save(os.path.join(OUT, "big", f"{cid}.webp"), quality=85)
        print(cid)
