# games

ブラウザで 遊べる ゲームの ソフト棚「ゲームだな」。エントリページで ソフトを えらんで 遊びます。スマホでも 遊べます。

- 公開先：https://onjmin.github.io/games/
- いま 入っている ソフト
  - **ふわふわポム**（試作）… すいこんで・はきだして・のみこんで コピーする よこスクロールアクション（`src/pom/`）。
    5つの エリア（ステージ 3つ＋おまけ＋ミニゲーム＋ボス）に それぞれ 主役の しかけ（バネキノコ・満ち引き・強風・溶岩・古い しかけ）。設計の メモは [`src/pom/STAGES.md`](src/pom/STAGES.md)

## 構成

```
src/
  index.html  main.ts  style.css   エントリページ（ソフトの 一覧）
  shared/                           ソフトどうしで 使いまわす 部品
    screen.ts   ドット絵の 画面（低解像度に 描いて 整数倍で 拡大・文字は 高解像度）
    input.ts    キーボード・ゲームパッド・タッチ（画面の ボタン）を 8つの ボタンに まとめる
    audio.ts    効果音の 合成・BGM（MML を @onjmin/dtm で 鳴らす）・ミュート
    pixel.ts    ドット絵を コードで 描く 道具（円・多角形・下絵の 文字列・ふちどり）
    loop.ts     1秒 60回の 固定ステップ
    base.css    ソフトの ページの 共通の 見た目（舞台と タッチの ボタン）
    gameMeta.ts ソフトの 名札の 型
  pom/                              ソフト 1本（ふわふわポム）
    index.html  meta.ts  thumb.svg  main.ts …
public/                             そのまま 出す ファイル（favicon など）
```

Vite の 複数ページ（MPA）で、`src/` を ルートに して います。URL は `/<ソフトの id>/`（例：`/games/pom/`）。

### ソフトの 足しかた

1. `src/<id>/` を 作り、`index.html`（`<script type="module" src="./main.ts">`）と `meta.ts` を 置く。
2. `meta.ts` は `GameMeta`（`src/shared/gameMeta.ts`）を default export する（名前・ジャンル・説明・サムネイル・色・並び順）。
3. それだけで ビルドに 入り（`vite.config.ts` が `index.html` の ある フォルダを 拾う）、エントリページにも 並ぶ（`src/main.ts` が `meta.ts` を 集める）。

共通の 部品は `src/shared/` から import する。ゲームの 中から ソフト棚へ もどるときは `import.meta.env.BASE_URL` へ。

## 素材（絵・効果音・BGM）の 方針

| 種類 | どうするか | わけ |
|---|---|---|
| 絵 | **コードで 描く ドット絵**（`src/shared/pixel.ts` の 道具で、各ソフトの `art.ts` に 描く） | 画像ファイルも ダウンロードも 要らない。色の 表を かえれば 塗りかえられる。キャラは オリジナルに できる |
| 効果音 | **その場で 合成**（`src/shared/audio.ts` の `tone` / `noise` / `jingle`） | ファイルなし。出どころを 確かめる 手間が ない（unj-reze も rpgen の mp3 直リンクから 合成音に 切りかえた） |
| BGM | **手書きの MML を @onjmin/dtm で 鳴らす**（各ソフトの `music.ts`） | roguelike・unj-reze と 同じ しくみ。既存の 曲の 旋律は 借りない。dtm は 最初の BGM まで 動的 import で 遅らせる |
| 文字 | Google Fonts の DotGothic16（CDN） | roguelike と 同じ |

検討した ほかの 手：

- **ネットから ダウンロードして 置く**（CC0 の 素材集・RPGEN など）… 使っても よいが、`public/<id>/` に 置き、出どころと ライセンスを この README の「素材提供」に 書く こと。主人公の 動き（すいこみ・ふくらみ など）に 合う 絵は 既製品に ないので、試作では 使っていない。
- **CDN で 直接 参照する**（jsDelivr の GitHub 直リンクなど）… リンク切れ・中身の 入れかわり・オフラインで 動かない、が あるので ゲームの 素材には 使わない（ライブラリは npm で 入れて バンドルする）。

## 開発

```sh
pnpm install
pnpm dev        # http://localhost:5173/ （ソフトは /pom/ など）
pnpm build      # 型チェック → build/ へ
pnpm lint       # Biome
pnpm format     # Biome（直す）
```

`NO_HMR=1 pnpm dev` で 自動リロードを 止められる（テストプレイ中に 編集で ページが 読み直されないように）。

## 公開（GitHub Pages）

`main` に push すると `.github/workflows/gh-pages.yml` が `GITHUB_PAGES=true pnpm build` して `build/` を 公開する（base は `/games/`）。
リポジトリの Settings → Pages → Source を **GitHub Actions** に しておく。

## ふわふわポムの あそびかた

| ボタン | キーボード | うごき |
|---|---|---|
| ←→ | ←→ / A D | いどう。同じ 向きを すばやく 2回 おすと ダッシュ |
| A | Z / Space | ジャンプ。空中で もう一度 おすと ふくらんで、連打で 飛びつづける（着地の 直前に おすと ジャンプに なる） |
| B | X | すいこむ。口に 入れたら B で 星を はく・↓ で のみこむ（能力の ある 敵なら コピー） |
| ↓ | ↓ / S | しゃがむ・のみこむ。しゃがんで A か B で スライディング（敵を たおせる）。雲の 上では ↓ ＋ A で 下りる |
| ↑ | ↑ / W | 扉に はいる |
| なかま | C / Shift | 能力を なかま（ヘルパー）に して よびだす。能力なしで おすと もどして 能力を もらう。↓ ＋ C（なかまが いるときは C だけ）で 能力を 星に して すてる |
| ≡ | Esc / Enter | ポーズ |

コピー能力：ほのお（ヒノコ）・ブーメラン（キリハ）・でんき（ピリリ）。ダメージを 受けると 能力は 星に なって 飛び出す（口に 入れた ものは そのまま）。

なかま（ヘルパー）は その 能力の 敵の すがたで 出てきて、ついて歩き、近くの 敵を 能力で こうげきする。体力が あり、なくなると 能力の 星を 落として 消える。はなれすぎると ポムの そばへ ワープし、扉も いっしょに くぐる。リンゴは 近くの なかまにも おすそわけ される。
ステージは「そよかぜ そうげん」1つと ボス「ゴロンガ」。主人公・敵・ボス・曲は ぜんぶ この リポジトリの オリジナル。

## ライセンス

AGPL-3.0（`LICENSE`）。
