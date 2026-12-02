// 訓練場（?duel）：レジェンドと1対1を何度もくり返し、戦いの記録を残す。
// 記録は localStorage の tank.duel に入り、開発中は window.duel から読める。
// あとで記録を見て、レジェンドの立ち回りを強くするのに使う。

import { Shot, type Tank, type World } from "./world";

const KEY = "tank.duel";
/** 勝敗を数えはじめる時刻（記録は消さずに数だけリセットする） */
const SINCE = "tank.duel.since";
/** 動きの記録を残す試合の数（古いものは結果だけ残す） */
const KEEP_SAMPLES = 40;
/** 何フレームごとに記録するか */
export const EVERY = 6;

/**
 * 1回ぶんの記録。数字は整数に丸める。
 * [フレーム,
 *  自分 x, y, 体力, ドローン数, ドローンの重心 x, y, 狙い x, y, 操作（1:撃つ 2:離す）,
 *  相手 x, y, 体力, ドローン数, ドローンの重心 x, y, 狙い x, y, 操作]
 */
export type Sample = number[];

export interface Round {
	at: string;
	opp: string;
	oppDef: string;
	meDef: string;
	meStats: number[];
	oppStats: number[];
	/** true：自分の勝ち、false：負け、null：引き分け（同時） */
	win: boolean | null;
	frames: number;
	meHp: number;
	oppHp: number;
	/** 与えた・受けたダメージ（体力の減った合計） */
	dealt: number;
	taken: number;
	samples?: Sample[];
}

const load = (): Round[] => {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
		return Array.isArray(v) ? v : [];
	} catch {
		return [];
	}
};

export class Duel {
	rounds: Round[] = load();
	samples: Sample[] = [];
	start = 0;
	dealt = 0;
	taken = 0;
	private lastHp = { me: 0, op: 0 };
	/** false にすると試合を記録しない（確かめ用の自動の試合） */
	record = true;
	/** 記録しなかった試合（確かめ用） */
	test: Round[] = [];

	/** 勝敗は、相手の名前・相手の戦車・自分の戦車が同じ組の試合だけ数える */
	constructor(
		readonly opp: string,
		readonly oppDef: string,
		readonly meDef: string,
	) {}

	since = localStorage.getItem(SINCE) ?? "";

	private counted(win: boolean): number {
		return this.rounds.filter(
			(r) =>
				r.opp === this.opp &&
				r.oppDef === this.oppDef &&
				r.meDef === this.meDef &&
				r.win === win &&
				r.at >= this.since,
		).length;
	}
	get wins(): number {
		return this.counted(true);
	}
	get losses(): number {
		return this.counted(false);
	}
	/** 勝敗の数だけ0にもどす */
	resetCount(): void {
		this.since = new Date().toISOString();
		localStorage.setItem(SINCE, this.since);
	}

	begin(w: World, me: Tank, op: Tank): void {
		this.samples = [];
		this.start = w.frame;
		this.dealt = 0;
		this.taken = 0;
		this.lastHp = { me: me.hp, op: op.hp };
	}

	/** 毎フレーム */
	step(w: World, me: Tank, op: Tank): void {
		if (me.hp < this.lastHp.me) this.taken += this.lastHp.me - me.hp;
		if (op.hp < this.lastHp.op) this.dealt += this.lastHp.op - op.hp;
		this.lastHp = { me: me.hp, op: op.hp };
		if ((w.frame - this.start) % EVERY) return;
		this.samples.push([w.frame - this.start, ...part(w, me), ...part(w, op)]);
	}

	end(w: World, me: Tank, op: Tank): Round {
		const r: Round = {
			at: new Date().toISOString(),
			opp: op.name,
			oppDef: op.defId,
			meDef: me.defId,
			meStats: [...me.stats],
			oppStats: [...op.stats],
			win: me.dead && op.dead ? null : op.dead,
			frames: w.frame - this.start,
			meHp: Math.round(Math.max(0, me.hp)),
			oppHp: Math.round(Math.max(0, op.hp)),
			dealt: Math.round(this.dealt),
			taken: Math.round(this.taken),
			samples: this.samples,
		};
		if (!this.record) {
			delete r.samples;
			this.test.push(r);
			return r;
		}
		this.rounds.push(r);
		let n = 0;
		for (let i = this.rounds.length - 1; i >= 0; i--)
			if (this.rounds[i].samples && ++n > KEEP_SAMPLES)
				delete this.rounds[i].samples;
		try {
			localStorage.setItem(KEY, JSON.stringify(this.rounds));
		} catch {
			// いっぱいなら動きの記録を減らす
			for (const x of this.rounds.slice(0, -5)) delete x.samples;
			try {
				localStorage.setItem(KEY, JSON.stringify(this.rounds));
			} catch {
				// 保存できなくても続ける
			}
		}
		return r;
	}

	clear(): void {
		this.rounds = [];
		localStorage.removeItem(KEY);
	}
}

const part = (w: World, t: Tank): number[] => {
	let n = 0;
	let cx = 0;
	let cy = 0;
	for (const s of w.shots)
		if (s instanceof Shot && s.owner === t && s.droneLike && !s.dead) {
			n++;
			cx += s.x;
			cy += s.y;
		}
	if (n) {
		cx /= n;
		cy /= n;
	}
	return [
		Math.round(t.x),
		Math.round(t.y),
		Math.round(Math.max(0, t.hp)),
		n,
		Math.round(cx),
		Math.round(cy),
		Math.round(t.aimX),
		Math.round(t.aimY),
		(t.firing ? 1 : 0) | (t.repel ? 2 : 0),
	];
};
