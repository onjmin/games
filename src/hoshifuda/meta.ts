import type { GameMeta } from "../shared/gameMeta";
import thumbnail from "./thumb.svg";

const meta: GameMeta = {
	title: "星札デュエル",
	genre: "カードバトル（CPU 対戦）",
	description:
		"5人の リーダーから 1人を えらび、30枚の デッキで CPU と たたかう。前列・後列の 盤面で ブロックと ウォールを 組み、1MP ずつ ためる テンションで 必殺の スキルを はなて。勝って ゴールドを ため、カードパックで レジェンドレアを ねらえ。ランクマッチで ブロンズから レジェンドへ。",
	thumbnail,
	color: "#ffd76a",
	order: 2,
	badge: "試作",
	controls:
		"タップ（クリック）だけ：手札 → マス／相手、ユニット → 攻撃する 相手",
};

export default meta;
