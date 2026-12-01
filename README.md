# games

ブラウザで遊べるゲームのソフト棚「ゲームだな」。トップページでソフトを選んで遊びます。スマホにも対応しています。

公開先：https://onjmin.github.io/games/

## ソフト

- **ふわふわポム**（試作）：吸いこんだ敵の能力をコピーする横スクロールアクション。5つのエリアとボス。設計メモは [`src/pom/STAGES.md`](src/pom/STAGES.md)
- **星札デュエル**（試作）：CPUと対戦するカードバトル。カードパックでカードを集めてデッキを組み、ランクマッチでレジェンドを目指す。ルールはゲーム内の「図鑑・ルール」、元にしたゲームの調査は [`src/hoshifuda/RESEARCH.md`](src/hoshifuda/RESEARCH.md)
- **Maru Tank**（試作）：図形を撃ってレベルを上げ、戦車を進化させてCPUと戦う。FFA・迷路・2チーム・4チームの4モード。画面は英語

## 構成

```
src/
  index.html  main.ts  style.css   トップページ（ソフトの一覧）
  shared/                           ソフト間で共有する部品（画面・入力・音・ドット絵など）
  pom/                              ふわふわポム
  hoshifuda/                        星札デュエル
  tank/                             Maru Tank
public/                             そのまま配信するファイル（画像素材など）
```

Vite のマルチページ構成で、`src/` がルートです。各ソフトの URL は `/<id>/`（例：`/games/pom/`）。

### ソフトの追加

1. `src/<id>/` に `index.html` と `meta.ts` を置く。
2. `meta.ts` で `GameMeta`（`src/shared/gameMeta.ts`）を default export する。

これでビルドとトップページの一覧に自動で入ります。

## 素材の方針

- 絵はコードで描く（`src/shared/pixel.ts`）。効果音はその場で合成し、BGM は手書きの MML を @onjmin/dtm で鳴らす（星札デュエルの効果音は RPGEN の素材）。
- ダウンロードした素材を使うときは `public/<id>/` に置き、下の「素材提供」に出どころとライセンスを書く。
- CDN の直リンクは使わない。

## 開発

```sh
pnpm install
pnpm dev        # http://localhost:5173/
pnpm build      # 型チェックして build/ へ
pnpm lint       # Biome
pnpm format     # Biome で整形
```

`NO_HMR=1 pnpm dev` で自動リロードを止められます。

## 公開

`main` に push すると GitHub Actions（`.github/workflows/gh-pages.yml`）がビルドして GitHub Pages に公開します。

## ふわふわポムの操作

| ボタン | キーボード | 動き |
|---|---|---|
| ←→ | ←→ / A D | 移動。すばやく2回押すとダッシュ |
| A | Z / Space | ジャンプ。空中でもう一度押すとふくらんで飛ぶ |
| B | X | 吸いこむ。口に入れたら B ではき出し、↓ で飲みこむ（能力のある敵ならコピー） |
| ↓ | ↓ / S | しゃがむ。しゃがんで A か B でスライディング |
| ↑ | ↑ / W | 扉に入る |
| なかま | C / Shift | 能力をなかまにして呼び出す。↓ + C で能力を捨てる |
| ≡ | Esc / Enter | ポーズ |

## 星札デュエルの遊び方

タップ（クリック）だけで遊べます。

- カードを出す：手札をタップして、光ったマスか相手をタップ
- 攻撃：光っている自分のユニットをタップして、攻撃する相手をタップ
- テンション：1ターンに1回、1MPで1ためる。3たまるとスキルが使える（1ターンに1回。ためたターンにそのまま使える）

勝つとゴールドがもらえ、カードパック（1日1回無料）を引けます。記録はブラウザに保存されます。

`pnpm dev` で開いたときだけ、ホームに「オリカ作成」が出ます。カードをJSONで書いて、デッキ編成やテスト対戦で使えます。絵と音声は外部URL・PCのファイルのパス（`C:/Users/me/a.png` など）・data: URI で指定します。書き方は画面の「書き方」タブにあります。公開ページのビルドには入りません。

## Maru Tank の遊び方

| 操作 | パソコン | スマホ |
|---|---|---|
| 移動 | WASD / 矢印 | 左の指 |
| 狙って撃つ | マウスとクリック（Space） | 右の指 |
| 自動射撃・自動回転 | E・C | 「自動射撃」 |
| 強化 | 1〜8 | 「強化」 |
| 強化の予約 | M＋数字（上限まで自動）・U＋数字（1回ぶん）。M・Uだけで取り消し | |
| 進化の道・情報 | Yを押している間・Lを押している間 | |
| ドローンを離す・遠くを見る（Raptor） | 右クリック / Shift | 「離す」 |

ドローンは、撃っている間はカーソルへ飛び、何もしていないと戦車のまわりで近くの敵を襲います。

戦車は原作と同じ進化の道で48種類（Lv15・Lv30・Lv45）。罠・自動砲台・透明・群れのドローン・子分・回転弾・ロケットもあります。移動の慣性、弾が撃った直後は速くだんだん遅くなること、当たったときの押しあい（弾がはね返る）、砲ごとの威力・耐久・反動・ばらつき、レベルで大きくなる車体と広がる視野（画面の倍率）は、原作を再現した [diepcustom](https://github.com/ABCxFF/diepcustom) の式と戦車データに合わせています（`src/tank/stats.ts`・`tanks.ts`・`world.ts`・`main.ts`）。やられると、だいたい半分のレベルからやり直せます。

タイトルの「Play」の下の小さな欄で、サーバー（人数：6・12・24人）とCPUの強さ（Casual・Skilled・Expert）を選べます。CPUは人が操作しているように、反応に間があり、狙いがぶれ、キーボードの8方向で動きます。名前なしのCPUや、よくいそうな名前のCPUが入ってきて、一部の常連の名前は頭一つ抜けて強いです。

## 素材提供

星札デュエルのカードとリーダーの絵（`public/hoshifuda/`）は、次の素材を切り抜いて縮小したものです。利用条件は [`public/hoshifuda/MONSTER_MATERIAL_README.txt`](public/hoshifuda/MONSTER_MATERIAL_README.txt)。

モンスター素材：[無料モンスター素材屋 ～商用OKの敵キャラ立ち絵フリー素材～](https://xn--zckm7hwc3bw468bgeql23b.jp)

星札デュエルの効果音（`public/hoshifuda/se/`）は [RPGEN](https://rpgen.org/) の素材です（rpgen-search で探したもの。素材名は `src/hoshifuda/sound.ts`）。大きさは `node scripts/hoshifuda-loudness.mjs` で測ってそろえています。

ほかの絵・曲・効果音はこのリポジトリのオリジナルです。

## ライセンス

AGPL-3.0（`LICENSE`）
