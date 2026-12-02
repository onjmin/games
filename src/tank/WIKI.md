# 原作wikiとの差

diep.io の fandom wiki に書いてあって、まだ入っていない・ちがっているもの。入れたら [x] にする。

名前や絵は原作をまねない（戦車の名前はこのゲームのもの）。数字は wiki を正とする。

## 仕組み

- [x] レベルに要るスコアを wiki の表にする
- [x] やられたあとのレベルを wiki の表にする
- [x] 進化の道（Twin→Quad、Gunner→Streamliner、Twin Flank→Octo を外す）
- [x] 自動回転は1秒1ラジアンで、撃たない
- [x] 出たばかりの無敵でも体当たりのダメージは与える
- [x] Stalker・Manager の消える速さ
- [x] M だけ押しても自動強化を消さない
- [x] 20レベル以上下を倒しても知らせない（FFA・迷路）
- [x] 装填を整数のティックに切り上げる
- [x] 1位の方向を指す矢印（1位本人とチーム戦には出ない）
- [x] やられたら、倒した相手を映す
- [x] 実績（53個。条件は原作と同じで、名前はこのゲームのもの。通信の遅れのかわりにこま数）
- [x] 順位表に戦車の種類のアイコン

## 図形

- [x] 30秒当たらないと体力が戻る
- [x] 突撃三角は一度狙ったら追い続け、巣の外へも出る。迷路の壁を通りぬける
- [x] 六角形（体力1500、経験値1500。五角形50個に1つ）
- [x] 緑の図形（100万分の1。体力10倍、経験値は表のとおり）
- [x] 大きい五角形は巣に1〜6個
- [x] 図形は円や楕円を描いて動く

## 武器と弾

- [x] 自動砲台は戦車を優先し、持ち主を撃った相手を狙う
- [x] Overtrapper のドローンを4体（操れる2体と自分で動く2体）
- [x] Landmine・Spike・Auto Smasher は移動1.1倍
- [x] 持ち主がやられた弾・罠はだれの味方でもなくなる
- [x] Hybrid のドローン、Auto Smasher・Auto 3 の砲台、群れのドローン、屍術車、Skimmer、Rocketeer、罠の数字
- [x] 細かい数字のずれ（Sniper、Twin Flank、Penta、Streamliner、Gunner、Booster、Fighter、Annihilator など）
- [x] 新しい戦車：Auto Tank、Shotgun、Pellet Shot、Dual-Barrel、Glider、Firework（名前はこのゲームのものにする）

## ボス

- [x] 5種（三角・四角・罠・速い・ドローン）。45分後から1体ずつ。迷路には出ない

## モード

- [x] 2 Teams Maze・4 Teams Maze
- [x] 終わり（閉じる人が出てきて全員を倒す。FFA の合計スコアの基準は wiki にないので75万にした）
- [x] Domination、Tag、Mothership、Breakout、Capture the Flag、Battle Royale、Sandbox（きまりは modes.ts）
- [x] モードごとの経験値の倍率（Domination 2倍、Tag・Mothership・Battle Royale 3倍。Battle Royale・Breakout は何もしなくても入る）

原作とちがうところ：母艦は人が交代で操るのでなくCPUが動かす。Battle Royale は人がそろうまで待たずにすぐ始まる。Domination にも順位表を出している。

## 入れないもの

- 陣地が敵の戦車をはじく・削る：ユーザーの判断で、陣地は入れて陣地のドローンが追い払う形にしている
- イベント限定のもの（誕生日の図形、ハロウィンのまね図形、Tier 5 など）、スマホ版だけのUI
