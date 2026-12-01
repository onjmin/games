import type { GameMeta } from "../shared/gameMeta";
import thumbnail from "./thumb.svg";

const meta: GameMeta = {
	title: "星札デュエル",
	genre: "カードバトル（CPU対戦）",
	description:
		"リーダーを選び、30枚のデッキでCPUと対戦するカードバトル。カードパックでカードを集めてデッキを組み、ランクマッチでレジェンドを目指す。",
	thumbnail,
	color: "#ffd76a",
	order: 2,
	badge: "試作",
	controls: "タップ（クリック）だけで遊べる",
};

export default meta;
