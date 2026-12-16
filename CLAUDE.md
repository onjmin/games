# 星札デュエル（src/hoshifuda）

## カードを足す・数字を変えるとき

1. `src/hoshifuda/RESEARCH.md` の「職業ごとの得意なこととマナレシオ」を読み、その職業の得意な効果と数字にあわせて作る。
2. 見た目の似たモンスターがいれば（`node scripts/check-cards.ts --kin` で系統ごとに見られる）、同じ系統（`kin`）に入れ、その効果と数字を参考に系譜としてつながるデザインにする。いなければ `kin: "none"`。新しい系統を作るときは `cards.ts` の `KIN` と `scripts/check-cards.ts` の `KIN_TEST` に足す。
3. `pnpm check` を通す（`scripts/check-cards.ts` がマナレシオ・職業の数字の傾向・系統の特徴を調べる。`pnpm build` でも走る）。
4. はずれたら数字や効果を直す。わざと基準を外すときだけ、カードに `ratioOk` で理由を書く。
5. 効果の強さは機械では測れないので、効果つきのカードは同じコスト帯の似たカードと、ライバルズで似た効果をもつカード（[全カード一覧](https://gameconductor.com/dqrivals/card/)）のコスト・数字・条件とも見くらべる。いちばんうまくいったとき何ターン目に何が出るか、相手に止めるすきがあるかも見る。
6. 数字を変えたら `pnpm hoshifuda-sim` で職業ごとの勝率・相性・先攻の勝率を見る（職業の勝率は45〜55%くらいが目安）。拡張パックのカードは用意したデッキに入っていないので、`pnpm hoshifuda-power 150 カードid,...` でカード1枚ずつの勝率の上がり方を見る（±5 をこえたら直す）。観点は `src/hoshifuda/RESEARCH.md` の「カードの強さを見るときの観点」。
7. 新しいキーワードや効果の種類を足したら、盤面のアイコン（`engine.ts` の `KW_ICON`・`view.ts` の `EFFECT_MARKS`）も足す。絵文字ではなく game-icons.net の SVG を `icons.ts` に写して `gi("名前")` でつかう（ほかの意味でつかっている絵とかぶらないものを選ぶ）。
