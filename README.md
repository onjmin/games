# games

ブラウザで遊べるゲームのソフト棚「ゲームだな」。トップページでソフトを選んで遊びます。スマホにも対応しています。

公開先：https://onjmin.github.io/games/

## ソフト

- **ふわふわポム**（試作）：吸いこんだ敵の能力をコピーする横スクロールアクション。5つのエリアとボス。
- **星札デュエル**（試作）：CPUと対戦するカードバトル。カードパックでカードを集めてデッキを組み、ランクマッチでレジェンドを目指す。ルールはゲーム内の「図鑑・ルール」で見られる。
- **Maru Tank**（試作）：図形を撃ってレベルを上げ、戦車を進化させてCPUと戦う。FFA・迷路・2チーム・4チームの4モード。画面は英語
- **Areno**（試作）：荒れ地で木と石を集め、道具・たき火・壁を作って夜のグールをしのぐ見下ろしのサバイバル。入口のページに遊び方・スキン・ランキング・クランがある（記録はこの端末だけ）。画面は英語

## 構成

```
src/
  index.html  main.ts  style.css   トップページ（ソフトの一覧）
  shared/                           ソフト間で共有する部品（画面・入力・音・ドット絵など）
  pom/                              ふわふわポム（ステージの設計メモは STAGES.md）
  hoshifuda/                        星札デュエル（元にしたゲームの調査は RESEARCH.md）
  tank/                             Maru Tank（数値と戦車データは原作を再現した diepcustom に合わせている）
  areno/                            Areno（数字は game.ts、遊び方の文は index.html）
public/                             そのまま配信するファイル（画像素材など）
```

Vite のマルチページ構成で、`src/` がルートです。各ソフトの URL は `/<id>/`（例：`/games/pom/`）。

### ソフトの追加

1. `src/<id>/` に `index.html` と `meta.ts` を置く。
2. `meta.ts` で `GameMeta`（`src/shared/gameMeta.ts`）を default export する。

これでビルドとトップページの一覧に自動で入ります。

## 素材の方針

- 絵はコードで描く（`src/shared/pixel.ts`）。効果音はその場で合成し、BGM は手書きの MML を @onjmin/dtm で鳴らす（淫夢・クッキー☆のキャラのボイス（`public/hoshifuda/voice/`）は、「Pandora's Box」「クッキー☆音声スターターパック」「簡易版BB・音声スターターパック」「淫夢アルティメットスターターパック2024ver1.1」の音声を切って音量をそろえたもの（`scripts/expansion-voice.py`）。SWK様の声は、ニコニコ動画の「早苗といっしょにトレーニング【声優さん付き】」（sm13837802）の諏訪子の台詞を、demucs で BGM を外して切ったもの。

特技のカードの絵は、CraftPix.net 2D Game Assets の技のアイコン集（OpenGameArt の [Free RPG Skill Icons for Knight](https://opengameart.org/content/free-rpg-skill-icons-for-knight)・[48 Paladin Skills](https://opengameart.org/content/48-paladin-skills)・[RPG Warlock Skills](https://opengameart.org/content/rpg-warlock-skills)・[RPG Night Elf Skills Icon Pack](https://opengameart.org/content/rpg-night-elf-skills-icon-pack)・[48 Swordsman Skills Icon Pack](https://opengameart.org/content/48-swordsman-skills-icon-pack)、[OGA-BY 3.0](https://opengameart.org/content/oga-by-30-faq)）と、J. W. Bjerk（eleazzaar）さんの [Painterly Spell Icons](https://opengameart.org/content/painterly-spell-icons-part-1)（part 1〜4、[CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/)、[www.jwbjerk.com/art](http://www.jwbjerk.com/art)）を縮小したもの（`scripts/spell-monster-art.py`）。

武器のうち、杖・弓・爪・ナイフ・剣・斧・そろばんの絵は、実物の写真の背景を抜いたもの（`scripts/item-art.py`）。メトロポリタン美術館の [Open Access](https://www.metmuseum.org/about-the-met/policies-and-documents/open-access)（CC0）の Head of a Crozier（464234）・Lismore Crozier（463132）・Crozier Head（464501）・Bow（25830）・Tiger's Claw (Bagh Nakh)（30162）・Dagger（325829）・Sword (Shamshir)（30975）・Sword（23367・27458）・Saber（31200）・Double-bladed Processional Axe（30822）・Knife Handle (Kozuka)（23061）と、Wikimedia Commons の CC0 の写真 [Abacus Kit](https://commons.wikimedia.org/wiki/File:Abacus_Kit.jpg)・["Swiss Army Knife" Abacus](https://commons.wikimedia.org/wiki/File:%22Swiss_Army_Knife%22_Abacus.jpg)・[Abacus at Soda Hall - with flash](https://commons.wikimedia.org/wiki/File:Abacus_at_Soda_Hall_-_with_flash.jpg) から作った。

星札デュエルとふわふわポムの効果音は RPGEN の素材）。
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

`pnpm dev` で開いたときだけ、星札デュエルのホームに「オリカ作成」が出ます。カードをJSONで書いて、デッキ編成やテスト対戦で使えます。書き方は画面の「書き方」タブにあります。公開ページには入りません。

効果音の大きさは `node scripts/se-loudness.mjs <ソフトのid>` で測ってそろえています（素材名は各ソフトの `sound.ts`）。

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
- テンション：1MPでためる。3たまるとテンションスキルが使える
- 場のユニット：タップすると、いまの攻撃・体力や効果が見られる
- オート：対戦中に左上の「オート」をONにすると、自分のターンをおまかせで進める
- デッキ：デッキ画面で組む。「このデッキを使う」にしたデッキで、ランクマッチとフリー対戦を戦う

勝つとゴールドがもらえ、カードパック（1日1回無料）を引けます。記録はブラウザに保存されます。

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

ドローンは、撃っている間はカーソルへ飛び、何もしていないと近くの敵を襲います。

戦車はレベルが上がると進化でき、全部で48種類あります。やられても、だいたい半分のレベルからやり直せます。

タイトルの「Play」の下で、サーバーの人数とCPUの強さを選べます。CPUの中には、手ごわい常連もまじっています。

## 素材提供

星札デュエルのカードとリーダーの絵（`public/hoshifuda/`）は、次の素材を切り抜いて縮小したものです。利用条件は [`public/hoshifuda/MONSTER_MATERIAL_README.txt`](public/hoshifuda/MONSTER_MATERIAL_README.txt)。

モンスター素材：[無料モンスター素材屋 ～商用OKの敵キャラ立ち絵フリー素材～](https://xn--zckm7hwc3bw468bgeql23b.jp)

淫夢拡張パック・クッキー☆拡張パックのカードの絵（`im_*`・`ck_*`・`t_im_*`・`t_ck_*`）は、「淫夢アルティメットスターターパック2024ver1.1」と「正規化済み汎用クッキー☆静画素材パック」の画像を切り抜いて縮小したもの（`scripts/expansion-art.py`）。交通標識（止まれ・車両進入禁止・落石注意）は、ニコニコ静画の[「道路標識☆」（杉苔さん）](https://seiga.nicovideo.jp/seiga/im9957633)から切り抜いたもの。HSI姉貴・MGR姉貴・RMA・メタルHSI・タナトスひで・ESK姉貴・KRKNTN・OSNI姉貴・SNK姉貴・YUH姉貴・ZRKL・超早口おばさん・NDK姉貴・闇堕ちRI姉貴・VVAN姉貴・偽NYN・こどもHSI・ORNHSI・kofji姉貴・YZY姉貴・PSR姉貴・KTK姉貴・TIS姉貴・ビリー・SWK様・釣りキチおばさん・覚醒UDK姉貴・ばけものYUH姉貴・SKRNBU姉貴・JGN・偽物だがいいやつそうなHSIさん・SRMY姉貴・KGライオン・死相姉貴・RK姉貴・MSRMZNM姉貴・AIK姉貴・ATUD・HZN・RU大根・クッキー☆の中盤あたりに出てくるニワトリ・Web姉貴・ANNYI姉貴・maru姉貴・AGCL姉貴・KBTIT（卍解）・サケノミは、ニコニコ動画のBB（sm34730909・sm32447027・sm43978987・sm37395936・sm22909853・sm23080052・sm28381046・sm24099727・sm27039700・sm27950438・sm34366972・sm27477560・sm31733757・sm39418958・sm35353180・sm30759198・sm30511725・sm32706391・sm33866250・sm42233275・sm29030288・sm23196891・sm25027312・sm24936336・sm25612354・sm23149882・sm37549899・sm28284743・sm25595143・sm24665219・sm31182207・sm32492554・sm27338556・sm33049106・sm34674566・sm23745838・sm30987050・sm26943146・sm22809956・sm30531820・sm23328506・sm34544151・sm40475079・sm33130153・sm38950526・sm36206580・sm9720246）から切り出したコマ。一転攻勢は、淫夢アルティメットスターターパックの「銃を構えるTDNBB」から切り出したコマ。淫夢拡張パックのほかのキャラの多くも、淫夢アルティメットスターターパックのBB動画から切り出したコマ。シンメトリーDBは、DBの顔の半分を左右に写したもの。でりさくら・鼻セレブ姉妹・ミラミカルリラン・ASTK姉貴は、ニコニコ静画（im5475154・im10859843・im11292116・im4584382）のサムネイルから切り抜いたもの。ほのぼの神社・新宿調教センターは、ニコニコ静画の「今日もいい天気」（im10744921）・「新宿調教センター」（im11591741）、立教大学は「神社開戦の日」（im10746165）、SZ姉貴のチェーンソーは「SZ姉貴」（im11462027）、石☆は「石(クッキー☆)」（im11581663）、お菓子作りの材料屋さんと板チョコは「お菓子作りの材料屋さんＨＤリマスター」（im10398226）・「NYN姉貴の菓子工房.gba」（im6029882）のサムネイル。ニコニコ本社とKIRINくんは、淫夢アルティメットスターターパックの「ニコニコ本社(爆発物)」の本社の画像と「自ら逃げることを覚えたKIRINくんBB」から切り出したコマ。淫夢之一太刀・邪剣「夜」・聖剣「月」は、ニコニコ静画の「淫夢ノ一太刀」（im6846630）・「★邪剣『夜』」（im4547433）・「聖剣≪月≫を手に入れたYMN姉貴」（im5417664）のサムネイルから切り抜いたもの。夜雨『血繰』と双打『陽』は、淫夢アルティメットスターターパックの「刀おじさん」の刀、本刀『日本刀』と RRM姉貴（お覚悟を。）は「歩くRRM姉貴GB+α」（sm30949580）のコマ、炎刃『漸灰』は「淫夢之一太刀大百科 炎刃漸灰」（sm32954992）のコマの刀を切り抜き、Painterly Spell Icons の絵に重ねたもの。木刀「秀」は、Wikimedia Commons の[「Ironwood bokken」](https://commons.wikimedia.org/wiki/File:Ironwood_bokken.png)（JackPotte さん・CC BY-SA 3.0）を切り抜いて色を変え、同じく重ねたもの（この絵も CC BY-SA 3.0）。観葉植物くんは、Forest & Kim Starr の写真[「Starr 070727-7723 Rhapis excelsa」](https://commons.wikimedia.org/wiki/File:Starr_070727-7723_Rhapis_excelsa.jpg)（[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）を縮小したもの。ASTK姉貴の石像は、Omicroñ'R さんの[「Statue-Augustus transparent background」](https://commons.wikimedia.org/wiki/File:Statue-Augustus_transparent_background.png)（[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)）を縮小したもの。エア本さんは、ニコニコ大百科「エア本さん」のお絵カキコ（oekaki/7054）を縮小したもの。黒KNNは色を変えている。

星札デュエルのアイコン（盤面のキーワード・効果の種類・状態、画面のボタン、演出の粒。`src/hoshifuda/icons.ts`）は [game-icons.net](https://game-icons.net/) の Lorc・Delapouite・Sbed・Skoll・Carl Olsen・Faithtoken・Various artists さんの SVG（[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）。

星札デュエルとふわふわポムの効果音（`public/hoshifuda/se/`・`public/pom/se/`）は [RPGEN](https://rpgen.org/) の素材です。

星札デュエルのストーリーモードの曲（`public/hoshifuda/bgm/`）は、クッキー☆でおなじみの「ほのぼの神社」（ISAo.さん）とそのアレンジです（`scripts/story-bgm.py`）。アレンジは YouTube の動画から音を取りだしたもの：昼下がりのほのぼの神社（4jEhGQlFDsY）・ほのぼの神社/再調整の人【オルゴール】（ybUTvr6JX7Q）・【ほのぼの神社】和風アレンジ（rh5cTBXpEoY）・クリスマス神社（0ADxvuOTi34）・ひぐらし神社（Nmt6lkIcqgY）・短調神社（FoMkpJePEAY）・世界の終焉を謳うほのぼの神社（LT36QauopzQ）・オーケストラ神社（mQCjypS_xWI）・攻撃戦だ神社（GRrzNddDUlw）・高速戦闘神社（ghr6LNH9tEw）・ラスボス神社（kTkktDhe1Ew）。原曲は【作業用】ほのぼの神社（x2COXt---bw）から。

淫夢・クッキー☆のレジェンドレアを出したときの曲（`public/hoshifuda/bgm/legend/`）は、そのキャラでおなじみの曲を切ったものです（`scripts/legend-bgm.py`）。野獣先輩は「ﾔｼﾞｭｾﾝﾊﾟｲｲｷｽｷﾞﾝｲｸｲｸｱｯｱｯｱｯｱｰﾔﾘﾏｽﾈ」（YAJU&U、モチモチさん、sm43830669）、KBTIT は Nash Music Library の「危機はそこに」、KBTIT（卍解）は同じく「恐怖の大王」、ピンキーは同じく「Impact-38」（デデドン）で、どれも淫夢アルティメットスターターパックの【INM】楽曲から。GO・AKYS・邪剣・夜逝魔衝音は SUPER EUROBEAST（sm44474095 で配られている mp3）の「GO IS GOD」「AKIYOSHI」「KARATE TRICK」。タナトスひでは『ペルソナ3』の「Master of Shadow」（nm5833641）、ビリーは葉加瀬太郎「情熱大陸」（nm3999458）、エア本さんは『星のカービィ スーパーデラックス』の「グルメレース」（YouTube 005b-gzDOdM）。KNN姉貴は KNN 本人が歌った「escape」（sm19791094）、黒KNNは『ロックマンゼロ3』の「Cannon Ball -Mythos Ver.-」（nm11606290）、怒りの日の奏者と化したALCは「クレイジーサイコレズ戦神社」（sm23162519）、ASTK姉貴は ASTK 本人が歌った「磔刑の聖女」（sm29736723）、SWK様は『東方風神録』の「ネイティブフェイス」（sm2633060）、覚醒UDK姉貴は『東方永夜抄』の「恋色マスタースパーク」（sm2847079）、覚醒SIK はやみんさんが歌った「しゅわスパ大作戦☆」（sm22421661）。

ほかの絵・曲・効果音はこのリポジトリのオリジナルです。

## ライセンス

AGPL-3.0（`LICENSE`）
