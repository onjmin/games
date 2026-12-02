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

/** そのレベルになるまでに要るスコア */
export const scoreFor = (lv: number): number =>
	Math.round(4 * (lv - 1) + 1.8 * (lv - 1) ** 2.5);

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
 * - 装填：15ティック × 0.914^段階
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
	reload: 15 * TICK * 0.914 ** s[6],
	/** 最高速（1フレームのピクセル） */
	speed: (10 * 2.55 * VEL * 1.07 ** s[7]) / 1.015 ** (lv - 1),
	fov: 1.01 ** ((lv - 1) / 2),
});
