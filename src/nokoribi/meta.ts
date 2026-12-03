import type { GameMeta } from "../shared/gameMeta";
import thumbnail from "./thumb.svg";

const meta: GameMeta = {
	title: "Nokoribi",
	genre: "サバイバル（CPUと同じ世界）",
	description:
		"荒廃した世界で廃墟の箱をあさり、道具と銃と拠点を作って生きのびる。夜の寒さ、汚染地帯の放射線、野犬、ほかの生存者に気をつけながらスコアを伸ばす。画面は英語。",
	thumbnail,
	color: "#ffb04a",
	order: 4,
	badge: "試作",
	controls:
		"WASDで移動、Shiftで走る、マウスで向きを決めてクリックで使う。スマホは左右の指で操作",
};

export default meta;
