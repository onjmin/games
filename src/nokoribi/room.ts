// サーバー（地域）と、その部屋にいるCPUの出入り。

import {
	botColor,
	botName,
	botThink,
	brainOf,
	type NameOrigin,
	type Skill,
	seedBot,
} from "./bot";
import { levelNeed } from "./items";
import { CYCLE, DAY, Surv, World } from "./world";

/**
 * 地域ごとにCPUの数と腕前の割合（Casual・Skilled・Expert）、どこの人が多いか（names）が違う。
 * 画面には地域の名前と人数だけを出す
 */
export interface Server {
	name: string;
	bots: number;
	skill: [number, number, number];
	names: Partial<Record<NameOrigin, number>>;
}

export const SERVERS: Server[] = [
	{
		name: "Singapore",
		bots: 34,
		skill: [0.15, 0.45, 0.4],
		names: { any: 3, jp: 3, asia: 3, au: 0.5, us: 0.3 },
	},
	{
		name: "Atlanta",
		bots: 44,
		skill: [0.4, 0.4, 0.2],
		names: { any: 4, us: 5, br: 0.8, eu: 0.5, jp: 0.2 },
	},
	{
		name: "Frankfurt",
		bots: 24,
		skill: [0.05, 0.3, 0.65],
		names: { any: 4, eu: 5, us: 0.5, br: 0.2 },
	},
	{
		name: "São Paulo",
		bots: 28,
		skill: [0.7, 0.25, 0.05],
		names: { any: 3, br: 6, us: 0.6, eu: 0.2 },
	},
	{
		name: "Sydney",
		bots: 12,
		skill: [0.8, 0.2, 0],
		names: { any: 4, au: 5, asia: 1, jp: 0.5 },
	},
];

export class Room {
	readonly world = new World();
	/** あとから入ってくるCPUのフレーム */
	private joins: number[] = [];
	onDeath: ((t: Surv, by: Surv | null, cause: string) => void) | null = null;
	onJoin: ((t: Surv) => void) | null = null;
	onLeave: ((t: Surv) => void) | null = null;

	constructor(
		readonly server: Server,
		pop: number,
		/** ほかの部屋にいて、ここには出さない名前 */
		readonly avoid: () => Iterable<string> = () => [],
	) {
		const w = this.world;
		// 何日か続いているサーバーの、昼のどこか
		w.frame =
			CYCLE * Math.floor(Math.random() * 6) +
			Math.floor(Math.random() * DAY * 0.6);
		w.ev.death = (t, by, cause) => this.onDeath?.(t, by, cause);
		for (let i = 0; i < pop; i++) this.addBot(true);
	}

	private rollSkill(): Skill {
		const s = this.server.skill;
		let r = Math.random();
		for (let i = 0; i < 2; i++) {
			if (r < s[i]) return i as Skill;
			r -= s[i];
		}
		return 2;
	}

	get bots(): Surv[] {
		return this.world.survs.filter((t) => t.bot);
	}

	addBot(start: boolean): Surv {
		const w = this.world;
		const used = new Set(w.survs.map((t) => t.name));
		for (const n of this.avoid()) used.add(n);
		const t = new Surv(botName(used, this.server.names), botColor(), true);
		const b = brainOf(t, this.rollSkill());
		w.spawn(t, start ? null : w.me);
		t.safe = 0;
		if (start) {
			seedBot(w, t, b, Math.random() ** 1.3 * (0.5 + b.skill * 0.25));
			// 覚えた分に足りるだけのスコア
			t.score = Math.max(t.score, levelNeed(t.spent + 1));
		} else this.onJoin?.(t);
		return t;
	}

	/** 人数を合わせる（減らすときは、見ている人からいちばん遠いCPUが抜ける） */
	setPop(n: number): void {
		const w = this.world;
		const bots = this.bots;
		const now = bots.length + this.joins.length;
		if (now < n) this.joins.push(w.frame + 60);
		else if (now > n && bots.length) {
			const c = w.me ?? { x: 0, y: 0 };
			const t = bots.sort(
				(a, b) =>
					Math.hypot(b.x - c.x, b.y - c.y) - Math.hypot(a.x - c.x, a.y - c.y),
			)[0];
			this.onLeave?.(t);
			w.leave(t);
		}
	}

	step(): void {
		const w = this.world;
		for (const t of w.survs) {
			if (!t.bot) continue;
			if (!t.dead) botThink(w, t, brainOf(t));
			else if (t.deadT === 300) {
				// やられたCPU：同じ人がやり直すか、抜けて別の人が入ってくる
				if (Math.random() < 0.55) {
					t.score = 0;
					t.kills = 0;
					w.spawn(t, w.me);
					t.safe = 0;
				} else {
					this.onLeave?.(t);
					w.leave(t);
					this.joins.push(w.frame + 120 + Math.floor(Math.random() * 1200));
				}
			}
		}
		if (this.joins.length && w.frame >= this.joins[0]) {
			this.joins.shift();
			this.addBot(false);
		}
		w.step();
	}
}
