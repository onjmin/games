import type { GameMeta } from "../shared/gameMeta";
import thumbnail from "./thumb.svg";

const meta: GameMeta = {
	title: "Maru Tank",
	genre: "戦車バトル（CPU対戦）",
	description:
		"図形を撃ってレベルを上げ、戦車を進化させる。FFA・迷路・チーム戦で、ほかの戦車を倒しながら1位を目指す。画面は英語。",
	thumbnail,
	color: "#4fd8b8",
	order: 3,
	badge: "試作",
	controls: "WASDで移動、マウスで狙って撃つ。スマホは左右の指で操作",
};

export default meta;
