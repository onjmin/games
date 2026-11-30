// ステージの 上の もの：敵・ボス・道具・プレイヤーの 弾。
// 座標は 世界の px（x, y は 左上）。描くときは World が カメラぶん ずらして くれる。

import { drawSprite } from "../shared/pixel";
import { bossSprite, enemySprite, items, TILE, tileImg } from "./art";
import { type Ability, GRAVITY, MAX_FALL, T } from "./consts";
import { se } from "./sound";
import type { World } from "./world";

export abstract class Entity {
	x = 0;
	y = 0;
	w = 12;
	h = 12;
	vx = 0;
	vy = 0;
	t = 0;
	dead = false;
	onGround = false;
	/** プレイヤーの 攻撃が 当たる */
	enemy = false;
	/** すいこめる */
	inhalable = false;
	/** すいこんで のみこむと もらえる 能力 */
	ability: Ability = "none";
	/** さわると プレイヤーが いたい */
	harmful = false;
	/** プレイヤーに ぶつかると いっしょに こわれる（ふつうの 敵） */
	breaksOnTouch = false;
	/** 弾が つきぬけない（ボス） */
	blocksShots = false;
	hp = 1;
	invT = 0;
	/** すいこまれ中（数フレーム 残る）。この あいだは 自分で 動かない */
	pulledT = 0;
	/** 0＝奥（扉・旗）、1＝ふつう、2＝手前（弾） */
	layer = 1;
	/** 倒した ときの 点 */
	points = 100;

	get cx(): number {
		return this.x + this.w / 2;
	}
	get cy(): number {
		return this.y + this.h / 2;
	}
	get bottom(): number {
		return this.y + this.h;
	}

	abstract update(w: World): void;
	abstract draw(c: CanvasRenderingContext2D, w: World): void;

	/** プレイヤーが さわった */
	touch(_w: World): void {}

	/** プレイヤーの 攻撃が 当たった。効いたら true */
	hurt(w: World, dmg: number, _fromX: number): boolean {
		if (!this.enemy || this.invT > 0 || this.dead) return false;
		this.hp -= dmg;
		this.invT = 8;
		if (this.hp <= 0) this.die(w);
		else se.hit();
		return true;
	}

	die(w: World): void {
		this.dead = true;
		w.poof(this.cx, this.cy);
		if (this.points) w.addScore(this.points, this.cx, this.y);
		se.defeat();
	}

	/** すいこまれて いたら true（AI を 止める） */
	protected pulled(): boolean {
		if (this.pulledT > 0) {
			this.pulledT--;
			this.vx = 0;
			this.vy = 0;
			return true;
		}
		return false;
	}

	protected tick(): void {
		this.t++;
		if (this.invT > 0) this.invT--;
	}

	protected fallOut(w: World): void {
		if (this.y > w.level.ph + 40) this.dead = true;
	}
}

export const overlap = (
	a: { x: number; y: number; w: number; h: number },
	b: { x: number; y: number; w: number; h: number },
): boolean =>
	a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// ───────────────── 敵 ─────────────────

abstract class Enemy extends Entity {
	dir = -1;
	constructor(cx: number, bottom: number, w: number, h: number) {
		super();
		this.w = w;
		this.h = h;
		this.x = cx - w / 2;
		this.y = bottom - h;
		this.enemy = true;
		this.inhalable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
	}

	/** 白く 光る（当たった 直後） */
	protected blink(): boolean {
		return this.invT > 0 && this.invT % 4 < 2;
	}
}

/** ドングリン：歩いて、がけと かべで 折りかえす */
export class Acorn extends Enemy {
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		if (this.onGround) {
			const ahead = this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
			if (!w.level.standableAt(ahead, this.bottom + 2)) this.dir *= -1;
		}
		this.vx = this.dir * 0.45;
		this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		if (w.moveBody(this).wallX) this.dir *= -1;
		this.fallOut(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("acorn", Math.floor(this.t / 10) % 2),
			this.cx,
			this.bottom,
			this.dir < 0,
		);
	}
}

/** ヒノコ：プレイヤーへ むかって ぴょんぴょん はねる。のみこむと ほのお */
export class Ember extends Enemy {
	private hopT = 50;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "fire";
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		if (this.onGround) {
			this.vx = 0;
			this.dir = w.player.cx < this.cx ? -1 : 1;
			if (--this.hopT <= 0) {
				this.vy = -3.4;
				this.vx = this.dir * 0.9;
				this.hopT = 60 + Math.floor(Math.random() * 40);
			}
		}
		this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		if (w.moveBody(this).wallX) this.vx = 0;
		this.fallOut(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("ember", Math.floor(this.t / 6) % 2),
			this.cx,
			this.bottom,
			this.dir < 0,
		);
	}
}

/** キリハ：波を えがいて 飛ぶ。のみこむと ブーメラン */
export class Bird extends Enemy {
	private x0: number;
	private y0: number;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 2, 13, 10);
		this.ability = "cutter";
		this.x0 = this.x;
		this.y0 = this.y;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) {
			this.y0 = this.y;
			return;
		}
		this.x += this.dir * 0.7;
		if (Math.abs(this.x - this.x0) > 80) this.dir *= -1;
		this.y = this.y0 + Math.sin(this.t * 0.06) * 12;
		void w;
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("bird", Math.floor(this.t / 8) % 2),
			this.cx,
			this.bottom + 4,
			this.dir < 0,
		);
	}
}

/** ピリリ：ゆっくり 歩いて、ときどき まわりに でんきを 出す。のみこむと でんき */
export class Zap extends Enemy {
	private phase: "walk" | "charge" | "spark" = "walk";
	private pt = 0;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "spark";
	}
	get sparking(): boolean {
		return this.phase === "spark";
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.phase === "walk") {
			if (this.onGround) {
				const ahead = this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
				if (!w.level.standableAt(ahead, this.bottom + 2)) this.dir *= -1;
			}
			this.vx = this.dir * 0.3;
			if (this.pt > 110) {
				this.phase = "charge";
				this.pt = 0;
			}
		} else {
			this.vx = 0;
			if (this.phase === "charge" && this.pt > 30) {
				this.phase = "spark";
				this.pt = 0;
			} else if (this.phase === "spark") {
				if (this.pt % 10 === 1 && w.onScreen(this)) se.spark();
				const p = w.player;
				if (Math.hypot(p.cx - this.cx, p.cy - this.cy) < 22) p.hurt(w, this.cx);
				const h = w.helper;
				if (h && Math.hypot(h.cx - this.cx, h.cy - this.cy) < 22)
					h.damage(w, this.cx);
				if (this.pt > 50) {
					this.phase = "walk";
					this.pt = 0;
				}
			}
		}
		this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		if (w.moveBody(this).wallX) this.dir *= -1;
		this.fallOut(w);
	}
	draw(c: CanvasRenderingContext2D, w: World): void {
		const f =
			this.phase === "charge"
				? this.pt % 6 < 3
					? 2
					: 0
				: Math.floor(this.t / 6) % 2;
		drawSprite(c, enemySprite("zap", f), this.cx, this.bottom, this.dir < 0);
		if (this.phase === "spark") drawZaps(c, this.cx, this.cy, 20, w.t);
	}
}

/** イガグリ：上下に ゆれる とげの いが。すいこめない */
export class Burr extends Enemy {
	private y0: number;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 2, 12, 12);
		this.inhalable = false;
		this.breaksOnTouch = false;
		this.hp = 2;
		this.points = 200;
		this.y0 = this.y;
	}
	update(): void {
		this.tick();
		this.y = this.y0 + Math.sin(this.t * 0.045) * 18;
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("burr", Math.floor(this.t / 12) % 2),
			this.cx,
			this.cy,
		);
	}
}

/** 地図の 文字 → 敵 */
export const ENEMY_OF: Record<string, (cx: number, bottom: number) => Entity> =
	{
		w: (x, b) => new Acorn(x, b),
		f: (x, b) => new Ember(x, b),
		c: (x, b) => new Bird(x, b),
		s: (x, b) => new Zap(x, b),
		g: (x, b) => new Burr(x, b),
	};

// ───────────────── ボス：ゴロンガ ─────────────────

type BossState =
	| "sleep"
	| "roar"
	| "idle"
	| "hop"
	| "throw"
	| "charge"
	| "dizzy"
	| "dying";

export class Boss extends Entity {
	state: BossState = "sleep";
	st = 0;
	dir = -1;
	readonly maxHp = 20;
	private hops = 0;
	private last: BossState = "idle";

	constructor(cx: number, bottom: number) {
		super();
		this.w = 40;
		this.h = 36;
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.enemy = true;
		this.harmful = true;
		this.blocksShots = true;
		this.hp = this.maxHp;
		this.points = 5000;
	}

	get angry(): boolean {
		return this.hp <= this.maxHp / 2;
	}

	get active(): boolean {
		return this.state !== "sleep" && !this.dead;
	}

	private go(s: BossState): void {
		this.state = s;
		this.st = 0;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		const face = () => {
			this.dir = p.cx < this.cx ? -1 : 1;
		};
		switch (this.state) {
			case "sleep":
				if (p.cx > this.x - 170 || this.st > 90) {
					this.go("roar");
					w.shake(40, 3);
					se.roar();
					w.showBanner(
						"ゴロンガ",
						"こけむした いわの おおおとこ",
						"#c3c8d6",
						100,
					);
				}
				break;
			case "roar":
				if (this.st > 70) this.go("idle");
				break;
			case "idle":
				this.vx = 0;
				face();
				if (this.st > (this.angry ? 26 : 44)) {
					const choices: BossState[] = ["hop", "throw", "charge"].filter(
						(s) => s !== this.last,
					) as BossState[];
					const next = choices[Math.floor(Math.random() * choices.length)];
					this.last = next;
					this.hops = this.angry ? 3 : 2;
					this.go(next);
				}
				break;
			case "hop":
				if (this.st === 1) {
					face();
					this.vy = -5.2;
					this.vx = this.dir * (this.angry ? 2 : 1.5);
				}
				break;
			case "throw": {
				this.vx = 0;
				const times = this.angry ? [16, 34, 52] : [20, 46];
				if (times.includes(this.st)) {
					face();
					const rx = this.cx + this.dir * 16;
					const ry = this.y + 6;
					const vx = Math.max(-3.2, Math.min(3.2, (p.cx - rx) / 48));
					w.add(new BossRock(rx, ry, vx, -3.4 - Math.random() * 1.4));
					se.throwRock();
				}
				if (this.st > times[times.length - 1] + 34) this.go("idle");
				break;
			}
			case "charge":
				if (this.st === 1) {
					face();
					se.roar();
				}
				this.vx = this.st < 36 ? 0 : this.dir * (this.angry ? 3.6 : 3);
				break;
			case "dizzy":
				this.vx *= 0.9;
				if (this.st > 80) this.go("idle");
				break;
			case "dying":
				this.vx = 0;
				if (this.st % 7 === 0) {
					w.poof(
						this.x + Math.random() * this.w,
						this.y + Math.random() * this.h,
					);
					se.boom();
					w.shake(6, 2);
				}
				if (this.st > 110) {
					this.dead = true;
					w.bossDefeated(this);
				}
				return;
		}

		this.vy = Math.min(this.vy + 0.3, 6);
		const wasGround = this.onGround;
		const r = w.moveBody(this);
		if (this.state === "hop" && this.onGround && !wasGround && this.st > 4) {
			w.shake(12, 3);
			se.stomp();
			w.dust(this.cx - 14, this.bottom);
			w.dust(this.cx + 14, this.bottom);
			this.vx = 0;
			if (--this.hops > 0) this.st = 0;
			else this.go("idle");
		}
		if (this.state === "charge" && this.st > 36 && r.wallX) {
			w.shake(20, 4);
			se.stomp();
			this.vx = -this.dir * 1.2;
			this.vy = -2;
			this.go("dizzy");
			// 天井から 石が 落ちてくる（すいこんで はきかえせる）
			for (let i = 0; i < 2; i++)
				w.add(
					new BossRock(40 + Math.random() * (w.level.pw - 80), T + 4, 0, 0),
				);
		}
	}

	hurt(w: World, dmg: number): boolean {
		if (
			this.state === "sleep" ||
			this.state === "roar" ||
			this.state === "dying"
		)
			return false;
		if (this.invT > 0) return false;
		this.hp -= dmg;
		this.invT = 20;
		se.bossHit();
		w.shake(4, 1);
		if (this.hp <= 0) {
			this.hp = 0;
			this.harmful = false;
			this.go("dying");
			w.bossDying();
		}
		return true;
	}

	draw(c: CanvasRenderingContext2D): void {
		const face =
			this.state === "dizzy" || this.state === "dying"
				? "dizzy"
				: this.angry || this.state === "charge"
					? "angry"
					: "normal";
		const white = this.invT > 0 && this.invT % 4 < 2;
		let dx = 0;
		if (
			(this.state === "charge" && this.st < 36) ||
			this.state === "roar" ||
			this.state === "dying"
		)
			dx = this.st % 4 < 2 ? -1 : 1;
		drawSprite(
			c,
			bossSprite(face, white),
			this.cx + dx,
			this.bottom + 2,
			this.dir > 0,
		);
	}
}

/** ボスが なげる 石。すいこめる（はきだすと 星に なる） */
export class BossRock extends Entity {
	private bounced = false;
	constructor(cx: number, cy: number, vx: number, vy: number) {
		super();
		this.w = 10;
		this.h = 10;
		this.x = cx - 5;
		this.y = cy - 5;
		this.vx = vx;
		this.vy = vy;
		this.enemy = true;
		this.inhalable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.points = 0;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + 0.16, 5);
		const r = w.moveBody(this);
		if (r.wallX) this.vx = -this.vx * 0.5;
		if (this.onGround) {
			if (!this.bounced && Math.abs(this.vy) < 0.5) {
				this.bounced = true;
				this.vy = -2;
				this.vx *= 0.5;
			} else this.vx *= 0.9;
		}
		if (this.t > 260) this.die(w);
		this.fallOut(w);
	}
	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#8d93a6", 5);
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 220 && this.t % 6 < 3) return;
		drawSprite(c, items().rock, this.cx, this.cy);
	}
}

// ───────────────── 道具 ─────────────────

export class StarBit extends Entity {
	constructor(cx: number, cy: number) {
		super();
		this.w = 8;
		this.h = 8;
		this.x = cx - 4;
		this.y = cy - 4;
		this.layer = 0;
	}
	update(): void {
		this.t++;
	}
	touch(w: World): void {
		this.dead = true;
		w.addScore(50, this.cx, this.y);
		w.sparkle(this.cx, this.cy, 4);
		se.star();
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			items().starBit,
			this.cx,
			this.cy + Math.round(Math.sin(this.t * 0.1)),
		);
	}
}

export class Apple extends Entity {
	constructor(cx: number, bottom: number) {
		super();
		this.w = 12;
		this.h = 12;
		this.x = cx - 6;
		this.y = bottom - 12;
	}
	update(): void {
		this.t++;
	}
	touch(w: World): void {
		this.dead = true;
		w.player.heal(w, 2);
		w.sparkle(this.cx, this.cy, 6);
		// 近くの なかまにも おすそわけ
		const h = w.helper;
		if (h && Math.hypot(h.cx - this.cx, h.cy - this.cy) < 96) h.heal(w, 2);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			items().apple,
			this.cx,
			this.bottom - (Math.floor(this.t / 20) % 2),
		);
	}
}

/** すてた／落とした 能力の 星。はねまわって、しばらくで 消える。すいこむと また 使える */
export class AbilityStar extends Entity {
	constructor(cx: number, cy: number, ab: Ability, dir: number) {
		super();
		this.w = 12;
		this.h = 12;
		this.x = cx - 6;
		this.y = cy - 6;
		this.ability = ab;
		this.vx = dir * 1.3;
		this.vy = -3;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.inhalable = this.t > 24;
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + 0.16, 3);
		const r = w.moveBody(this);
		if (r.wallX) this.vx = -this.vx || 1;
		if (this.onGround) this.vy = -3.2;
		if (this.t > 480) {
			this.dead = true;
			w.poof(this.cx, this.cy);
		}
		this.fallOut(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 360 && this.t % 8 < 4) return;
		drawSprite(c, items().abilityStar[this.ability], this.cx, this.cy);
	}
}

/** すいこまれて 飛んでいる ほしブロック */
export class FlyingBlock extends Entity {
	constructor(x: number, y: number) {
		super();
		this.x = x + 1;
		this.y = y + 1;
		this.w = 14;
		this.h = 14;
		this.inhalable = true;
		this.pulledT = 3;
	}
	update(w: World): void {
		this.t++;
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		w.moveBody(this);
		if (this.onGround || this.t > 200) {
			this.dead = true;
			w.debris(this.cx, this.cy, "#ffd98a", 6);
			se.block();
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		c.drawImage(
			tileImg("star"),
			Math.round(this.x - 1),
			Math.round(this.y - 1),
		);
	}
}

export class Door extends Entity {
	constructor(cx: number, bottom: number) {
		super();
		this.w = 16;
		this.h = 28;
		this.x = cx - 8;
		this.y = bottom - 28;
		this.layer = 0;
	}
	update(): void {
		this.t++;
	}
	touch(w: World): void {
		w.nearDoor = this;
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(c, items().door, this.cx, this.bottom);
	}
}

/** 中間の 旗：とおると そこから やりなおせる */
export class Flag extends Entity {
	constructor(
		cx: number,
		bottom: number,
		public on: boolean,
	) {
		super();
		this.w = 12;
		this.h = 30;
		this.x = cx - 6;
		this.y = bottom - 30;
		this.layer = 0;
	}
	update(w: World): void {
		this.t++;
		if (!this.on && w.player.cx > this.cx) {
			this.on = true;
			w.setCheckpoint(this.cx, this.bottom);
			w.sparkle(this.cx + 4, this.y + 6, 6);
			se.flag();
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(c, items().flag[this.on ? 1 : 0], this.cx - 1, this.bottom);
	}
}

/** ボスを たおすと 出る ゴールの 星 */
export class GoalStar extends Entity {
	private y0: number;
	constructor(cx: number, cy: number) {
		super();
		this.w = 22;
		this.h = 22;
		this.x = cx - 11;
		this.y = cy - 11 - 80;
		this.y0 = cy - 11;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		if (this.y < this.y0) this.y += 1.2;
		else this.y = this.y0 + Math.sin(this.t * 0.08) * 3;
		if (this.t % 10 === 0)
			w.sparkle(
				this.cx + (Math.random() - 0.5) * 24,
				this.cy + (Math.random() - 0.5) * 24,
				1,
			);
	}
	touch(w: World): void {
		if (this.y < this.y0 - 20) return;
		this.dead = true;
		w.stageClear();
	}
	draw(c: CanvasRenderingContext2D): void {
		const g = items().goal;
		drawSprite(c, g[Math.floor(this.t / 6) % g.length], this.cx, this.cy);
	}
}

// ───────────────── プレイヤーの 攻撃 ─────────────────

/** 敵に 当てる。当たった 敵の 配列を 返す */
const strike = (
	w: World,
	self: Entity,
	dmg: number,
	once?: Set<Entity>,
): Entity[] => {
	const hit: Entity[] = [];
	for (const e of w.entities) {
		if (!e.enemy || e.dead || e === self || !overlap(self, e)) continue;
		if (once?.has(e)) continue;
		once?.add(e);
		if (e.hurt(w, dmg, self.cx) || e.blocksShots) hit.push(e);
	}
	return hit;
};

/** マスに 当たったか。ほしブロックなら こわす（breaks のとき） */
const hitTile = (w: World, e: Entity, breaks: boolean): boolean => {
	const xs = [e.x + 1, e.x + e.w - 1];
	const ys = [e.y + 1, e.y + e.h - 1];
	let hit = false;
	for (const x of xs)
		for (const y of ys) {
			const tx = Math.floor(x / T);
			const ty = Math.floor(y / T);
			if (!w.level.solid(tx, ty)) continue;
			hit = true;
			if (breaks && w.level.get(tx, ty) === TILE.STAR) w.breakTile(tx, ty);
		}
	return hit;
};

/** はきだした 星。2ひき 以上 すいこんでいたら 大きな 星（つらぬく） */
export class StarShot extends Entity {
	constructor(
		x: number,
		cy: number,
		dir: number,
		readonly big: boolean,
	) {
		super();
		this.w = big ? 16 : 10;
		this.h = big ? 16 : 10;
		this.x = dir > 0 ? x : x - this.w;
		this.y = cy - this.h / 2;
		this.vx = dir * 4.6;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		if (this.t % 3 === 0)
			w.sparkle(this.cx - Math.sign(this.vx) * 6, this.cy, 1);
		const hit = strike(w, this, this.big ? 5 : 3);
		if (hit.length && (!this.big || hit.some((e) => e.blocksShots)))
			this.pop(w);
		else if (hitTile(w, this, true)) this.pop(w);
		else if (this.t > 80) this.pop(w);
	}
	private pop(w: World): void {
		this.dead = true;
		w.poof(this.cx, this.cy);
	}
	draw(c: CanvasRenderingContext2D): void {
		const it = items();
		drawSprite(
			c,
			this.big ? it.bigShot : it.shot,
			this.cx,
			this.cy,
			Math.floor(this.t / 4) % 2 === 1,
		);
	}
}

/** ふくらみを はきだした 空気の 玉 */
export class AirPuff extends Entity {
	constructor(x: number, cy: number, dir: number) {
		super();
		this.w = 10;
		this.h = 9;
		this.x = dir > 0 ? x : x - this.w;
		this.y = cy - 4;
		this.vx = dir * 3.4;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.vx *= 0.9;
		if (strike(w, this, 1).length || hitTile(w, this, false) || this.t > 20)
			this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 14 && this.t % 2) return;
		drawSprite(c, items().puff, this.cx, this.cy, this.vx < 0);
	}
}

/** ほのおの 粒 */
export class Flame extends Entity {
	constructor(x: number, cy: number, dir: number, baseVx: number) {
		super();
		this.w = 7;
		this.h = 7;
		this.x = x - 3.5;
		this.y = cy - 3.5 + (Math.random() - 0.5) * 3;
		this.vx = dir * (2.6 + Math.random() * 0.8) + baseVx * 0.5;
		this.vy = (Math.random() - 0.5) * 0.6 - 0.1;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		this.vy -= 0.02;
		strike(w, this, 1);
		if (hitTile(w, this, true) || this.t > 18) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = items().flame;
		drawSprite(c, f[this.t < 7 ? 0 : this.t < 13 ? 1 : 2], this.cx, this.cy);
	}
}

/** ブーメラン：前へ 飛んで、もどってくる。とちゅうの 敵を みんな 切る */
export class Boomerang extends Entity {
	private hitOnce = new Set<Entity>();
	private ax: number;
	constructor(
		private owner: {
			cx: number;
			cy: number;
			x: number;
			y: number;
			w: number;
			h: number;
		},
		dir: number,
	) {
		super();
		this.w = 12;
		this.h = 12;
		this.x = owner.cx - 6 + dir * 8;
		this.y = owner.cy - 7;
		this.vx = dir * 4.4;
		this.ax = -dir * 0.17;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.vx += this.ax;
		const back = Math.sign(this.vx) === Math.sign(this.ax);
		if (back) {
			const dy = this.owner.cy - this.cy;
			this.vy = Math.max(-2.2, Math.min(2.2, this.vy + Math.sign(dy) * 0.15));
			if (Math.abs(dy) < 3) this.vy *= 0.8;
		}
		this.x += this.vx;
		this.y += this.vy;
		if (this.t % 8 === 0) se.cutter();
		strike(w, this, 2, this.hitOnce);
		hitTile(w, this, true);
		if ((back && overlap(this, this.owner)) || this.t > 150) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const b = items().boomerang;
		drawSprite(c, b[Math.floor(this.t / 3) % 4], this.cx, this.cy);
	}
}

/** でんきの ぎざぎざ（ドットの 線） */
export const drawZaps = (
	c: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	r: number,
	t: number,
): void => {
	const n = 6;
	for (let i = 0; i < n; i++) {
		const a = (i / n) * Math.PI * 2 + t * 0.3 + Math.sin(t * 1.7 + i) * 0.4;
		let x = cx + Math.cos(a) * 5;
		let y = cy + Math.sin(a) * 5;
		c.fillStyle = (t + i) % 3 === 0 ? "#ffffff" : "#ffe14d";
		for (let k = 0; k < 4; k++) {
			const nx =
				cx +
				Math.cos(a + (k % 2 ? 0.35 : -0.35)) * (5 + ((k + 1) * (r - 5)) / 4);
			const ny =
				cy +
				Math.sin(a + (k % 2 ? 0.35 : -0.35)) * (5 + ((k + 1) * (r - 5)) / 4);
			pixLine(c, x, y, nx, ny);
			x = nx;
			y = ny;
		}
	}
};

const pixLine = (
	c: CanvasRenderingContext2D,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
) => {
	const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
	for (let i = 0; i <= n; i++)
		c.fillRect(
			Math.round(x0 + ((x1 - x0) * i) / n),
			Math.round(y0 + ((y1 - y0) * i) / n),
			1,
			1,
		);
};
