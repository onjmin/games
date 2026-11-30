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
	| "hammer"
	| "sword"
	| "axe"
	| "dragon"
	| "witch"
	| "unicorn";

/** 能力の ならび（図鑑・アイコンの 一覧など） */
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

/** 能力の 名前（中で 使うだけ。画面には 出さない＝アイコンで 見せる） */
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
 * 技の 早見表（中で 使う メモ。画面には 出さない）。
 * 共通：↓＋B（地面）＝スライディング・↓＋C＝能力を すてる・C＝なかま・水の 中の B＝水てっぽう（↑＋B で 上・↓＋B で 下）。
 * 「ため」＝B を おしつづけて 光ったら はなす。
 */
export const ABILITY_HINT: Record<Ability, string> = {
	none: "B すいこみ（おしたまま なら まとめて。2つ 以上で 大きな 星・ちがう 能力 2つ 以上で ルーレット）",
	fire: "B おしっぱなし＝火を ふく／ダッシュ中 B＝火の玉タックル／↑B＝ほのおの はしら／空中 ↓B＝流星おとし（着地で 火が 走る）",
	cutter:
		"B＝ブーメラン（つたを 切る）／↑B＝ななめ上へ／とんでいる あいだの B＝てがたな／ダッシュ中 B＝せんぷう切り／空中 ↓B＝回転おとし／ため＝大ブーメラン",
	spark:
		"B おしっぱなし＝でんきの まく（ながく ためて はなすと 大ほうでん）／ダッシュ中 B＝いなずまタックル／↑B＝かみなりの はしら／空中 ↓B＝ずどんと おりて 地を はう でんき",
	ice: "B おしっぱなし＝こおりの いき（溶岩も かためる）／ダッシュ中 B＝スケート（溶岩の 上も かためて すべる）／↑B＝つらら三本／空中 ↓B＝しもふみ（下の 溶岩を かためる）",
	stone:
		"B＝いしに なる（むてき・風に まけない）／ダッシュ中 B＝ごろごろ岩（ひびわれ かべを こわす）／↑B＝いしあたま（上の ひびわれを こわす）／空中 ↓B＝いんせき（着地で ゆれる）",
	parasol:
		"B＝ふる（3回で くるくる）／ダッシュ中 B＝かさの たて（とびどうぐを はじく）／↑B＝くるくる上昇／空中 ↓B＝かさおとし／空中は ふわり・風に のる",
	hammer:
		"B＝たたく（くい・ひびわれ・こおり）／ダッシュ中 B＝ぐるぐるハンマー／↑B＝かちあげ／空中 ↓B＝じならし／ため＝おおきづち",
	sword:
		"B 3回＝れんぞく切り／ダッシュ中 B＝つき／空中 B＝回転切り／↑B＝のぼり切り／空中 ↓B＝したづき（はねる）／ため＝つるぎの 波。つたを 切る",
	axe: "B 2回＝まき割り→たたきつけ（地を はう 波）／↑B＝おのなげ（もどる）／空中 B＝空中わり／空中 ↓B＝大木おとし／ため＝つむじかぜ。まるたを 割れるのは おのだけ",
	dragon:
		"B＝火の玉（おしっぱなしで 火の いき）／↑B＝三つまた火の玉／空中で A＝はばたき（ふくらむより はやい）／空中 ↓B＝ななめ急降下（ひびわれを こわす）",
	witch:
		"B＝おいかける 星（スイッチにも とどく）／ダッシュ中 B＝ほうき とっしん（すきまを こえる）／↑B＝ほうきで 上へ／空中 ↓B＝まほうの 足場／ため＝星の はなび",
	unicorn:
		"B＝つの とっしん（むてき・おしつづけると ながく・とげの 上も 走れる）／↑B＝つのアッパー／空中 B＝空かけ／空中 ↓B＝ひづめふみ（敵で はねる）",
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
