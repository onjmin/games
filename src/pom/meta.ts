import type { GameMeta } from "../shared/gameMeta";
import thumbnail from "./thumb.svg";

const meta: GameMeta = {
	title: "ふわふわポム",
	genre: "横スクロールアクション",
	description:
		"敵を吸いこんで能力をコピーする横スクロールアクション。草原・岬・雪山・火山・遺跡の5つのエリアを進み、ボスを倒す。",
	thumbnail,
	color: "#8ff0cf",
	order: 1,
	badge: "試作",
	controls:
		"←→移動（2回でダッシュ）／Zジャンプ（空中でふくらむ）／X吸いこむ／↓＋Zスライディング／Cなかま。スマホは画面のボタンで操作",
};

export default meta;
