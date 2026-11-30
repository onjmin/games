import type { GameMeta } from "../shared/gameMeta";
import thumbnail from "./thumb.svg";

const meta: GameMeta = {
	title: "ふわふわポム",
	genre: "よこスクロール アクション",
	description:
		"すいこんで、はきだして、のみこんで コピー。まんまるの ポムが そよかぜ そうげんを すすむ。",
	thumbnail,
	color: "#8ff0cf",
	order: 1,
	badge: "試作",
	controls:
		"←→ いどう（2回で ダッシュ）／Z ジャンプ（空中で ふくらむ）／X すいこむ／↓＋Z スライディング／C なかま。スマホは 画面の ボタン",
};

export default meta;
