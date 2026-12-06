// モードごとのきまり。Shuffle（このゲームのオリジナル）と Sandbox（原作wiki）。
// 戦場（world.ts）が毎フレーム呼ぶ。

import { MAX_LEVEL } from "./stats";
import { TANK, TANKS, TIER_LEVEL } from "./tanks";
import { HALF, type Mode, type Tank, type World } from "./world";

/** Shuffle：戦車が入れ替わる間かく */
export const SHUFFLE_EVERY = 30 * 60;
/** Shuffle：次の戦車を前もって見せる長さ */
const SHUFFLE_WARN = 5 * 60;

/** レベルで選べるいちばん上の段 */
const topTier = (level: number): number => {
	let k = 0;
	for (let i = 0; i < TIER_LEVEL.length; i++) if (level >= TIER_LEVEL[i]) k = i;
	return k;
};

/** Sandbox の戦場の半分の広さ（原作wiki：約50×50タイル。1人ふえると20×20タイル広がる） */
const sandboxSize = (people: number): number =>
	Math.min(HALF, ((50 + 20 * people) * 23) / 2);

export class Rules {
	readonly mode: Mode;
	/** 図形・ボスの経験値の倍率 */
	xpMul = 1;
	/** 何もしなくても1フレームに入るスコア */
	passive = 0;
	/** Shuffle：次に入れ替わる戦車 */
	readonly next = new Map<Tank, string>();
	/** Sandbox：人数で戦場の広さが変わる（訓練場のように広さを決めたときは false） */
	grow = false;
	/** Sandbox：いる人数 */
	people = 1;

	constructor(readonly w: World) {
		this.mode = w.mode;
	}

	/** 戦場を作ったときに1回 */
	setup(): void {
		if (this.mode === "shuffle") {
			// 30秒ごとに全員の戦車が、レベルで選べるいちばん上の段のどれかに入れ替わる。
			// 上の段へ早く届くよう経験値2倍で、何もしなくても少し入る
			this.xpMul = 2;
			this.passive = 0.3;
		} else if (this.mode === "sandbox") {
			this.grow = true;
			this.w.size = sandboxSize(1);
		}
	}

	/** 図形の数の倍率（Sandbox は1人12.5個） */
	shapeK(): number {
		if (this.mode === "sandbox") return (12.5 * this.people) / 1000;
		return Math.min(1, (this.w.size / HALF) ** 2);
	}

	/** 巣（突撃三角・大きい五角形）があるか */
	get nest(): boolean {
		return this.mode !== "sandbox" && this.w.size > 1400;
	}

	/** 決まったときだけアリーナが閉じるモード */
	get ownClose(): boolean {
		return this.mode === "sandbox";
	}

	step(): void {
		const w = this.w;
		if (this.passive)
			for (const t of w.tanks)
				if (!t.dead && !t.npc && t.level < MAX_LEVEL) w.giveXp(t, this.passive);
		if (this.mode === "shuffle") this.stepShuffle();
		if (this.grow) this.stepSandbox();
	}

	/** Sandbox：人がふえると広がり、へると少しずつ狭まる */
	private stepSandbox(): void {
		const w = this.w;
		let n = 0;
		for (const t of w.tanks) if (!t.npc && (!t.dead || t === w.player)) n++;
		this.people = Math.max(1, n);
		const d = sandboxSize(this.people) - w.size;
		w.size += Math.max(-2, Math.min(4, d));
	}

	/** 動いたあと：狭い戦場（Sandbox）の外の図形は消える */
	after(): void {
		const w = this.w;
		if (w.size < HALF)
			for (const s of w.shapes)
				if (!s.dead && (Math.abs(s.x) > w.size || Math.abs(s.y) > w.size))
					w.kill(s, null);
	}

	/** 次の入れ替わりまでのフレーム */
	get shuffleIn(): number {
		return SHUFFLE_EVERY - (this.w.frame % SHUFFLE_EVERY);
	}

	/** その戦車の次の戦車を決める（同じ段のほかの戦車。段1より下なら入れ替わらない） */
	private pick(t: Tank): string | null {
		const tier = topTier(t.level);
		if (tier < 1) return null;
		const c = TANKS.filter((d) => d.tier === tier && d.id !== t.defId);
		return c.length ? c[Math.floor(Math.random() * c.length)].id : null;
	}

	private stepShuffle(): void {
		const w = this.w;
		const left = this.shuffleIn;
		if (left === SHUFFLE_WARN) {
			this.next.clear();
			for (const t of w.tanks) {
				if (t.dead || t.npc) continue;
				const id = this.pick(t);
				if (id) this.next.set(t, id);
			}
			w.ev.notice?.("Shuffle in 5 seconds!");
		}
		if (left !== SHUFFLE_EVERY || w.frame < 60) return;
		for (const t of w.tanks) {
			if (t.dead || t.npc) continue;
			// 予告のあとで段が上がっていたら、上がった段から選びなおす
			let id = this.next.get(t) ?? null;
			if (!id || TANK[id].tier !== topTier(t.level)) id = this.pick(t);
			if (!id) continue;
			// 前の戦車のドローンは、進化したときと同じく消える（world.ts の stepShot）
			t.setDef(id);
			t.skipLv = 0;
			if (t === w.player) w.ev.notice?.(`Shuffle! You're now ${TANK[id].name}`);
		}
		this.next.clear();
	}

	/** 画面の左上に出す、モードの状況 */
	status(): string {
		if (this.mode !== "shuffle") return "";
		const sec = Math.ceil(this.shuffleIn / 60);
		const me = this.w.player;
		const id = me && !me.dead ? this.next.get(me) : undefined;
		return id ? `Shuffle in ${sec} → ${TANK[id].name}` : `Shuffle in ${sec}s`;
	}
}
