// なかま（ヘルパー）：コピーした 能力を C で すてて よびだす 味方。
//
// - ポムの 少し 後ろを ついて歩き（キリハは 飛んで・カサッコは ふわりと おりて）、近くに 敵が いると 能力で こうげきする。
//   ヒノコ・ユキマルは いきを はき、ピリリは でんき、キリハは ブーメラン、カサッコは かさを ふり、
//   トンテンは 木づちで たたき（くいも うちこむ）、ゴロは とびあがって いしに なって おちる。
// - 敵に さわったり とげに 乗ったりすると いたい（体力 HELPER_HP）。たおれると 能力の 星を 落とす。
// - はなれすぎたり 穴に 落ちたりすると ポムの そばへ ワープする。扉も いっしょに くぐる。
// - ポムが 能力なしで C を おすと もどってきて、ポムが その 能力を もらう。
// - ポムが リンゴを 食べると、近くに いる なかまも 回復する（おすそわけ）。

import { drawSprite } from "../shared/pixel";
import { type EnemyKind, enemySprite, TILE } from "./art";
import { type Ability, GRAVITY, HELPER_HP, JUMP, MAX_FALL, T } from "./consts";
import {
	AbilityStar,
	Boomerang,
	breaks,
	drawZaps,
	Entity,
	Flame,
	hitArea,
	IceShard,
} from "./entities";
import { se } from "./sound";
import type { World } from "./world";

interface Kind {
	kind: EnemyKind;
	name: string;
	/** こうげきの 長さ・やすみ（フレーム） */
	atk: number;
	cool: number;
	/** この 中に 敵が いれば こうげき */
	reach: (dx: number, dy: number) => boolean;
}

const KINDS: Record<Exclude<Ability, "none">, Kind> = {
	fire: {
		kind: "ember",
		name: "ヒノコ",
		atk: 36,
		cool: 30,
		reach: (dx, dy) => Math.abs(dx) < 56 && Math.abs(dy) < 18,
	},
	cutter: {
		kind: "bird",
		name: "キリハ",
		atk: 12,
		cool: 24,
		reach: (dx, dy) => Math.abs(dx) < 120 && Math.abs(dy) < 14,
	},
	spark: {
		kind: "zap",
		name: "ピリリ",
		atk: 40,
		cool: 36,
		reach: (dx, dy) => Math.hypot(dx, dy) < 26,
	},
	ice: {
		kind: "yuki",
		name: "ユキマル",
		atk: 36,
		cool: 30,
		reach: (dx, dy) => Math.abs(dx) < 56 && Math.abs(dy) < 18,
	},
	stone: {
		kind: "goro",
		name: "ゴロ",
		atk: 50,
		cool: 40,
		reach: (dx, dy) => Math.abs(dx) < 44 && dy > -40 && dy < 24,
	},
	parasol: {
		kind: "kasa",
		name: "カサッコ",
		atk: 16,
		cool: 24,
		reach: (dx, dy) => Math.abs(dx) < 30 && Math.abs(dy) < 22,
	},
	hammer: {
		kind: "tonten",
		name: "トンテン",
		atk: 24,
		cool: 30,
		reach: (dx, dy) => Math.abs(dx) < 32 && Math.abs(dy) < 18,
	},
};

const HEART = [".x.x.", "xxxxx", ".xxx.", "..x.."];

export class Helper extends Entity {
	dir: number;
	readonly maxHp = HELPER_HP;
	readonly name: string;
	private readonly k: Kind;
	private atkT = 0;
	private coolT = 0;
	private lostT = 0;
	private boomerang: Boomerang | null = null;
	private sparking = false;
	private swingHit = new Set<Entity>();

	constructor(cx: number, bottom: number, ab: Ability, dir: number) {
		super();
		if (ab === "none") throw new Error("能力の ない なかまは いない");
		this.k = KINDS[ab];
		this.name = this.k.name;
		this.ability = ab;
		this.w = 12;
		this.h = 11;
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.hp = HELPER_HP;
		this.dir = dir;
		// ぽんと 前へ 出てくる
		this.vx = dir * 1.8;
		this.vy = -3.2;
	}

	get flies(): boolean {
		return this.k.kind === "bird";
	}

	/** ゴロが いしに なっている */
	get rock(): boolean {
		return this.ability === "stone" && this.atkT > 0;
	}

	/** 前の こうげきの 箱 */
	private front(len: number): { x: number; y: number; w: number; h: number } {
		return {
			x: this.dir > 0 ? this.x + this.w - 2 : this.x - len + 2,
			y: this.y - 6,
			w: len,
			h: this.h + 8,
		};
	}

	get mouthX(): number {
		return this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
	}

	update(w: World): void {
		this.tick();
		if (this.coolT > 0) this.coolT--;
		this.sparking = false;

		// こうげき
		if (this.atkT === 0 && this.coolT === 0) {
			const foe = this.findFoe(w);
			if (foe) {
				this.dir = foe.cx < this.cx ? -1 : 1;
				this.atkT = this.k.atk;
				this.swingHit.clear();
				if (this.ability === "stone") {
					// とびあがって いしに なる
					this.vy = this.flies ? 0 : -4.2;
					this.vx = this.dir * 1.1;
					se.stoneOn();
				}
				if (this.ability === "cutter") {
					if (this.boomerang && !this.boomerang.dead) this.atkT = 0;
					else {
						this.boomerang = new Boomerang(this, this.dir);
						w.add(this.boomerang);
						se.cutter();
					}
				}
			}
		}
		let busy = false;
		if (this.atkT > 0) {
			this.atkT--;
			if (this.ability === "fire") {
				busy = true;
				if (this.atkT % 3 === 0)
					w.add(new Flame(this.mouthX, this.cy, this.dir, 0));
				if (this.atkT % 12 === 0) se.fire();
			} else if (this.ability === "ice") {
				busy = true;
				if (this.atkT % 3 === 0)
					w.add(new IceShard(this.mouthX, this.cy, this.dir, 0));
				if (this.atkT % 12 === 0) se.icebreath();
			} else if (this.ability === "spark") {
				busy = true;
				this.sparking = true;
				for (const e of w.entities)
					if (
						e.enemy &&
						!e.dead &&
						Math.hypot(e.cx - this.cx, e.cy - this.cy) < 24
					)
						e.hurt(w, 1, this.cx);
				if (this.atkT % 8 === 0) se.spark();
			} else if (this.ability === "parasol") {
				busy = true;
				if (this.atkT === this.k.atk - 1) se.whoosh();
				if (this.atkT > this.k.atk - 9)
					hitArea(w, this.front(14), 2, this.cx, this.swingHit, this);
			} else if (this.ability === "hammer") {
				busy = true;
				const k = this.k.atk - this.atkT;
				if (k === 10) se.whoosh();
				if (k >= 12 && k <= 16) {
					const got = hitArea(
						w,
						this.front(18),
						3,
						this.cx,
						this.swingHit,
						this,
					);
					if (k === 12) {
						// くいも うちこむ
						const tx = Math.floor((this.cx + this.dir * 14) / T);
						const ty = Math.floor((this.bottom - 3) / T);
						let top = ty;
						const L = w.level;
						if (breaks("hammer", L.get(tx, ty))) {
							if (L.get(tx, ty) === TILE.STAKE)
								while (L.get(tx, top - 1) === TILE.STAKE) top--;
							w.breakTile(tx, top);
							se.hammer();
						} else if (got.length) se.hammer();
					}
				}
			} else if (this.ability === "stone") {
				// いしの あいだは むてき。おちて 敵を つぶす
				busy = !this.onGround || this.atkT < this.k.atk - 6;
				hitArea(w, this, 3, this.cx, this.swingHit, this);
			}
			if (this.atkT === 0) this.coolT = this.k.cool;
		}

		// うごき：ポムの 少し 後ろへ
		const p = w.player;
		const tx = p.cx - p.dir * 22;
		if (this.flies) this.fly(w, tx, busy);
		else this.walk(w, tx, busy);

		// はなれすぎ・画面の 外に 長く いる・穴に 落ちた → ポムの そばへ
		const far = Math.hypot(p.cx - this.cx, p.cy - this.cy) > 220;
		this.lostT = w.onScreen(this) ? 0 : this.lostT + 1;
		if (far || this.lostT > 90 || this.y > w.level.ph) this.warp(w);
		else if (!this.flies && w.lavaHit(this)) {
			this.damage(w, this.cx);
			this.vy = -5.4;
		} else if (this.onSpike(w)) this.damage(w, this.cx);
	}

	/** こうげきが とどく 敵（画面の 中で いちばん 近い もの） */
	private findFoe(w: World): Entity | null {
		let best: Entity | null = null;
		let bd = Number.POSITIVE_INFINITY;
		for (const e of w.entities) {
			if (!e.enemy || e.dead || e.pulledT > 0 || !w.onScreen(e)) continue;
			if (e === w.boss && !w.boss.active) continue;
			const dx = e.cx - this.cx;
			const dy = e.cy - this.cy;
			if (!this.k.reach(dx, dy)) continue;
			const d = Math.hypot(dx, dy);
			if (d < bd) {
				bd = d;
				best = e;
			}
		}
		return best;
	}

	private walk(w: World, tx: number, busy: boolean): void {
		const p = w.player;
		const dx = tx - this.cx;
		const gap = Math.abs(p.cx - this.cx);
		let target = 0;
		if (!busy && Math.abs(dx) > 8)
			target = Math.sign(dx) * (gap > 70 || p.dashing ? 2.6 : 1.6);
		if (this.invT > 50 || this.rock) target = this.vx; // ふっとび中・いしの あいだは まかせる
		const a = this.onGround ? 0.25 : 0.15;
		if (this.vx < target) this.vx = Math.min(target, this.vx + a);
		else if (this.vx > target) this.vx = Math.max(target, this.vx - a);
		if (!busy) this.dir = target !== 0 ? Math.sign(target) : p.dir;

		if (this.onGround && !busy && target !== 0) {
			const ahead = this.dir > 0 ? this.x + this.w + 2 : this.x - 2;
			const wall = w.level.solid(
				Math.floor(ahead / T),
				Math.floor((this.bottom - 4) / T),
			);
			const hole = !w.level.standableAt(ahead, this.bottom + 2);
			const above =
				p.onGround &&
				p.bottom < this.bottom - 20 &&
				Math.abs(p.cx - this.cx) < 48;
			if (wall || hole || above) this.vy = -JUMP * 1.05;
		}
		if (this.rock) this.vy = Math.min(this.vy + 0.5, 6);
		else if (this.ability === "parasol" && this.vy > 0)
			this.vy = Math.min(this.vy + GRAVITY, 1);
		else this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		const wasGround = this.onGround;
		if (w.moveBody(this).wallX) this.vx = 0;
		if (this.rock && this.onGround && !wasGround) {
			w.shake(5, 1);
			se.thud();
			w.dust(this.cx, this.bottom);
			this.vx = 0;
		}
	}

	/** キリハは 飛んで ついてくる（かべも すりぬける） */
	private fly(w: World, tx: number, busy: boolean): void {
		const p = w.player;
		// 部屋の はしの かべには めりこまない
		tx = Math.max(T + 8, Math.min(w.level.pw - T - 8, tx));
		const ty = p.y - 10 + Math.sin(this.t * 0.08) * 4;
		if (!busy) {
			this.vx += Math.max(-0.25, Math.min(0.25, (tx - this.cx) * 0.02));
			this.vy += Math.max(-0.2, Math.min(0.2, (ty - this.cy) * 0.02));
		}
		this.vx *= 0.9;
		this.vy *= 0.9;
		this.x += this.vx;
		this.y += this.vy;
		if (!busy && this.atkT === 0)
			this.dir = Math.abs(this.vx) > 0.4 ? Math.sign(this.vx) : p.dir;
	}

	private warp(w: World): void {
		const p = w.player;
		w.poof(this.cx, this.cy);
		this.x = p.cx - this.w / 2;
		this.y = p.bottom - this.h;
		this.vx = 0;
		this.vy = this.flies ? 0 : -2;
		this.lostT = 0;
		w.sparkle(this.cx, this.cy, 4);
	}

	/** 扉を くぐった あと：ポムの 位置に 置く */
	placeAt(cx: number, bottom: number): void {
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.vx = 0;
		this.vy = 0;
		this.atkT = 0;
		this.boomerang = null;
	}

	/** 敵に 当たった。受けたら true */
	damage(w: World, fromX: number): boolean {
		if (this.invT > 0 || this.dead || this.rock) return false;
		this.hp--;
		this.invT = 70;
		this.atkT = 0;
		this.vx = (this.cx < fromX ? -1 : 1) * 1.8;
		this.vy = this.flies ? 0 : -2.4;
		se.helperHurt();
		if (this.hp <= 0) {
			// たおれた：能力は 星に なって のこる
			this.dead = true;
			w.helper = null;
			w.poof(this.cx, this.cy);
			w.add(new AbilityStar(this.cx, this.cy, this.ability, -this.dir));
			w.say("なかまが たおれた…", this.cx, this.y);
			se.helperDown();
		}
		return true;
	}

	heal(w: World, n: number): void {
		if (this.hp >= this.maxHp) return;
		this.hp = Math.min(this.maxHp, this.hp + n);
		w.sparkle(this.cx, this.cy, 4);
	}

	/** ポムに もどる */
	leave(w: World): void {
		this.dead = true;
		w.helper = null;
		w.poof(this.cx, this.cy);
	}

	private onSpike(w: World): boolean {
		if (this.flies) return false;
		const ty = Math.floor((this.bottom - 1) / T);
		const tx = Math.floor(this.cx / T);
		return w.level.get(tx, ty) === TILE.SPIKE && this.bottom > ty * T + 7;
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		if (this.invT > 0 && this.invT % 6 < 3) return;
		const moving = Math.abs(this.vx) > 0.2 || !this.onGround;
		let f = Math.floor(this.t / (moving ? 6 : 12)) % 2;
		if (this.rock && (this.vy >= 0 || this.onGround)) f = 2;
		if (this.ability === "hammer" && this.atkT > 0)
			f = this.k.atk - this.atkT < 12 ? 2 : 3;
		if (this.ability === "ice" && this.atkT > 0) f = 2;
		drawSprite(
			c,
			enemySprite(this.k.kind, f),
			this.cx,
			this.bottom + (this.flies ? 4 : 0),
			this.dir < 0,
		);
		if (this.sparking) drawZaps(c, this.cx, this.cy, 22, w.t);
		// なかまの しるし（ハート）
		const hx = Math.round(this.cx) - 2;
		const hy = Math.round(this.y) - 9 + (Math.floor(this.t / 20) % 2);
		HEART.forEach((row, y) => {
			for (let x = 0; x < row.length; x++)
				if (row[x] === "x") {
					c.fillStyle = y === 1 && x === 1 ? "#ffffff" : "#ff6f9e";
					c.fillRect(hx + x, hy + y, 1, 1);
				}
		});
	}
}
