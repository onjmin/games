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
 * 戦車の数値。s は強化の段階（0〜7）の配列。
 * 体力・体当たり・弾の威力と耐久・装填は原作のwikiの式に合わせている。
 * - 最大体力：50 + 2×(レベル-1) + 20×段階
 * - 体当たり：(段階+5)×4（図形へ。戦車へは1.5倍、弾とドローンへは1/4。world.ts の hurt）
 * - 弾の耐久（貫通）：2 + 段階ごとに基本の75%（1.5）
 * - 弾の威力：7 + 3×段階
 * - 装填：基本0.6秒 × 0.914^段階
 * - 体力回復：1秒に最大体力の (1+4×段階)/1000。30秒当たらないと1秒に10%の速い回復（world.ts）
 *   （wikiの回復時間の表：7段で6.41秒、2段で23.07秒…の比にほぼ合う）
 * - 移動：Lv45で半分になる。強化は1段目がいちばん効き、7段で約1.63倍
 */
export const tankNumbers = (lv: number, s: number[]) => ({
	radius: 26 * (1 + (lv - 1) * 0.008),
	maxHp: 50 + 2 * (lv - 1) + 20 * s[1],
	/** 1秒に回復する割合 */
	regen: (1 + 4 * s[0]) / 1000,
	body: 4 * (5 + s[2]),
	bulletSpeed: 5.5 + 0.75 * s[3],
	bulletHp: 2 + 1.5 * s[4],
	bulletDmg: 7 + 3 * s[5],
	reload: 36 * 0.914 ** s[6],
	speed: 3 * 0.5 ** ((lv - 1) / 44) * (1 + 0.1028 * s[7] - 0.00179 * s[7] ** 2),
	fov: 1 + (lv - 1) * 0.004,
});
