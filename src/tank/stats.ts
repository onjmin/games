// レベルと強化（ステータス）の計算。

export const MAX_LEVEL = 45;
export const STAT_MAX = 7;

export const STATS = [
	{ id: "regen", name: "Regen", color: "#f6b26b" },
	{ id: "maxhp", name: "Max Health", color: "#e06c9f" },
	{ id: "body", name: "Body Hit", color: "#a78bfa" },
	{ id: "bspd", name: "Bullet Speed", color: "#60a5fa" },
	{ id: "bpen", name: "Bullet Pierce", color: "#fcd34d" },
	{ id: "bdmg", name: "Bullet Damage", color: "#f87171" },
	{ id: "reload", name: "Reload", color: "#4ade80" },
	{ id: "speed", name: "Move Speed", color: "#5eead4" },
] as const;

/** そのレベルになるまでに要るスコア（原作wikiの表） */
const LEVEL_SCORE = [
	0, 4, 13, 28, 50, 78, 113, 157, 211, 275, 350, 437, 538, 655, 787, 938, 1109,
	1301, 1516, 1757, 2026, 2325, 2658, 3026, 3433, 3883, 4379, 4925, 5525, 6184,
	6907, 7698, 8537, 9426, 10368, 11367, 12426, 13549, 14739, 16000, 17337,
	18754, 20256, 21849, 23536,
];
export const scoreFor = (lv: number): number =>
	LEVEL_SCORE[Math.max(1, Math.min(MAX_LEVEL, lv)) - 1];

/** やられたあと、やり直すときのレベル（原作wikiの表。Lv11までは1つ下がるだけ） */
export const respawnLevel = (lv: number): number => {
	if (lv <= 12) return Math.max(1, lv - 1);
	const t: [number, number][] = [
		[13, 11],
		[15, 12],
		[18, 13],
		[20, 14],
		[23, 15],
		[26, 16],
		[30, 17],
		[33, 18],
		[37, 19],
		[41, 20],
		[44, 21],
		[45, 22],
	];
	for (const [top, r] of t) if (lv <= top) return r;
	return 22;
};

export const levelOf = (score: number): number => {
	let lv = 1;
	while (lv < MAX_LEVEL && score >= scoreFor(lv + 1)) lv++;
	return lv;
};

/** そのレベルまでにもらえる強化ポイント（Lv45で33） */
export const pointsAt = (lv: number): number =>
	Math.min(lv - 1, 27) + (lv >= 30 ? Math.floor((lv - 27) / 3) : 0);

/**
 * 原作の単位をこの戦場に直す。原作は1秒25ティックで、戦車の半径が50。
 * ここは1秒60フレームで、Lv1の戦車の半径が26。
 */
export const UNIT = 26 / 50;
/** 1ティックは何フレームか */
export const TICK = 60 / 25;
/** 原作の速さ（1ティックに進む距離）→ 1フレームに進むピクセル */
export const VEL = UNIT / TICK;
/** 原作は1ティックごとに速さが1割へる（慣性）。1フレームぶんに直したもの */
export const FRICTION = 0.9 ** (1 / TICK);

/**
 * 戦車の数値。s は強化の段階（0〜7）の配列。原作のwikiと、原作を再現した diepcustom の式に合わせている。
 * - 大きさ：1.01^(レベル-1) 倍。視野：1.01^((レベル-1)/2) 倍
 * - 最大体力：50 + 2×(レベル-1) + 20×段階
 * - 体当たり：(段階+5)×4（図形へ。戦車へは1.5倍、弾とドローンへは1/4。world.ts の damage）
 * - 弾の耐久（貫通）：(2 + 1.5×段階) × 砲ごとの倍率
 * - 弾の威力：(7 + 3×段階) × 砲ごとの倍率
 * - 弾の速さ：(20 + 3×段階) × 砲ごとの倍率。撃った直後は +30 で、そこから減っていく（world.ts）
 * - 装填：15ティック × 0.914^段階（切り上げ）
 * - 体力回復：1秒に最大体力の (1+4×段階)/1000。30秒当たらないと1秒に10%の速い回復（world.ts）
 * - 移動：1ティックに 2.55 × 1.07^段階 ÷ 1.015^(レベル-1) ずつ加速し、摩擦で最高速はその10倍
 */
export const tankNumbers = (lv: number, s: number[]) => ({
	radius: 26 * 1.01 ** (lv - 1),
	maxHp: 50 + 2 * (lv - 1) + 20 * s[1],
	/** 1秒に回復する割合 */
	regen: (1 + 4 * s[0]) / 1000,
	body: 4 * (5 + s[2]),
	/** 弾の速さ（原作の単位。砲の倍率をかける前） */
	bulletAcc: 20 + 3 * s[3],
	bulletHp: 2 + 1.5 * s[4],
	bulletDmg: 7 + 3 * s[5],
	// 原作は切り上げた整数のティック（15, 14, 13, … 8）
	reload: Math.ceil(15 * 0.914 ** s[6]) * TICK,
	/** 最高速（1フレームのピクセル） */
	speed: (10 * 2.55 * VEL * 1.07 ** s[7]) / 1.015 ** (lv - 1),
	fov: 1.01 ** ((lv - 1) / 2),
});
