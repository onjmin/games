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

/** 戦車の数値。s は強化の段階（0〜7）の配列 */
export const tankNumbers = (lv: number, s: number[]) => ({
	radius: 26 * (1 + (lv - 1) * 0.008),
	maxHp: 50 + 2 * (lv - 1) + 20 * s[1],
	/** 1秒に回復する割合 */
	regen: 0.008 + 0.012 * s[0],
	body: 20 + 6 * s[2],
	bulletSpeed: 5.5 + 0.75 * s[3],
	bulletHp: 8 + 6 * s[4],
	bulletDmg: 7 + 3 * s[5],
	reload: 36 * 0.91 ** s[6],
	speed: (3 + 0.25 * s[7]) * (1 - (lv - 1) * 0.006),
	fov: 1 + (lv - 1) * 0.004,
});
