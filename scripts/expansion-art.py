"""星札デュエルの拡張パック（淫夢・クッキー☆）のカードの絵を作る。

素材は D:/音MAD素材 にある他の方の作品。ゲームで使うぶんだけを切りぬき・縮小して
public/hoshifuda/card/<id>.webp（レジェンドレアは big/<id>.webp も）に書き出す。
青や緑の背景（クロマキー）は抜き、縦長の立ち絵は上のほう（顔から胸）を使う。

使い方: python scripts/expansion-art.py
"""

import os

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

M = "D:/音MAD素材"
INM = f"{M}/淫夢/淫夢アルティメットスターターパック2024ver1.1"
CK = f"{M}/クッキー☆/正規化済み汎用クッキー☆静画素材パック/icon"
# 動画（D:/音MAD素材/AI/クッキー☆/BB/<sm番号>/source.mp4）から ffmpeg で切り出したコマ
AIC = f"{M}/AI/クッキー☆/BB"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda")

# カードid → 素材
ART = {
    "im_inmukun": f"{INM}/一軍その１/淫夢くんまとめ/淫夢くん素材/完全勝利した淫夢くんガッツポーズ.png",
    "im_tdn": f"{INM}/一軍その１/TDNまとめ/TDN素材/TDN.png",
    "im_kmr": f"{INM}/一軍その１/KMRまとめ/KMR素材/KMRの眼光png.png",
    "im_mur": f"{INM}/一軍その１/MURまとめ/MUR素材/ニヤリMUR.png",
    "im_hide": f"{INM}/一軍その４/ひでまとめ/ひで素材/ひでangry face.png",
    "im_karate": f"{INM}/【INM】オブジェクト/空手部関係/ミウキム.png",
    "im_tnok": f"{INM}/一軍その１/TNOKまとめ/TNOK素材/えらそうなTNOKの顔.png",
    "im_cyclops": f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材/サイクロップス先輩/サイクロプス先輩 立ち.png",
    "im_cyberz": f"{INM}/一軍その３/サイバーZ02(松平ジョー)まとめ/サイバーZ02(松平ジョー)素材/EMT画像2/emt10.png",
    "im_kbtit": f"{INM}/一軍その４/タクヤさんまとめ/タクヤさん素材/KBTIT_にやり-removebg-preview_kao.png",
    "im_bb": f"{INM}/【INM】オブジェクト/アクシード三銃士・カーリー関係/061966bc.jpg",
    # 胴着の AKYS は「気合を溜めるAKYS.mp4」の2秒目のコマ（D:/音MAD素材/AI/ に置いた）
    "im_akys": f"{M}/AI/淫夢/AKYS/気合を溜めるAKYS_2秒.png",
    # 建物。野獣邸は4章の野獣邸、ほのぼの神社と新宿調教センターはニコニコ静画（im10744921・im11591741）
    "im_yajuutei": f"{INM}/【INM】オブジェクト/4章関係/野獣邸.png",
    "im_shinjuku_center": f"{M}/AI/淫夢/静画/im11591741/thumb_l.jpg",
    "im_shimokita": f"{INM}/【INM】オブジェクト/下北沢・聖地関係/背景素材_下北沢駅.jpg",
    "im_akagi_realty": f"{INM}/【INM】オブジェクト/カーリー関係/_職場淫猥白書9赤城不動産編/143000円の家の窓BB.png",
    "ck_honobono_shrine": f"{M}/AI/クッキー☆/静画/im10744921/thumb_l.jpg",
    "ck_rikkyo": f"{M}/AI/クッキー☆/静画/im10746165/thumb_l.jpg",
    # 武器の札なので、持っている人ではなくチェーンソーのところだけを切る
    "ck_chainsaw": (f"{M}/AI/クッキー☆/静画/im11462027/thumb_l.jpg", (0.02, 0.08, 0.655, 0.54)),
    "ck_stone": (f"{M}/AI/クッキー☆/静画/im11581663/thumb_l.jpg", (0.15, 0.05, 0.85, 0.95)),
    "ck_okashi_shop": f"{M}/AI/クッキー☆/静画/im10398226/thumb_l.jpg",
    # ニコニコ本社とKIRINくんは淫夢素材パックの「ニコニコ本社(爆発物)」から（KIRINくんは「自ら逃げることを覚えたKIRINくんBB」の6秒目のコマ）
    "im_nico_hq": f"{INM}/【INM】オブジェクト/ニコニコ本社(爆発物)/本社.png",
    "im_kirin": f"{M}/AI/淫夢/BB/KIRINくん/走るKIRINくん_6秒.png",
    # 淫夢三大ウェポン（由来はばらばら。3本とも淫夢パック）。ニコニコ静画の絵（淫夢ノ一太刀 im6846630・★邪剣『夜』 im4547433・聖剣≪月≫を手に入れたYMN姉貴 im5417664）
    "im_ichitachi": (f"{M}/AI/淫夢/静画/im6846630/thumb_l.jpg", (0.2, 0.0, 1.0, 0.8)),
    "im_jaken": f"{M}/AI/淫夢/静画/im4547433/thumb_l.jpg",
    # 邪剣・夜逝魔衝音は、野獣先輩BB作成キットのおまけの刀を暗い紫にしたもの
    "im_jaken_full": f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材/野獣先輩BB作成キット/おまけ/刀.png",
    "im_seiken": (f"{M}/AI/淫夢/静画/im5417664/thumb_l.jpg", (0.0, 0.0, 0.75, 0.75)),
    # 夜雨『血繰』は虐待おじさんの刀（「刀を持つおじさん画像19枚」sm29197810 の刀１４。投稿者が「妖刀・夜銘『血繰』」と書いている）。
    # 炎刃『漸灰』は「淫夢之一太刀大百科 炎刃漸灰」（sm32954992）の12秒目に出る刀。どちらも sword() で刀だけを切る
    "im_chiguri": f"{INM}/一軍その４/おじさんまとめ/おじさん素材/刀おじさん/刀１４.png",
    "im_zenkai": f"{M}/AI/淫夢/BB/sm32954992/漸灰_12秒.png",
    # 双打『陽』は決まった絵がないので、刀１４の刀を2本交差させる。本刀『日本刀』は「歩くRRM姉貴GB+α」（sm30949580）の22秒目に出る刀
    # 木刀「秀」（淫夢之一太刀のハズレ）は決まった絵がないので、木刀の写真（Wikimedia Commons の Ironwood bokken・JackPotte さん・CC BY-SA 3.0）
    "t_im_bokuto": f"{M}/AI/その他/木刀/Ironwood_bokken.png",
    "im_souda": f"{INM}/一軍その４/おじさんまとめ/おじさん素材/刀おじさん/刀１４.png",
    "ck_katana": f"{AIC}/sm30949580/本当日本刀_22秒.png",
    "im_ojisan": f"{INM}/一軍その４/おじさんまとめ/おじさん素材/虐待おじさん_立ち.png",
    # 植木鉢くんから出る虐待おじさんは「高い植木鉢を壊されてカンカンなおじさんBB」（sm25585889）の1秒目のコマ
    "t_im_ojisan": (f"{M}/AI/淫夢/BB/sm25585889/ガチギレおじさん_1秒.png", (0.35, 0.0, 1.0, 0.8)),
    # 植木鉢くんは「植木鉢先輩BB sm21688958」の1秒目のコマから、顔を外して鉢だけを切った
    "im_uekibachi": (f"{M}/AI/淫夢/BB/sm21688958/植木鉢先輩_1秒.png", (0.26, 0.47, 0.73, 1.0)),
    # ふつうのピンキーは「高画質ピンキーBB.mp4」の2.5秒目のコマ。変身した姿は「デデドン.mp4」の0.4秒目のシンメトリーの化物顔
    # （デデドン！（絶望）の鳴る瞬間に出る顔）。右下のすかし文字は、顔の左半分を右に写して消した（D:/音MAD素材/AI/ に置いた）
    "im_pinky": f"{M}/AI/淫夢/ピンキー/ピンキー_高画質BB_2.5秒.png",
    "im_pinky2": (f"{M}/AI/淫夢/ピンキー/デデドン_0.4秒_左右対称.png", (0.219, 0.0, 0.781, 1.0)),
    "im_ondisk": f"{INM}/一軍その２/ONDISKまとめ/ONDISK素材/立ち姿ONDISK.png",
    "im_hirano": f"{INM}/一軍その４/平野店長まとめ/平野店長素材/HRN_語り手.png",
    "im_yajuu": f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材/yj_笑う.png",
    # 翼の生えた GO は「GO_羽.mp4」の5.5秒目のコマ（D:/音MAD素材/AI/ に置いた）
    "im_go": f"{M}/AI/淫夢/GO/GO_羽_5.5秒.png",
    "ck_sik": f"{CK}/SIK/SIK_56i.png",
    "ck_ri": f"{CK}/RI/RI_09i.png",
    "ck_bnkrg": f"{CK}/BNKRG/BNKRG_27i_立ち_閃き.png",
    "ck_azs": f"{CK}/AZS/AZS_50i.png",
    "ck_ru": f"{CK}/RU/RU_50i.png",
    "ck_udk": f"{CK}/UDK/UDK_35i_凛々しい.png",
    "ck_nyn": f"{CK}/NYN/NYN_22i.png",
    "ck_mz": f"{CK}/MZ/MZ_42i_im4218569_013.png",
    "ck_icg": f"{CK}/ICG/ICG_81i_開いた口が塞がらない.png",
    "ck_snnn": f"{CK}/SNNN/SNNN_63i_アイドルンバももか.png",
    "ck_sz": f"{CK}/SZ/SZ_25i_ほんへ_1_気づき.png",
    "ck_rrm": f"{CK}/RRM/RRM_60i_ヤンデレ_03怒.png",
    "ck_diyusi": f"{CK}/DIYUSI/DIYUSI_35i.png",
    "ck_knn": f"{CK}/KNN/KNN_45i.png",
    "ck_alc": f"{CK}/HNS/HNS_70i.png",
    "ck_mgr": f"{AIC}/sm32447027/MGR_ノリノリ.png",
    "ck_rma": f"{AIC}/sm43978987/RMA_そーなのかー.png",
    "ck_joker": f"{CK}/JOKER/JOKER_45i_煽る.png",
    "ck_hsi": f"{AIC}/sm34730909/HSI_立ち.png",
    "ck_blackknn": f"{CK}/KNN/KNN_00i_MMD_1_1.png",
    "ck_metalhsi": f"{AIC}/sm37395936/メタルHSI_立ち.png",
    "im_kyn": f"{INM}/一軍その２/KYNまとめ/KYN素材/KYN_スーツ.png",
    "im_aok": f"{INM}/一軍その２/AOKまとめ/AOK素材/AOK_こらえる.png",
    "im_siy": f"{INM}/一軍その２/SIYまとめ/SIY素材/SIY透過素材/SnapCrab_NoName_2017-3-1_23-53-32_No-00.png",
    "im_893": f"{INM}/一軍その２/イニ義893まとめ/イニ義893素材/イニ義893の全身.png",
    "im_emt": f"{INM}/一軍その２/EMTくんまとめ/EMTくん素材/おしゃれな私服姿のEMTくん.png",
    "im_majime": f"{INM}/一軍その１/マジメくんまとめ/マジメくん素材/マジメ君の立ち絵.png",
    "im_htn": f"{INM}/一軍その１/HTNまとめ/HTN素材/HTN_こっちを見る.jpg",
    "im_ofera": f"{INM}/一軍その２/おフェラ座の怪人まとめ/おフェラ座の怪人素材/おフェラ座の怪人 ほぼ全身.png",
    "im_ikusa": f"{INM}/一軍その２/軍畑先輩まとめ/軍畑先輩素材/アクエリアスを飲む軍畑先輩.png",
    "im_incho": f"{INM}/一軍その２/院長(Fatherless)まとめ/院長(Fatherless)素材/院長01.png",
    "im_tty": f"{INM}/一軍その３/TTYまとめ/TTY素材/TTY 1.png",
    "im_cyberz2": f"{INM}/一軍その３/サイバーZ02(松平ジョー)まとめ/サイバーZ02(松平ジョー)素材/9450878 ライダーキックサイバーZ2号.png",
    "im_2000": f"{INM}/一軍その３/二千ドル男まとめ/二千ドル男素材/C1RlMdlUkAA1a4T.jpg",
    "im_yajuuzoku": f"{INM}/一軍その３/野獣の一族まとめ/野獣兄まとめ/野獣兄素材/スーツ野獣兄.png",
    "im_hnd": f"{INM}/一軍その３/HND△まとめ/HND△素材/HND△ 1.png",
    "im_inari": f"{INM}/一軍その４/いなり男まとめ/いなり男素材/眠る第二のいなり男.png",
    "im_junpei": f"{INM}/一軍その４/じゅんぺいまとめ/じゅんぺい素材/じゅんぺい補間-removebg-preview.png",
    "im_poitero": f"{INM}/一軍その４/ポイテーロまとめ/ポイテーロ素材/ポイテーロ.png",
    "im_nakano": f"{INM}/一軍その４/中野くんまとめ/中野くん素材/下を見る中野君.png",
    "im_kanto": f"{INM}/一軍その４/関東クレーマーまとめ/関東クレーマー素材/涙を堪える関東クレーマーPNG.png",
    "im_kansai": f"{INM}/一軍その４/関西クレーマーまとめ/関西クレーマー素材/カーリー.png",
    "im_akagi": f"{INM}/一軍その４/赤城まとめ/赤城素材/キレるアカギ.png",
    "ck_kohsi": f"{AIC}/sm30511725/こどもHSI_ギター.png",
    "ck_yzy": f"{AIC}/sm42233275/YZY_へい.png",
    "ck_yuh": f"{AIC}/sm27950438/YUH_立ち_透過.png",
    "ck_nisenyn": f"{AIC}/sm30759198/偽NYN_立ち.png",
    "ck_krkntn": f"{AIC}/sm28381046/KRKNTN_氷.png",
    # 「歩くRRM姉貴GB+α」（sm30949580）の31秒目、刀を抜いたところ
    "ck_rrm2": (f"{AIC}/sm30949580/RRM_抜刀_31秒.png", (0.272, 0.013, 0.672, 0.723)),
    "ck_esk": f"{AIC}/sm23080052/ESK_立ち.png",
    "ck_ornhsi": f"{AIC}/sm32706391/ORNHSI_火を噴く.png",
    "ck_kofji": f"{AIC}/sm33866250/kofji_サックス.png",
    "ck_vvan": f"{AIC}/sm35353180/VVAN_手招き.png",
    "ck_snk": f"{AIC}/sm27039700/SNK_立ち.png",
    "ck_hayakuchi": f"{AIC}/sm27477560/早口おばさん_立ち.png",
    "ck_zrkl": f"{AIC}/sm34366972/ZRKL_サンタ.png",
    # 闇堕ちRI姉貴は、ふつうのRI姉貴と見分けられるように、白目になった顔のアップ（ズームイン版の44.5秒目）
    "ck_darkri": (f"{AIC}/sm39418958/闇堕ちRI_白目.png", (0.05, 0.15, 0.6, 1.0)),
    "ck_osni": f"{AIC}/sm24099727/OSNI_立ち.png",
    "ck_ndk": f"{AIC}/sm31733757/NDK_お空.png",
    "ck_hns": f"{CK}/HNS/HNS_23i_ほんへ22_たてなが全身.png",
    "ck_psr": f"{AIC}/sm29030288/PSR_中指_透過.png",
    "ck_ktk": f"{AIC}/sm23196891/KTK_小悪魔.png",
    "ck_tis": f"{AIC}/sm25027312/TIS_パチュリー.png",
    # アリス役のTIS姉貴は「アリス大佐BB_10連発」（sm28431089）のボスチェアのコマ。ALCTISのBB素材でいちばん見られている
    "ck_alctis": (f"{AIC}/sm28431089/ALCTIS_ボスチェア_46.9秒.png", (0.29, 0.0, 0.63, 0.68)),
    # 頭がパーンのポーズの絵（ニコニコ大百科「エア本さん」のお絵カキコ oekaki/7054）
    "im_eahon": f"{M}/AI/淫夢/静画/エア本さん_パーン_大百科お絵カキコ7054.png",
    "im_billy": f"{M}/AI/淫夢/BB/sm24936336/ビリー_エアピアノ.png",
    "im_batman": f"{M}/AI/淫夢/切り抜き/バットマン_立ち.png",
    "im_devilhide": f"{M}/AI/淫夢/切り抜き/デビルひで_翼.png",
    "im_symdb": f"{M}/AI/淫夢/切り抜き/シンメトリーDB.png",
    "im_nikuoja": f"{M}/AI/淫夢/切り抜き/肉体派おじゃる丸_立ち.png",
    "im_yajuuchichi": f"{M}/AI/淫夢/切り抜き/野獣父_親指.png",
    "im_dragon": f"{INM}/一軍その３/ドラゴン田中まとめ/ドラゴン田中素材/ドラ田.png",
    "im_snj": f"{M}/AI/淫夢/切り抜き/SNJ_立ち.png",
    "im_db": f"{M}/AI/淫夢/切り抜き/DB_GB.png",
    "im_aknm": f"{M}/AI/淫夢/パック抜き出し/二軍/AKNMまとめ/AKNM素材/AKNM 全身.png",
    "im_homocop": f"{M}/AI/淫夢/切り抜き/ホモコップ_敬礼.png",
    "im_unteian": f"{M}/AI/淫夢/切り抜き/うんち提案おじさん_トレイ.png",
    "im_popo": f"{M}/AI/淫夢/切り抜き/POPO_走る.png",
    "im_heitei": f"{M}/AI/淫夢/切り抜き/閉廷おじさん_両手.png",
    "im_kbs": f"{M}/AI/淫夢/切り抜き/KBSトリオ.png",
    # ASTK姉貴の歌で石になったユニット。古代の石像（Wikimedia Commons「Statue-Augustus transparent background」Omicroñ'R・CC BY-SA 4.0）
    "t_ck_stone": f"{M}/AI/クッキー☆/写真/Statue-Augustus_transparent_background.png",
    # KBSトリオから出る3人（金・暴力・SEX）
    "t_im_kbs_k": f"{INM}/一軍その２/KBSトリオまとめ/KBSトリオ素材/KBS_K_BF4.png",
    "t_im_kbs_b": f"{INM}/一軍その２/KBSトリオまとめ/KBSトリオ素材/KBS_B_BF4.png",
    "t_im_kbs_s": f"{INM}/一軍その２/KBSトリオまとめ/KBSトリオ素材/KBS_S_BF4.png",
    "im_mahiro": f"{M}/AI/淫夢/切り抜き/まひろ_立ち.png",
    "im_saber": f"{INM}/一軍その２/セイバー姉貴まとめ/セイバー姉貴素材/モーツァルト_前篇_汚濁の御子_.mp4_snapshot_03.09.225-removebg-preview.png",
    "im_genba": (f"{M}/AI/淫夢/切り抜き/現場監督_ジャケット.png", (0.5, 0, 1, 1)),
    "im_gaba": f"{M}/AI/淫夢/切り抜き/ガバ穴ダディー.png",
    "im_hori": f"{M}/AI/淫夢/切り抜き/ホリ・トオル.png",
    "im_yusaku": f"{M}/AI/淫夢/パック抜き出し/二軍/ゆうさくまとめ/ゆうさく素材/ゆうさく_作業着.png",
    "im_futomara": f"{M}/AI/淫夢/切り抜き/敏感ふとまら君.png",
    "im_ketsudeka": f"{M}/AI/淫夢/切り抜き/ケツデカ課長.png",
    "im_kacho": f"{M}/AI/淫夢/切り抜き/課長_舌.png",
    "im_genji": f"{INM}/その他bb/東山源次(淫夢)まとめ/東山源次(淫夢)素材/一部手描き東山源次素材/正面源次.png",
    "im_homogaki": f"{INM}/その他bb/ホモガキ素材/homogaki.png",
    "im_tsuuka": f"{M}/AI/淫夢/切り抜き/一般通過爺.png",
    "ck_swk": f"{AIC}/sm25612354/SWK_飛ぶ_透過.png",
    "ck_astk": f"{M}/AI/クッキー☆/静画/im4584382/ASTK_透過.png",
    "ck_turikichi": f"{AIC}/sm23149882/釣りキチおばさん_顔.png",
    # 覚醒UDK姉貴は、ふつうのUDK姉貴と見分けられるように、使用例のカットインでめがねをかけて八卦炉を向けるコマ（142.6秒目）
    "ck_udk2": (f"{AIC}/sm37549899/覚醒UDK_八卦炉.png", (0.17, 0.0, 0.73, 1.0)),
    # ばけものYUH姉貴は、ばけものゆうひぃでいちばん見られている nekubia さんの「MGR＆YUH(イチゴョVer)」（ニコニコ静画 im6574851）から、歯をむいた顔のあたりを切った
    "ck_bakeyuh": (f"{M}/AI/クッキー☆/静画/im6574851/thumb_l.jpg", (0.52, 0.1, 0.98, 0.52)),
    "ck_skrnbu": f"{AIC}/sm25595143/SKRNBU_立ち.png",
    "ck_jgn": f"{AIC}/sm24665219/JGN_立ち.png",
    "ck_goodhsi": f"{AIC}/sm31182207/HSIさん_立ち.png",
    "ck_srmy": f"{AIC}/sm32492554/SRMY_おどる.png",
    "ck_kglion": f"{AIC}/sm27338556/KGライオン.png",
    "ck_shisou": f"{AIC}/sm33049106/死相姉貴_立ち.png",
    "ck_rk": f"{AIC}/sm34674566/RK_立ち_透過.png",
    "ck_msrmznm": f"{AIC}/sm23745838/ZNM_宣伝看板.png",
    # AIK姉貴は咲夜役（クッキー☆☆二期）の姿。「AIKとりゅーがBB」（sm31130304）のコマ。ふちの黒い線を切る
    "ck_aik": (f"{AIC}/sm31130304/AIK咲夜_両手_74.3秒.png", (0.004, 0.004, 0.996, 0.996)),
    "ck_atud": f"{AIC}/sm26943146/ATUD_料理.png",
    "ck_hzn": f"{AIC}/sm22809956/HZN_透過.png",
    "ck_rudaikon": f"{AIC}/sm30531820/RU大根_透過.png",
    "ck_niwatori": f"{AIC}/sm23328506/にわとり.png",
    "ck_web": f"{AIC}/sm34544151/Web_立ち_透過.png",
    "ck_annyi": f"{AIC}/sm40475079/ANNYI_透過.png",
    "ck_maru": f"{AIC}/sm33130153/maru_透過.png",
    "ck_agcl": f"{AIC}/sm38950526/AGCL_透過.png",
    "im_hagger": f"{M}/AI/淫夢/切り抜き/ハガー市長_胸.png",
    "im_kbtit2": f"{M}/AI/淫夢/BB/sm36206580/KBTIT卍解_透過.png",
    "im_kanyo": f"{M}/AI/淫夢/写真/観葉植物/Starr_Rhapis_excelsa_960.jpg",
    "im_tkgw": f"{M}/AI/淫夢/切り抜き/TKGW_顔.png",
    "ck_derisakura": f"{M}/AI/クッキー☆/静画/im5475154/でりさくら_透過.png",
    "ck_hanaceleb": f"{M}/AI/クッキー☆/静画/im10859843/thumb_l.jpg",
    "t_ck_skr": (f"{M}/AI/クッキー☆/静画/im10859843/thumb_l.jpg", (0.05, 0.0, 0.62, 0.6)),
    "t_ck_yn": (f"{M}/AI/クッキー☆/静画/im10859843/thumb_l.jpg", (0.36, 0.26, 0.96, 0.86)),
    "ck_riran": (f"{M}/AI/クッキー☆/静画/im11292116/thumb_l.jpg", (0.28, 0, 1, 1)),
    "ck_sakenomi": (f"{AIC}/sm9720246/サケノミ_元.png", (0.02, 0.02, 0.46, 0.84)),
    "ck_sik2": f"{CK}/SIK/SIK_50i.png",
    "im_thanatos": f"{M}/AI/淫夢/BB/sm22909853/タナトスひで_帯刀.png",
    "im_tono": f"{INM}/一軍その１/遠野まとめ/遠野素材/TON-removebg-preview.png",
    "im_itten": f"{M}/AI/淫夢/切り抜き/一転攻勢_銃を構えるTDN.png",
    "im_dokata": f"{INM}/その他bb/変態糞土方まとめ/変態糞土方素材/変態糞土方.jpg",
    "im_imada": f"{INM}/一軍その１/野獣先輩まとめ/野獣先輩素材/今田耕司先輩/今田耕司先輩.png",
    "im_megadeath": f"{INM}/一軍その３/メガデス怪人まとめ/メガデス怪人素材/4260093 メガデス怪人 正面.png",
    "im_mnr": f"{INM}/一軍その２/MNRまとめ/MNR素材/MNR02.png",
    "im_kmr2": f"{INM}/一軍その１/KMRまとめ/KMR素材/覚醒/KMRの立ち絵02.png",
    "im_higekuma": f"{INM}/一軍その２/ヒゲクマ調教師まとめ/ヒゲクマ調教師素材/切り取り済み/立つヒゲクマややナナメ上半身のみ.png",
    "im_murkakka": f"{INM}/一軍その１/MURまとめ/MUR素材/MUR閣下/MUR閣下静止画BB/151109-010.png",
}
# 色を変えて別の姿にするもの（黒KNN＝黒く）
TINT = {"ck_blackknn", "im_jaken_full"}
# 左右反転
FLIP: set[str] = set()
# ニコニコ静画から落とした素材（D:/音MAD素材/AI/ に置いた）。「道路標識☆」杉苔さん im9957633。
# 1枚に標識がならんでいるので、(左, 上, 右, 下) の割合で切りぬく
SIGN = f"{M}/AI/クッキー☆/標識/im9957633_道路標識☆_杉苔.png"
ART["t_ck_stop"] = (SIGN, (0.515, 0.62, 0.616, 0.765))
ART["t_ck_rock"] = (SIGN, (0.482, 0.211, 0.592, 0.39))
ART["t_ck_closed"] = (SIGN, (0.012, 0.746, 0.127, 0.923))

# クッキー☆の特技は、透過したキャラの絵ではなく、本編（sm9720246「魔理沙とアリスのクッキーKiss」）で
# その台詞・その物が出る場面のコマをそのまま使う（下の台詞の枠は切る）
HON = f"{AIC}/sm9720246/本編_"
SCENE = {
    "ck_rest": (f"{HON}休憩の日_35秒.png", (0.12, 0.0, 0.7425, 0.83)),
    "ck_shrine": (f"{HON}神社閉店の日_41秒.png", (0.15, 0.0, 0.7725, 0.83)),
    "ck_omiyage": (f"{HON}おみやげ_54秒.png", (0.3775, 0.0, 1.0, 0.83)),
    "ck_otome": (f"{HON}恋する乙女のパワー_174秒.png", (0.1, 0.0, 0.7225, 0.83)),
    "ck_mspark": (f"{HON}マスタースパーク_1013.2秒.png", (0.0, 0.08, 0.555, 0.82)),
    "t_ck_cookie": (f"{HON}クッキー_1281.5秒.png", (0.15, 0.04, 0.85, 0.973)),
    "t_ck_chocolate": (f"{HON}板チョコ_1032秒.png", (0.4, 0.6, 0.685, 0.98)),
}
ART.update(SCENE)
# 淫夢の特技も、切りぬいた人物をそのまま札にしない（ユニットの札に見える）。
# 一転攻勢は効果の絵（Painterly Spell Icons・J. W. Bjerk さん・CC-BY 3.0）を背景にして、銃を撃つところにする
PSI = f"{M}/AI/その他/painterly-spell-icons"
CAST = {"im_itten": f"{PSI}/p3/explosion-sky-3.png", "im_chiguri": f"{PSI}/p3/horror-red-2.png", "im_zenkai": f"{PSI}/p1/fireball-red-3.png", "im_souda": f"{PSI}/p3/explosion-orange-3.png", "ck_katana": f"{PSI}/p3/explosion-magenta-2.png", "t_im_bokuto": f"{PSI}/p3/explosion-sky-3.png"}

LEGEND = {"im_jaken_full", "im_yajuu", "im_go", "im_akys", "im_kbtit", "im_thanatos", "im_eahon", "im_billy", "ck_knn", "ck_alc", "ck_blackknn", "ck_swk", "ck_astk", "ck_udk2", "ck_sik2", "im_pinky", "im_pinky2"}
# 細長い全身の絵で、上から何割を縦長のまま使うか（ふつうは幅×1.15で切るので顔だけになる）
LONG = {"ck_metalhsi": 0.5, "im_kirin": 1.0}
# 素材の解像度が低く、切ったあと小さくなるので絵いっぱいに広げるもの
UPSCALE = {"im_emt", "im_pinky"}
# 暗い色が札の背景と同化するので、白っぽいふちどりをつける
EDGE = {"im_jaken_full"}
# 切りぬいたあとに消すところ（切った絵の中の割合）。チェーンソーの右上に入る帽子のつば
ERASE = {"ck_chainsaw": (0.8, 0.0, 1.0, 0.4)}
# 上から何割を使うか（立ち絵の上半身だけにしたいもの）
TOP = {"im_cyclops": 0.5, "im_nikuoja": 0.6, "im_mahiro": 0.5}


# 人物が四隅にかかっていて背景の色を見つけられないもの（抜く色をここで決める）
KEY = {"t_im_kbs_k": (0, 23, 255, 255), "ck_darkri": (0, 0, 254, 255), "ck_stone": (0, 0, 0, 255), "im_jaken": (0, 0, 0, 255), "im_akagi_realty": (0, 0, 255, 255),
       # 黒い背景のまま（抜くと髪が消えてお面のようになる）
       "im_pinky2": (0, 0, 0, 0)}


def key_out(im: Image.Image, bg=None) -> Image.Image:
    """四隅が青か緑（透明でない）なら、その色を抜く"""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg = bg or max(corners, key=corners.count)
    r, g, b, a = bg
    if a == 0:
        return im
    if r + g + b < 30:
        # 黒い背景は、ふちからつながった暗いところだけ抜く（石の影を残す）
        m = ImageOps.grayscale(im.convert("RGB")).point(lambda v: 255 if v > 40 else 0)
        for x, y in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
            if m.getpixel((x, y)) == 0:
                ImageDraw.floodfill(m, (x, y), 128)
        alpha = m.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.GaussianBlur(1))
        im.putalpha(alpha)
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


def tint(im: Image.Image) -> Image.Image:
    """dark：暗い紫の影に"""
    a = im.getchannel("A")
    g = ImageOps.grayscale(im.convert("RGB"))
    g = ImageEnhance.Contrast(g).enhance(1.3)
    out = ImageOps.colorize(g, black=(8, 0, 16), mid=(50, 22, 66), white=(170, 130, 190))
    out = out.convert("RGBA")
    out.putalpha(a)
    return out


def cast(fg: Image.Image, back: str, size: int) -> Image.Image:
    """人物を効果の絵に重ねて、技を放っている絵にする"""
    bg = ImageEnhance.Brightness(Image.open(back).convert("RGB").resize((size, size), Image.LANCZOS)).enhance(0.8).convert("RGBA")
    glow = Image.new("RGBA", (size, size), (255, 250, 225, 0))
    glow.putalpha(fg.getchannel("A").filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(size // 50)).point(lambda v: int(v * 0.75)))
    bg.alpha_composite(glow)
    bg.alpha_composite(fg)
    return bg


# 刀だけを切る線（もとの絵の座標）と、ななめに置くための回転
SWORD = {
    "im_chiguri": ([(861, 148), (878, 148), (878, 253), (892, 253), (892, 272), (945, 560), (945, 680), (900, 680), (853, 272), (853, 253), (861, 253)], -52),
    "im_zenkai": ([(208, 44), (314, 86), (414, 139), (506, 199), (520, 200), (532, 204), (530, 216), (546, 222), (642, 290), (626, 322), (590, 300), (524, 254), (514, 252), (500, 256), (494, 246), (500, 230), (490, 228), (398, 176), (302, 119)], 0),
}


SWORD["im_souda"] = (SWORD["im_chiguri"][0], -45)
SWORD["t_im_bokuto"] = ([(76, 256), (100, 228), (200, 204), (600, 154), (1000, 112), (1400, 84), (1800, 64), (2200, 50), (2430, 50), (2464, 66), (2464, 100), (2440, 118), (2100, 126), (1840, 134), (1780, 132), (1400, 150), (1000, 180), (600, 222), (200, 262), (84, 276)], 45)
SWORD["ck_katana"] = (None, -45)  # 緑の背景を抜くだけ
# 札の中での刀の太さ（柄から何割までを切るか）
KATANA_CUT = 0.72


def glow(im: Image.Image, color) -> Image.Image:
    """刀のまわりに光をつける"""
    pad = Image.new("RGBA", (im.width + 40, im.height + 40), (0, 0, 0, 0))
    pad.paste(im, (20, 20))
    out = Image.new("RGBA", pad.size, (*color, 0))
    out.putalpha(pad.getchannel("A").filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(7)).point(lambda v: int(v * 0.8)))
    out.alpha_composite(pad)
    return out


def sword(cid: str, src: str) -> Image.Image:
    """持っている人や背景を外して、刀だけにする"""
    if cid == "ck_katana":
        im = key_out(Image.open(src))
        im = im.crop(im.getchannel("A").getbbox())
        im = im.crop((0, 0, int(im.width * KATANA_CUT), im.height))
        return glow(im.rotate(-45, Image.BICUBIC, expand=True), (255, 190, 205))
    im = Image.open(src).convert("RGBA")
    line, turn = SWORD[cid]
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).polygon(line, fill=255)
    if cid == "im_zenkai":
        # 灰色の背景との差を濃さにする（赤い光はうすく残る）
        r, g, b = im.convert("RGB").split()
        gray = Image.new("L", im.size, 127)
        diff = ImageChops.lighter(ImageChops.lighter(ImageChops.difference(r, gray), ImageChops.difference(g, gray)), ImageChops.difference(b, gray))
        alpha = diff.point(lambda v: max(0, min(255, (v - 12) * 3)))
    else:
        alpha = im.getchannel("A")
    im.putalpha(ImageChops.multiply(alpha, mask))
    im = im.crop(im.getchannel("A").getbbox())
    # 札は小さいので、柄から刃の途中までを大きく切る
    l, t, r, b = {"im_chiguri": (0, 0.1, 1, 0.68), "im_zenkai": (0.36, 0.3, 1, 1), "im_souda": (0, 0, 1, 0.8), "t_im_bokuto": (0.5, 0, 1, 1)}[cid]
    im = im.crop((int(l * im.width), int(t * im.height), int(r * im.width), int(b * im.height)))
    if cid == "im_chiguri":
        # 血を吸った刀：刃を赤くそめる
        a = im.getchannel("A")
        red = ImageOps.colorize(ImageOps.grayscale(im.convert("RGB")), black=(30, 0, 4), mid=(190, 16, 28), white=(255, 215, 205))
        red.putalpha(a)
        im.paste(red.crop((0, 72, im.width, im.height)), (0, 72))
        im = im.rotate(turn, Image.BICUBIC, expand=True)
        im = glow(im, (200, 0, 20))
    elif cid == "t_im_bokuto":
        # 黒い木なので、明るい木の色にする
        a = im.getchannel("A")
        wood = ImageOps.colorize(ImageOps.autocontrast(ImageOps.grayscale(im.convert("RGB")), cutoff=1), black=(96, 54, 22), mid=(184, 122, 62), white=(240, 200, 140))
        wood.putalpha(a)
        im = glow(wood.rotate(turn, Image.BICUBIC, expand=True), (255, 240, 200))
    elif cid == "im_souda":
        im = im.rotate(turn, Image.BICUBIC, expand=True)
        two = im.transpose(Image.FLIP_LEFT_RIGHT)
        two.alpha_composite(im)
        im = glow(two, (255, 225, 120))
    return im


def make(cid: str, src, size: int) -> Image.Image:
    if cid in SWORD:
        im = sword(cid, src)
    elif isinstance(src, tuple):
        src, (l, t, r, b) = src
        im = Image.open(src).convert("RGBA")
        w, h = im.size
        im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))
    else:
        im = Image.open(src)
    if cid not in SCENE and cid not in SWORD:  # 場面の絵は背景ごと使う
        im = key_out(im, KEY.get(cid))
    if cid in ERASE:
        l, t, r, b = ERASE[cid]
        im.paste((0, 0, 0, 0), (int(l * im.width), int(t * im.height), int(r * im.width), int(b * im.height)))
    if cid in TINT:
        im = tint(im)
    if cid in FLIP:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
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
    if cid in LONG:
        im = im.crop((0, 0, w, int(h * LONG[cid])))
    elif cropped:
        im = im.crop((0, 0, w, int(w * 1.15)))
    im.thumbnail((size, size), Image.LANCZOS)
    if cid in SCENE:  # 場面の絵は札いっぱいに
        im = im.resize((size, size), Image.LANCZOS)
    # 小さい素材は広げる（動画から切ったコマは人物が小さい）
    if (im.width < size * 0.6 and im.height < size * 0.6) or (cid in UPSCALE and max(im.size) < size):
        s = size * 0.9 / max(im.size)
        im = im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    x = (size - im.width) // 2
    y = size - im.height if cropped else (size - im.height) // 2
    canvas.paste(im, (x, y), im)
    if cid in CAST:
        canvas = cast(canvas, CAST[cid], size)
    if cid in EDGE:
        a = canvas.getchannel("A").filter(ImageFilter.MaxFilter(size // 64 * 2 + 1))
        edge = Image.new("RGBA", canvas.size, (235, 225, 255, 0))
        edge.putalpha(a.point(lambda v: v * 0.85))
        edge.alpha_composite(canvas)
        canvas = edge
    return canvas


if __name__ == "__main__":
    for cid, src in ART.items():
        make(cid, src, 256).save(os.path.join(OUT, "card", f"{cid}.webp"), quality=85)
        if cid in LEGEND:
            make(cid, src, 512).save(os.path.join(OUT, "big", f"{cid}.webp"), quality=85)
        print(cid)
