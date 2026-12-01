/** 画面（論理解像度）とマスの大きさ */
export const W = 320;
export const H = 180;
export const T = 16;

/** コピー能力 */
export type Ability =
	| "none"
	| "fire"
	| "cutter"
	| "spark"
	| "ice"
	| "stone"
	| "parasol"
	| "hammer"
	| "sword"
	| "axe"
	| "dragon"
	| "witch"
	| "unicorn";

/** 能力の並び（図鑑・アイコンの一覧など） */
export const ABILITIES: readonly Ability[] = [
	"none",
	"fire",
	"cutter",
	"spark",
	"ice",
	"stone",
	"parasol",
	"hammer",
	"sword",
	"axe",
	"dragon",
	"witch",
	"unicorn",
];

/** 能力の名前（内部用。画面には出さず、アイコンで見せる） */
export const ABILITY_NAME: Record<Ability, string> = {
	none: "ノーマル",
	fire: "ほのお",
	cutter: "ブーメラン",
	spark: "でんき",
	ice: "こおり",
	stone: "いし",
	parasol: "パラソル",
	hammer: "ハンマー",
	sword: "つるぎ",
	axe: "おの",
	dragon: "ドラゴン",
	witch: "まじょ",
	unicorn: "ユニコーン",
};

export const ABILITY_COLOR: Record<Ability, string> = {
	none: "#8ff0cf",
	fire: "#ff7a3d",
	cutter: "#5ab0ff",
	spark: "#ffd84a",
	ice: "#8fe3ff",
	stone: "#c8b48a",
	parasol: "#ff8fc0",
	hammer: "#ffa64d",
	sword: "#c8d8ff",
	axe: "#d8904a",
	dragon: "#7ad85a",
	witch: "#b88aff",
	unicorn: "#ffc8f0",
};

/**
 * 技の早見表（開発用のメモ。画面には出さない）。
 * 共通：地上の↓＋B＝スライディング、↓＋C＝能力を捨てる、C＝なかま、水中のB＝水鉄砲（↑B・↓Bで上下）。
 * 「ため」はBを押し続けて、光ったら離す。
 */
export const ABILITY_HINT: Record<Ability, string> = {
	none: "B＝吸いこみ（押したままでまとめて吸える。2つ以上で大きな星、違う能力2つ以上でルーレット）",
	fire: "B長押し＝火を吹く／ダッシュB＝火の玉タックル／↑B＝炎の柱／空中↓B＝流星落とし（着地で火が走る）",
	cutter:
		"B＝ブーメラン（つたを切る）／↑B＝斜め上へ／投げている間のB＝手刀／ダッシュB＝旋風切り／空中↓B＝回転落とし／ため＝大ブーメラン",
	spark:
		"B長押し＝電気の膜（長くためて離すと大放電）／ダッシュB＝稲妻タックル／↑B＝雷の柱／空中↓B＝急降下して地をはう電気",
	ice: "B長押し＝氷の息（溶岩も固める）／ダッシュB＝スケート（溶岩を固めながら滑る）／↑B＝つらら3本／空中↓B＝霜踏み（下の溶岩を固める）",
	stone:
		"B＝石になる（無敵・風に負けない）／ダッシュB＝転がる岩（ひび割れの壁を壊す）／↑B＝石頭（上のひび割れを壊す）／空中↓B＝隕石（着地で揺れる）",
	parasol:
		"B＝振る（3回で回転）／ダッシュB＝傘の盾（飛び道具をはじく）／↑B＝回って上昇／空中↓B＝傘落とし／空中ではふわりと浮いて風に乗る",
	hammer:
		"B＝たたく（くい・ひび割れ・氷）／ダッシュB＝回転ハンマー／↑B＝かち上げ／空中↓B＝地ならし／ため＝大木づち",
	sword:
		"B3回＝連続切り／ダッシュB＝突き／空中B＝回転切り／↑B＝昇り切り／空中↓B＝下突き（跳ねる）／ため＝剣の波。つたを切れる",
	axe: "B2回＝薪割り→たたきつけ（地をはう波）／↑B＝斧投げ（戻ってくる）／空中B＝空中割り／空中↓B＝大木落とし／ため＝つむじ風。丸太を割れるのは斧だけ",
	dragon:
		"B＝火の玉（長押しで火の息）／↑B＝3方向の火の玉／空中でA＝羽ばたき（ふくらむより速い）／空中↓B＝斜めに急降下（ひび割れを壊す）",
	witch:
		"B＝追いかける星（スイッチにも届く）／ダッシュB＝ほうき突進（すき間を越える）／↑B＝ほうきで上へ／空中↓B＝魔法の足場／ため＝星の花火",
	unicorn:
		"B＝角で突進（無敵。押し続けると長く、トゲの上も走れる）／↑B＝角アッパー／空中B＝空を駆ける／空中↓B＝ひづめ踏み（敵で跳ねる）",
};

// ───────── 動きの数値（1ステップ＝1/60秒、px） ─────────

export const GRAVITY = 0.26;
export const MAX_FALL = 4.5;
export const WALK = 1.5;
/** ダッシュ（←→を素早く2回） */
export const DASH = 2.6;
/** スライディングの出だしの速さ */
export const SLIDE = 3.6;
export const JUMP = 4.8;
/** ふくらんでいるときの羽ばたき */
export const FLAP = 1.9;
export const PUFF_GRAVITY = 0.09;
export const PUFF_FALL = 0.9;
/** 水の中 */
export const SWIM_GRAVITY = 0.06;
export const SWIM_FALL = 1.1;
export const SWIM_V = 1.3;
export const STROKE = 1.9;
/** バネキノコで跳ねる（Aを押しているともっと高く） */
export const BOUNCE = 6.6;
export const BOUNCE_HI = 8.2;
export const MAX_HP = 6;
/** なかま（ヘルパー）の体力 */
export const HELPER_HP = 6;
export const START_LIVES = 3;
