// モードごとのきまり（原作wiki）。Battle Royale と Sandbox。
// 戦場（world.ts）が毎フレーム呼ぶ。

import { MAX_LEVEL } from "./stats";
import { HALF, type Mode, type Tank, type World } from "./world";

const MIN = 60 * 60;

export class Rules {
	readonly mode: Mode;
	/** 図形・ボスの経験値の倍率 */
	xpMul = 1;
	/** 何もしなくても1フレームに入るスコア */
	passive = 0;
	/** 勝負がついた */
	over = false;
	/** 戦場が縮みはじめるフレーム */
	shrinkAt = Number.POSITIVE_INFINITY;
	/** 縮む下限 */
	minSize = HALF;

	constructor(readonly w: World) {
		this.mode = w.mode;
	}

	/** 戦場を作ったときに1回 */
	setup(): void {
		if (this.mode === "royale") {
			// 原作wiki（Survival）：経験値3倍、何もしなくても経験値が入る。戦場の広さは人数で決まり、だんだん縮む
			this.xpMul = 3;
			this.passive = 0.6;
			this.shrinkAt = 2 * MIN;
			this.minSize = 700;
		} else if (this.mode === "sandbox") {
			// 原作wiki：巣より小さい戦場（約50×50タイル）。1人ふえると20×20タイル広がる
			this.w.size = ((50 + 20) * 23) / 2;
		}
	}

	/** 図形の数の倍率（Sandbox は1人12.5個） */
	shapeK(): number {
		if (this.mode === "sandbox") return 12.5 / 1000;
		return Math.min(1, (this.w.size / HALF) ** 2);
	}

	/** 巣（突撃三角・大きい五角形）があるか */
	get nest(): boolean {
		return this.mode !== "sandbox" && this.w.size > 1400;
	}

	/** 決まったときだけアリーナが閉じるモード */
	get ownClose(): boolean {
		return this.mode === "royale" || this.mode === "sandbox";
	}

	step(): void {
		const w = this.w;
		if (this.passive)
			for (const t of w.tanks)
				if (!t.dead && !t.npc && t.level < MAX_LEVEL) w.giveXp(t, this.passive);
		if (this.mode === "royale") this.stepRoyale();
		this.shrink();
	}

	/** 動いたあと：縮んだ戦場の外の図形は消える */
	after(): void {
		const w = this.w;
		if (w.size < HALF)
			for (const s of w.shapes)
				if (!s.dead && (Math.abs(s.x) > w.size || Math.abs(s.y) > w.size))
					w.kill(s, null);
	}

	private shrink(): void {
		const w = this.w;
		if (w.closing || w.frame < this.shrinkAt || w.size <= this.minSize) return;
		if ((w.frame - this.shrinkAt) % 750 !== 0) return;
		w.size = Math.max(this.minSize, w.size * 0.95);
		w.ev.notice?.("The arena is shrinking!");
	}

	private win(text: string): void {
		if (this.w.closing || this.over) return;
		this.over = true;
		this.w.ev.notice?.(text);
		this.w.closeArena();
	}

	private alive(): Tank[] {
		return this.w.tanks.filter((t) => !t.dead && !t.npc);
	}

	private stepRoyale(): void {
		const w = this.w;
		if (w.frame === 2) {
			// 人数で戦場の広さを決め、外にいる戦車は中へ
			w.size = Math.min(HALF, 700 + 380 * Math.sqrt(this.alive().length));
			for (const t of w.tanks)
				if (!t.dead && (Math.abs(t.x) > w.size || Math.abs(t.y) > w.size))
					w.spawnTank(t);
		}
		if (w.frame < 120 || w.frame % 30) return;
		const live = this.alive();
		if (live.length === 1)
			this.win(`${live[0].name || "An unnamed tank"} has won!`);
		else if (!live.length) this.win("Nobody survived");
	}

	/** 画面の左上に出す、モードの状況 */
	status(): string {
		if (this.mode === "royale") return `${this.alive().length} players left`;
		return "";
	}
}
