"""星札デュエルのストーリーの立ち絵（表情ちがい）を作る。

せりふの感情（joy 喜び・angry 怒り・shock 驚き・sad 悲しみ・evil 悪い顔・norm ふだん）ごとに
素材を選び、public/hoshifuda/face/<カードid>_<感情>.webp に書き出す。
ない感情はカードの絵を使う。書き出したものの一覧は src/hoshifuda/faces.ts に書く。
切りぬき・クロマキー抜きは expansion-art.py の make と同じ。

使い方: python scripts/story-faces.py
"""

import importlib.util
import os

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location("art", os.path.join(HERE, "expansion-art.py"))
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)

INM, CK = art.INM, art.CK
KMR = f"{INM}/一軍その１/KMRまとめ/KMR素材/茶碗の欠片兄貴式新素材/[立つ]/[.半袖 正面]"
MUR = f"{INM}/一軍その１/MURまとめ/MUR素材/茶碗の欠片兄貴式新素材/[立つ]/[立つ・ポロシャツ正面]/[ポロ はだし]"
YJ = f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材"
HIDE = f"{INM}/一軍その４/ひでまとめ/ひで素材"
GO = f"{INM}/一軍その１/GOまとめ/GO素材"
OJI = f"{INM}/一軍その４/おじさんまとめ/おじさん素材"
HRN = f"{INM}/一軍その４/平野店長まとめ/平野店長素材"
AKYS = f"{INM}/一軍その２/AKYSまとめ/AKYS素材"
ONDISK = f"{INM}/一軍その２/ONDISKまとめ/ONDISK素材"

FACES = {
    "im_kmr": {
        "norm": f"{KMR}/憂鬱a1.png",
        "joy": f"{KMR}/微笑a1.png",
        "sad": f"{KMR}/泣くa1.png",
        "shock": f"{KMR}/驚愕a1.png",
        "angry": f"{KMR}/見据える1a1.png",
    },
    "im_mur": {
        "norm": f"{MUR}/はだし正面 池沼a1.png",
        "joy": f"{MUR}/はだし正面 にやにやa1.png",
        "angry": f"{MUR}/はだし正面 激怒a1.png",
        "sad": f"{MUR}/はだし真横 泣きa1.png",
        "shock": f"{MUR}/はだし呆然 真顔目力a1.png",
    },
    "im_yajuu": {
        "evil": f"{YJ}/yj_悪だくみ.png",
        "angry": f"{YJ}/憤怒の表情を浮かべる先輩BB.jpg",
    },
    "im_akys": {"angry": f"{AKYS}/睨むAKYS.png"},
    "im_hide": {
        "angry": f"{HIDE}/キレるひで.png",
        "shock": f"{HIDE}/絶叫ひでBB.png",
        "sad": f"{HIDE}/絶叫ひでBB.png",
    },
    "im_ojisan": {
        "sad": f"{OJI}/反逆の影　おじさん/懇願おじさん.png",
    },
    "im_go": {
        "joy": f"{GO}/GO_無邪気に笑う.png",
    },
    "im_hirano": {
        "evil": f"{HRN}/HRN_決め顔.png",
        "shock": f"{HRN}/HRN_怪訝BB.png",
        "angry": f"{HRN}/HRN_能力開放.png",
    },
    "im_ondisk": {"shock": f"{ONDISK}/ONDISK_驚き.png"},
    "ck_sik": {
        "joy": f"{CK}/SIK/SIK_75i.png",
        "shock": f"{CK}/SIK/SIK_37i.png",
        "angry": f"{CK}/SIK/SIK_62i.png",
        "sad": f"{CK}/SIK/SIK_80i.png",
        "evil": f"{CK}/SIK/SIK_59i.png",
    },
    "ck_knn": {
        "joy": f"{CK}/KNN/KNN_40i.png",
        "evil": f"{CK}/KNN/KNN_50i.png",
        "shock": f"{CK}/KNN/KNN_79i.png",
        "angry": f"{CK}/KNN/KNN_41i.png",
    },
    "ck_alc": {
        "norm": f"{CK}/HNS/HNS_02i_ほんへ03_おみやげ.png",
        "joy": f"{CK}/HNS/HNS_07i_ほんへ08_霊夢は逞しく.png",
        "shock": f"{CK}/HNS/HNS_34i_ほんへ33_魔理沙ぁぁぁ.png",
        "angry": f"{CK}/HNS/HNS_15i_ほんへ14_アリスよ.png",
        "evil": f"{CK}/HNS/HNS_71i.png",
        "sad": f"{CK}/HNS/HNS_19i_ほんへ18_ぅんぐっ！.png",
    },
    "ck_mz": {
        "joy": f"{CK}/MZ/MZ_09i_sm32730679_9.png",
        "shock": f"{CK}/MZ/MZ_03i_sm32730679_4.png",
        "sad": f"{CK}/MZ/MZ_23i_sm32730679_21.png",
        "angry": f"{CK}/MZ/MZ_12i_sm32730679_12.png",
    },
    "ck_azs": {"joy": f"{CK}/AZS/AZS_75i.png", "angry": f"{CK}/AZS/AZS_24i.png"},
    "ck_ri": {
        "sad": f"{CK}/RI/RI_27i.png",
        "shock": f"{CK}/RI/RI_44i.png",
        "joy": f"{CK}/RI/RI_45i.png",
    },
    "ck_ru": {
        "joy": f"{CK}/RU/RU_17i_ぷはー.png",
        "angry": f"{CK}/RU/RU_26i_クォラ！.png",
        "shock": f"{CK}/RU/RU_46i_驚き.png",
        "sad": f"{CK}/RU/RU_40i_泣きそう.png",
    },
    "ck_udk": {
        "joy": f"{CK}/UDK/UDK_27i_よっしゃ！.png",
        "shock": f"{CK}/UDK/UDK_39i_忘れてたああああ！.png",
        "angry": f"{CK}/UDK/UDK_05i_いばるな！.png",
        "sad": f"{CK}/UDK/UDK_23i_ひっどいぜ（げほげほ）.png",
    },
    "ck_bnkrg": {
        "joy": f"{CK}/BNKRG/BNKRG_28i_笑顔.png",
        "angry": f"{CK}/BNKRG/BNKRG_24i_立ち_怒り.png",
        "shock": f"{CK}/BNKRG/BNKRG_29i_驚く.png",
        "sad": f"{CK}/BNKRG/BNKRG_23i_泣き.png",
        "evil": f"{CK}/BNKRG/BNKRG_21i_悪だくみ.png",
    },
    "ck_snnn": {
        "norm": f"{CK}/SNNN/SNNN_21i_立ち真顔.png",
        "joy": f"{CK}/SNNN/SNNN_22i_立ち笑い.png",
        "angry": f"{CK}/SNNN/SNNN_37i_立ちキレ.png",
        "shock": f"{CK}/SNNN/SNNN_24i_立ち驚き2.png",
        "sad": f"{CK}/SNNN/SNNN_18i_立ち呆れ.png",
    },
    "ck_icg": {
        "angry": f"{CK}/ICG/ICG_66i_怒り.png",
    },
    "ck_nyn": {
        "joy": f"{CK}/NYN/NYN_14i_至福.png",
        "angry": f"{CK}/NYN/NYN_02i_シンメトリ―怒り.png",
        "evil": f"{CK}/NYN/NYN_07i_悪い顔.png",
        "sad": f"{CK}/NYN/NYN_11i_絶望1.png",
        "shock": f"{CK}/NYN/NYN_16i_驚く.png",
    },
    "ck_sz": {
        "evil": f"{CK}/SZ/SZ_12i_立ち絵_悪顔1.png",
        "angry": f"{CK}/SZ/SZ_53i_ぽんこつ_F_ふきげん.png",
        "shock": f"{CK}/SZ/SZ_44i_ぽんこつ_C_にげよう.png",
    },
    "ck_rrm": {
        "norm": f"{CK}/RRM/RRM_58i_ヤンデレ_01微笑.png",
        "joy": f"{CK}/RRM/RRM_30i_立ち絵_004_笑顔1.png",
        "sad": f"{CK}/RRM/RRM_61i_ヤンデレ_04悲.png",
        "evil": f"{CK}/RRM/RRM_42i_立ち絵_016_得意げ.png",
    },
}

if __name__ == "__main__":
    out = os.path.join(art.OUT, "face")
    os.makedirs(out, exist_ok=True)
    for cid, m in FACES.items():
        for emo, src in m.items():
            if not os.path.exists(src):
                print("ない:", cid, emo, src)
                continue
            art.make(cid, src, 384).save(os.path.join(out, f"{cid}_{emo}.webp"), quality=85)
        print(cid, " ".join(m))
    # ゲームが使う一覧（書き出せたものだけ）
    have = sorted(x[:-5] for x in os.listdir(out) if x.endswith(".webp"))
    ts = os.path.join(HERE, "..", "src", "hoshifuda", "faces.ts")
    with open(ts, "w", encoding="utf-8", newline="\n") as fp:
        fp.write("// scripts/story-faces.py が書き出す。ストーリーの立ち絵の表情（カードid_感情）\n")
        fp.write("export const FACES: ReadonlySet<string> = new Set([\n")
        for x in have:
            fp.write(f'\t"{x}",\n')
        fp.write("]);\n")
