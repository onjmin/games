"""淫夢・クッキー☆のレジェンドレアのテーマ曲を作る。

素材は D:/音MAD素材 の中（パックにあるものはそのまま、YouTube やニコニコ動画から yt-dlp で落としたものは
AI/<淫夢|クッキー☆>/BGM/テーマ/。ファイル名の頭が動画 id）。
指定の秒から切り、長いものは最後をフェードアウトし、音量をそろえて public/hoshifuda/bgm/legend/<名前>.mp3 に書き出す。
どのカードで鳴らすかは src/hoshifuda/music.ts の LEGEND_FILE。

音量はストーリーの曲（scripts/story-bgm.py）と同じ -19 LUFS（ゲームの中で -23 LUFS くらい）。

    python scripts/legend-bgm.py
    python scripts/legend-bgm.py kbtit   # その曲だけ作りなおす
"""

import glob
import os
import subprocess
import sys

ROOT = "D:/音MAD素材"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda", "bgm", "legend")

PACK = "AI/淫夢/パック/【INM】楽曲"
IM = "AI/淫夢/BGM"
CK = "AI/クッキー☆/BGM/テーマ"

# (名前, 素材（ROOT からのパス。* を使ってよい）, 何秒目から, 長さ（秒。0 は最後まで）)
BGM: list[tuple[str, str, float, float]] = [
    # 野獣先輩：YAJU&U（ﾔｼﾞｭｾﾝﾊﾟｲｲｷｽｷﾞﾝｲｸｲｸｱｯｱｯｱｯｱｰﾔﾘﾏｽﾈ。sm43830669。【INM】楽曲.zip から）
    ("yajuu", f"{PACK}/ﾔｼﾞｭ*/*sm43830669*.mp4", 0, 150),
    # KBTIT：危機はそこに（Nash Music Library。【INM】楽曲.zip の「KBTITのテーマ」）
    ("kbtit", f"{PACK}/危機はそこに*.wav", 0, 0),
    # KBTIT（卍解）：恐怖の大王（Nash。KBTIT の出る場面でよく流れる。淫夢でのあだ名はアナル地獄）
    ("kbtit2", f"{PACK}/恐怖の大王*.wav", 0, 150),
    # AKYS：AKIYOSHI（SUPER EUROBEAST。作者が mega で配っている mp3）
    ("akys", f"{IM}/SUPER EUROBEAST/06. AKIYOSHI.mp3", 0, 150),
    # ピンキー：Impact-38（Nash NSF-309-38。「糞と少年」の OP で、頭がデデドン）
    ("pinky", f"{PACK}/NSF-309-38*.wav", 0, 0),
    # GO：GO IS GOD（SUPER EUROBEAST）
    ("go", f"{IM}/SUPER EUROBEAST/03. GO IS GOD.mp3", 0, 150),
    # タナトスひで：Master of Shadow（ペルソナ3。タナトスひでBB sm22909853 の曲。nm5833641）
    ("thanatos", f"{IM}/テーマ/nm5833641 *", 0, 0),
    # ビリー：情熱大陸（葉加瀬太郎。「兄貴の情熱大陸」sm4544516。nm3999458）
    ("billy", f"{IM}/テーマ/nm3999458 *", 0, 150),
    # エア本さん：グルメレース（星のカービィ スーパーデラックス。YouTube 005b-gzDOdM）
    ("eahon", f"{IM}/テーマ/005b-gzDOdM *", 0, 120),
    # 邪剣・夜逝魔衝音：KARATE TRICK（SUPER EUROBEAST。「空手部・性の裏技」が題材）
    ("jaken", f"{IM}/SUPER EUROBEAST/05. KARATE TRICK.mp3", 0, 150),
    # KNN姉貴：escape（白詰草話の OP を KNN 本人が歌ったもの。タグ「KNN姉貴のテーマ」。sm19791094）
    ("knn", f"{CK}/sm19791094 *", 0, 165),
    # 黒KNN：Cannon Ball -Mythos Ver.（ロックマンゼロ3。黒KNN の出た KNN Ball.Ω sm25287606 の戦いの曲。nm11606290）
    ("blackknn", f"{CK}/nm11606290 *", 0, 150),
    # 怒りの日の奏者と化したALC：クレイジーサイコレズ戦神社（ALC 専用のほのぼの神社アレンジ。sm23162519）
    ("alc", f"{CK}/sm23162519 *", 0, 150),
    # ASTK姉貴：磔刑の聖女（Sound Horizon）を ASTK 本人が歌ったもの。「ただのエリーザベト」（6:29）の前から最後まで。sm29736723
    ("astk", f"{CK}/sm29736723 *", 380, 0),
    # SWK様：ネイティブフェイス（東方風神録の諏訪子のテーマ。ネイティブジンジャ.SWK is GOD などで使われる。sm2633060）
    ("swk", f"{CK}/sm2633060 *", 0, 0),
    # 覚醒UDK姉貴：恋色マスタースパーク（UDK の演じる魔理沙のテーマ。札の効果もマスタースパーク☆。sm2847079）
    ("udk", f"{CK}/sm2847079 *", 0, 150),
    # 覚醒SIK：しゅわスパ大作戦☆（SIK の「野獣妹」の元の曲。SIK の中の人やみんが歌ったもの。sm22421661）
    ("sik", f"{CK}/sm22421661 *", 0, 150),
]


def src_of(pat: str) -> str:
    hit = sorted(glob.glob(os.path.join(ROOT, pat)))
    if not hit:
        raise SystemExit(f"素材がない: {pat}")
    return hit[0]


def duration(path: str) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return float(out.strip())


def main() -> None:
    only = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    for name, pat, start, length in BGM:
        if only and name not in only:
            continue
        src = src_of(pat)
        total = duration(src) - start
        n = min(total, length) if length else total
        fade = 3 if length and total > length else 0.5
        af = ",".join(
            [
                "silenceremove=start_periods=1:start_threshold=-50dB",
                f"atrim=0:{n:.2f}",
                "afade=t=in:d=0.2",
                f"afade=t=out:st={max(0, n - fade):.2f}:d={fade}",
                "loudnorm=I=-19:TP=-2:LRA=11",
                "aresample=44100",
            ]
        )
        dst = os.path.join(OUT, name + ".mp3")
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-ss", str(start), "-i", src, "-af", af,
             "-vn", "-ac", "2", "-b:a", "64k", dst],
            check=True,
        )
        print(f"{name}: {n:.0f}s")


if __name__ == "__main__":
    main()
