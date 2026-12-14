"""ストーリーモードの BGM（ほのぼの神社とそのアレンジ）を作る。

素材は D:/音MAD素材/AI/クッキー☆/BGM/ほのぼの神社/（YouTube から yt-dlp で落としたもの。ファイル名の頭が動画 id）。
頭の無音を切り、長いものは LEN 秒で切って最後をフェードアウトし、音量をそろえて
public/hoshifuda/bgm/<名前>.mp3 に書き出す。どの場面で鳴らすかは src/hoshifuda/music.ts の STORY_BGM。

音量はゲームの中（bgmBus 0.6 倍）で対戦の BGM と同じ -23 LUFS くらいになるように -19 LUFS にする。

    python scripts/story-bgm.py
"""

import glob
import os
import subprocess

SRC = "D:/音MAD素材/AI/クッキー☆/BGM/ほのぼの神社"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "hoshifuda", "bgm")

# (名前, 動画 id, 何秒目から, 長さ（秒）)
BGM = [
    ("honobono", "x2COXt---bw", 0, 150),  # 原曲（作業用の長いループの頭）
    ("hirusagari", "4jEhGQlFDsY", 0, 0),  # 昼下がりのほのぼの神社
    ("orgel", "ybUTvr6JX7Q", 0, 0),  # オルゴール
    ("wafu", "rh5cTBXpEoY", 0, 0),  # 和風アレンジ
    ("xmas", "0ADxvuOTi34", 0, 150),  # クリスマス神社
    ("higurashi", "Nmt6lkIcqgY", 0, 0),  # ひぐらし神社
    ("tancho", "FoMkpJePEAY", 0, 0),  # 短調神社
    ("shuen", "LT36QauopzQ", 0, 0),  # 世界の終焉を謳うほのぼの神社
    ("orchestra", "mQCjypS_xWI", 0, 0),  # オーケストラ神社
    ("kogeki", "GRrzNddDUlw", 0, 0),  # 攻撃戦だ神社
    ("kosoku", "ghr6LNH9tEw", 0, 0),  # 高速戦闘神社
    ("lastboss", "kTkktDhe1Ew", 0, 180),  # ラスボス神社
]


def src_of(vid: str) -> str:
    hit = glob.glob(os.path.join(SRC, glob.escape(vid) + " *"))
    if not hit:
        raise SystemExit(f"素材がない: {vid}")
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
    os.makedirs(OUT, exist_ok=True)
    for name, vid, start, length in BGM:
        src = src_of(vid)
        total = duration(src) - start
        n = min(total, length) if length else total
        fade = 3 if length and total > length else 0.5
        af = ",".join(
            [
                "silenceremove=start_periods=1:start_threshold=-50dB",
                f"atrim=0:{n:.2f}",
                "afade=t=in:d=0.3",
                f"afade=t=out:st={max(0, n - fade):.2f}:d={fade}",
                "loudnorm=I=-19:TP=-2:LRA=11",
                "aresample=44100",
            ]
        )
        dst = os.path.join(OUT, name + ".mp3")
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-ss", str(start), "-i", src, "-af", af,
             "-ac", "2", "-b:a", "96k", dst],
            check=True,
        )
        print(f"{name}: {n:.0f}s")


if __name__ == "__main__":
    main()
