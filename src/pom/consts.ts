/** 画面（論理解像度）と マスの 大きさ */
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
	| "hammer";

export const ABILITY_NAME: Record<Ability, string> = {
	none: "ノーマル",
	fire: "ほのお",
	cutter: "ブーメラン",
	spark: "でんき",
	ice: "こおり",
	stone: "いし",
	parasol: "パラソル",
	hammer: "ハンマー",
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
};

/** 能力の ひとこと説明（コピーしたときに 出す） */
export const ABILITY_HINT: Record<Ability, string> = {
	none: "",
	fire: "B を おしっぱなしで ひを ふく。こおりの ブロックを とかす",
	cutter: "B で なげると もどってくる",
	spark: "B を おしっぱなしで まわりに でんき",
	ice: "B を おしっぱなしで こおらせる。こおった 敵は けとばせる・溶岩も かたまる",
	stone:
		"B で いしに なる（むてき・風にも まけない）。空中なら ずしんと おちる",
	parasol:
		"空中では ふわり（↓ で はやく おりる）。B で ふりまわす。上からの ものを ふせぎ、風にも のれる",
	hammer: "B で たたく。くいを うちこみ、ひびわれ ブロックも こわす",
};

// ───────── 動きの 数値（1ステップ＝1/60秒、px） ─────────

export const GRAVITY = 0.26;
export const MAX_FALL = 4.5;
export const WALK = 1.5;
/** ダッシュ（←→を すばやく 2回） */
export const DASH = 2.6;
/** スライディングの 出だしの はやさ */
export const SLIDE = 3.6;
export const JUMP = 4.8;
/** ふくらんで いるときの はばたき */
export const FLAP = 1.9;
export const PUFF_GRAVITY = 0.09;
export const PUFF_FALL = 0.9;
/** 水の 中 */
export const SWIM_GRAVITY = 0.06;
export const SWIM_FALL = 1.1;
export const SWIM_V = 1.3;
export const STROKE = 1.9;
/** バネキノコで はねる（A を おしていると もっと 高く） */
export const BOUNCE = 6.6;
export const BOUNCE_HI = 8.2;
export const MAX_HP = 6;
/** なかま（ヘルパー）の 体力 */
export const HELPER_HP = 6;
export const START_LIVES = 3;
