// ステージの 上の もの：敵・ボス・道具・しかけ・プレイヤーの 弾。
// 座標は 世界の px（x, y は 左上）。描くときは World が カメラぶん ずらして くれる。

import { drawSprite } from "../shared/pixel";
import { enemySprite, items, TILE, tileImg } from "./art";
import { type Ability, GRAVITY, MAX_FALL, T } from "./consts";
import type { Level } from "./level";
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
	/** なかまが ねらう 敵（スイッチや つららは ねらわない） */
	foe = false;
	/** すいこめる */
	inhalable = false;
	/** こおりの いきで こおる */
	freezable = false;
	/** すいこんで のみこむと もらえる 能力 */
	ability: Ability = "none";
	/** さわると プレイヤーが いたい */
	harmful = false;
	/** 当たると 2 へる（ボスの 体と ボスが 出した もの。中ボスは のぞく） */
	heavy = false;
	/** プレイヤーに ぶつかると いっしょに こわれる（ふつうの 敵） */
	breaksOnTouch = false;
	/** 弾が つきぬけない（ボス） */
	blocksShots = false;
	/** 敵の とびどうぐ（パラソルの たてで はじける） */
	shot = false;
	/** 上に 乗れる 動く 床。dx・dy は この フレームで 動いた ぶん */
	platform = false;
	dx = 0;
	dy = 0;
	/** 乗っている 動く 床 */
	ride: Entity | null = null;
	hp = 1;
	invT = 0;
	/** すいこまれ中（数フレーム 残る）。この あいだは 自分で 動かない */
	pulledT = 0;
	/** 0＝奥（扉・旗）、1＝ふつう、2＝手前（弾） */
	layer = 1;
	/** 倒した ときの 点 */
	points = 100;
	/** 黒い 光に とりつかれている（むらさきに 光り、すこし はやい。1回 当てると 光が にげて ふつうに もどる） */
	possessed = false;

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
		// とりつかれて いたら、さいしょの 1回は 黒い 光を おいだすだけ
		if (this.possessed) {
			w.purify(this);
			this.invT = 24;
			this.vy = -2;
			se.hit();
			return true;
		}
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

export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
}

export const overlap = (a: Box, b: Box): boolean =>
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
		this.foe = true;
		this.inhalable = true;
		this.freezable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
	}

	/** 歩く 敵：がけと かべで 折りかえす */
	protected walk(w: World, speed: number): void {
		if (this.onGround) {
			const ahead = this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
			if (!w.level.standableAt(ahead, this.bottom + 2)) this.dir *= -1;
		}
		this.vx = this.dir * speed;
		this.fall(w);
	}

	protected fall(w: World, g = GRAVITY): void {
		this.vy = Math.min(this.vy + g, MAX_FALL);
		if (w.moveBody(this).wallX) this.dir *= -1;
		this.fallOut(w);
	}

	protected facing(w: World): number {
		return w.player.cx < this.cx ? -1 : 1;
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
		this.walk(w, 0.45);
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
			this.dir = this.facing(w);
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
			if (this.pt > 110) {
				this.phase = "charge";
				this.pt = 0;
			}
			this.walk(w, 0.3);
			return;
		}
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
		this.fall(w);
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

/** ユキマル：近づくと つめたい いきを はく。のみこむと こおり */
export class Yuki extends Enemy {
	private blowing = false;
	private pt = 0;
	private cool = 60;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "ice";
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.cool > 0) this.cool--;
		const p = w.player;
		if (!this.blowing) {
			const dx = p.cx - this.cx;
			if (
				this.cool === 0 &&
				Math.abs(dx) < 60 &&
				Math.abs(p.cy - this.cy) < 20 &&
				w.onScreen(this)
			) {
				this.blowing = true;
				this.pt = 0;
				this.dir = Math.sign(dx) || this.dir;
			}
			this.walk(w, 0.35);
			return;
		}
		this.vx = 0;
		if (this.pt > 14 && this.pt % 6 === 0) {
			w.add(
				new ColdPuff(
					this.dir > 0 ? this.x + this.w : this.x,
					this.cy + 1,
					this.dir,
				),
			);
			if (this.pt % 18 === 0) se.coldPuff();
		}
		if (this.pt > 50) {
			this.blowing = false;
			this.cool = 110;
		}
		this.fall(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = this.blowing && this.pt > 8 ? 2 : Math.floor(this.t / 10) % 2;
		drawSprite(c, enemySprite("yuki", f), this.cx, this.bottom, this.dir < 0);
	}
}

/** ゴロ：近づくと とびあがって いしに なり、ずしんと おちる。のみこむと いし */
export class Goro extends Enemy {
	private st: "walk" | "jump" | "rock" = "walk";
	private pt = 0;
	private cool = 60;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "stone";
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.cool > 0) this.cool--;
		const p = w.player;
		const walking = this.st === "walk";
		this.inhalable = walking;
		this.freezable = walking;
		if (this.st === "walk") {
			const dx = p.cx - this.cx;
			if (
				this.cool === 0 &&
				Math.abs(dx) < 48 &&
				p.cy < this.cy + 8 &&
				w.onScreen(this)
			) {
				this.st = "jump";
				this.pt = 0;
				this.vy = -3.8;
				this.dir = Math.sign(dx) || this.dir;
				this.vx = this.dir * 0.9;
			} else this.walk(w, 0.3);
			return;
		}
		if (this.st === "jump") {
			this.vy = Math.min(this.vy + (this.vy > 0 ? 0.5 : GRAVITY), 6);
			const r = w.moveBody(this);
			if (r.wallX) this.vx = 0;
			if (this.onGround) {
				this.st = "rock";
				this.pt = 0;
				this.vx = 0;
				if (w.onScreen(this)) {
					w.shake(6, 1);
					se.thud();
				}
				w.dust(this.cx, this.bottom);
			}
			this.fallOut(w);
			return;
		}
		// いし：しばらく うごかない（攻撃も 効かない）
		this.vx = 0;
		if (this.pt > 70) {
			this.st = "walk";
			this.cool = 120;
		}
		this.fall(w);
	}
	hurt(w: World, dmg: number, fromX: number): boolean {
		if (this.st !== "walk") {
			if (this.invT === 0) {
				se.block();
				this.invT = 10;
			}
			return false;
		}
		return super.hurt(w, dmg, fromX);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f =
			this.st === "walk"
				? Math.floor(this.t / 10) % 2
				: this.st === "jump" && this.vy < 0
					? 0
					: 2;
		drawSprite(c, enemySprite("goro", f), this.cx, this.bottom, this.dir < 0);
	}
}

/** カサッコ：かさで ふわふわ 下りてきて、地面では 歩く。のみこむと パラソル */
export class Kasa extends Enemy {
	private floating = true;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 12);
		this.ability = "parasol";
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		if (this.floating) {
			this.vx = Math.cos(this.t * 0.04) * 0.6;
			this.vy = 0.45;
			this.dir = this.vx < 0 ? -1 : 1;
			w.moveBody(this);
			if (this.onGround) this.floating = false;
			this.fallOut(w);
			return;
		}
		this.walk(w, 0.4);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("kasa", Math.floor(this.t / (this.floating ? 16 : 10)) % 2),
			this.cx,
			this.bottom,
			this.dir < 0,
		);
	}
}

/** トンテン：近づくと 木づちを ふりおろす。のみこむと ハンマー */
export class Tonten extends Enemy {
	private st: "walk" | "wind" | "swing" = "walk";
	private pt = 0;
	private cool = 40;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "hammer";
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.cool > 0) this.cool--;
		const p = w.player;
		if (this.st === "walk") {
			const dx = p.cx - this.cx;
			if (
				this.cool === 0 &&
				Math.abs(dx) < 36 &&
				Math.abs(p.cy - this.cy) < 18 &&
				Math.sign(dx) === this.dir
			) {
				this.st = "wind";
				this.pt = 0;
			}
			this.walk(w, 0.4);
			return;
		}
		this.vx = 0;
		if (this.st === "wind" && this.pt > 24) {
			this.st = "swing";
			this.pt = 0;
			if (w.onScreen(this)) se.thud();
		} else if (this.st === "swing") {
			if (this.pt < 12) {
				const box = {
					x: this.dir > 0 ? this.x + this.w - 2 : this.x - 14,
					y: this.y - 2,
					w: 16,
					h: this.h + 2,
				};
				if (overlap(box, p.hitbox())) p.hurt(w, this.cx);
				const h = w.helper;
				if (h && overlap(box, h)) h.damage(w, this.cx);
			} else {
				this.st = "walk";
				this.cool = 80;
			}
		}
		this.fall(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f =
			this.st === "wind"
				? 2
				: this.st === "swing"
					? 3
					: Math.floor(this.t / 10) % 2;
		drawSprite(c, enemySprite("tonten", f), this.cx, this.bottom, this.dir < 0);
	}
}

/** プクリ：水の 中を およぐ 魚。水が ひくと ぴちぴち はねるだけ */
export class Fish extends Enemy {
	private flop = false;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 2, 13, 10);
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		const wy = w.waterY;
		const inWater = wy !== null && this.cy > wy + 3;
		if (inWater && wy !== null) {
			this.flop = false;
			const p = w.player;
			const near =
				p.cy > wy &&
				Math.abs(p.cx - this.cx) < 72 &&
				Math.abs(p.cy - this.cy) < 32;
			let tvx = this.dir * 0.6;
			let tvy = Math.sin(this.t * 0.05) * 0.3;
			if (near) {
				this.dir = p.cx < this.cx ? -1 : 1;
				tvx = this.dir * 1.05;
				tvy = Math.sign(p.cy - this.cy) * 0.5;
			}
			if (this.cy < wy + 10) tvy = Math.max(tvy, 0.4);
			this.vx += (tvx - this.vx) * 0.08;
			this.vy += (tvy - this.vy) * 0.08;
			if (w.moveBody(this).wallX) this.dir *= -1;
		} else {
			// 水が ひいた：ぴちぴち
			this.flop = true;
			this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
			if (this.onGround) {
				this.vx *= 0.8;
				if (this.t % 40 === 0) {
					this.vy = -2.2;
					this.dir = Math.random() < 0.5 ? -1 : 1;
					this.vx = this.dir * 0.5;
				}
			}
			w.moveBody(this);
		}
		this.fallOut(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("fish", this.flop ? 2 : Math.floor(this.t / 8) % 2),
			this.cx,
			this.bottom + 3,
			this.dir < 0,
		);
	}
}

/** ハサミン：よこ歩きして、ときどき 立ちどまる かに */
export class Crab extends Enemy {
	private pt = 0;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 14, 10);
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt = (this.pt + 1) % 160;
		this.walk(w, this.pt < 120 ? 0.6 : 0);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			enemySprite("crab", this.pt < 120 ? Math.floor(this.t / 6) % 2 : 0),
			this.cx,
			this.bottom + 1,
		);
	}
}

// ───────────── 剣・斧・ふしぎな いきもの ─────────────

/** ナイトン：まるい よろいの 小さな 騎士。近づくと 剣を ふりかぶって 切る。のみこむと 剣 */
export class Knight extends Enemy {
	private st: "walk" | "raise" | "slash" = "walk";
	private pt = 0;
	private cool = 30;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "sword";
		this.points = 200;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.cool > 0) this.cool--;
		const p = w.player;
		if (this.st === "walk") {
			const dx = p.cx - this.cx;
			if (
				this.cool === 0 &&
				Math.abs(dx) < 40 &&
				Math.abs(p.cy - this.cy) < 18
			) {
				this.dir = Math.sign(dx) || this.dir;
				this.st = "raise";
				this.pt = 0;
			}
			this.walk(w, 0.5);
			return;
		}
		this.vx = 0;
		if (this.st === "raise" && this.pt > 18) {
			this.st = "slash";
			this.pt = 0;
			if (w.onScreen(this)) se.slash();
		} else if (this.st === "slash") {
			// ふみこんで 切る
			if (this.pt < 6) this.vx = this.dir * 1.2;
			if (this.pt < 10)
				hurtFriends(
					w,
					{
						x: this.dir > 0 ? this.x + this.w - 2 : this.x - 14,
						y: this.y - 2,
						w: 16,
						h: this.h + 2,
					},
					this.cx,
				);
			else {
				this.st = "walk";
				this.cool = 70;
			}
		}
		this.fall(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f =
			this.st === "raise"
				? 2
				: this.st === "slash"
					? 3
					: Math.floor(this.t / 8) % 2;
		const dx =
			this.st === "raise" && this.pt > 10 ? (this.pt % 4 < 2 ? -1 : 1) : 0;
		drawSprite(
			c,
			enemySprite("knight", f),
			this.cx + dx,
			this.bottom,
			this.dir < 0,
		);
	}
}

/** キコリス：おのを かついだ りす。見つけると おのを 弧を えがいて なげる。のみこむと 斧 */
export class Kikoris extends Enemy {
	private st: "walk" | "wind" | "empty" = "walk";
	private pt = 0;
	private cool = 50;
	private axe: EnemyAxe | null = null;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 12, 11);
		this.ability = "axe";
		this.points = 200;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.cool > 0) this.cool--;
		const p = w.player;
		const dx = p.cx - this.cx;
		if (this.st === "walk") {
			if (
				this.cool === 0 &&
				Math.abs(dx) < 120 &&
				Math.abs(p.cy - this.cy) < 48 &&
				w.onScreen(this)
			) {
				this.dir = Math.sign(dx) || this.dir;
				this.st = "wind";
				this.pt = 0;
			}
			this.walk(w, 0.35);
			return;
		}
		this.vx = 0;
		if (this.st === "wind" && this.pt > 24) {
			this.axe = new EnemyAxe(
				this.cx + this.dir * 6,
				this.y,
				this.dir,
				Math.abs(dx),
			);
			w.add(this.axe);
			this.st = "empty";
			this.pt = 0;
			se.whoosh();
		} else if (this.st === "empty" && (this.axe?.dead || this.pt > 110)) {
			// おのが もどってくるまで まつ（あたらしい おのを とりだす）
			this.axe = null;
			this.st = "walk";
			this.cool = 90;
		}
		this.fall(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f =
			this.st === "wind"
				? 2
				: this.st === "empty"
					? 3
					: Math.floor(this.t / 10) % 2;
		drawSprite(c, enemySprite("kikori", f), this.cx, this.bottom, this.dir < 0);
	}
}

/** キコリスの おの：弧を えがいて とぶ（すいこめる・こうげきで はじける） */
export class EnemyAxe extends Entity {
	constructor(cx: number, cy: number, dir: number, dist: number) {
		super();
		this.w = 10;
		this.h = 10;
		this.x = cx - 5;
		this.y = cy - 5;
		// とどく きょりに あわせて なげる つよさを かえる（だいたい 44 フレームで 着地）
		this.vx = dir * Math.max(1.2, Math.min(2.6, dist / 44));
		this.vy = -3.6;
		this.enemy = true;
		this.inhalable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.shot = true;
		this.points = 0;
		this.layer = 2;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + 0.16, 4);
		this.x += this.vx;
		this.y += this.vy;
		if (this.t % 10 === 0 && w.onScreen(this)) se.axeSpin();
		if (
			w.level.solid(Math.floor(this.cx / T), Math.floor(this.cy / T)) ||
			this.t > 160
		)
			this.die(w);
		this.fallOut(w);
	}
	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#c9d3e3", 4);
	}
	draw(c: CanvasRenderingContext2D): void {
		const a = items().axeSpin;
		drawSprite(c, a[Math.floor(this.t / 3) % 4], this.cx, this.cy, this.vx < 0);
	}
}

/** ドラコロ：ちいさな ドラゴン。ふわふわ 飛び、ときどき 小さな 火の玉を はく。のみこむと ドラゴン */
export class Drako extends Enemy {
	private readonly x0: number;
	private y0: number;
	private pt = 40;
	private mouth = 0;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 4, 14, 11);
		this.ability = "dragon";
		this.points = 200;
		this.x0 = this.x;
		this.y0 = this.y;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) {
			this.y0 = this.y;
			return;
		}
		const p = w.player;
		this.dir = this.facing(w);
		// プレイヤーの ほうへ 少し よる（もとの 場所から 48px まで）
		const tx = Math.max(
			this.x0 - 48,
			Math.min(this.x0 + 48, p.cx - this.w / 2),
		);
		this.x += Math.max(-0.4, Math.min(0.4, (tx - this.x) * 0.01));
		this.y = this.y0 + Math.sin(this.t * 0.07) * 6;
		if (this.mouth > 0) {
			this.mouth--;
			if (this.mouth === 8) {
				const vy = Math.max(-0.8, Math.min(0.8, (p.cy - this.cy) / 70));
				w.add(
					new EnemyFire(
						this.dir > 0 ? this.x + this.w : this.x,
						this.cy + 1,
						this.dir,
						vy,
					),
				);
				se.ember();
			}
		} else if (
			++this.pt > 120 &&
			w.onScreen(this) &&
			Math.abs(p.cy - this.cy) < 64
		) {
			this.pt = 0;
			this.mouth = 18;
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = this.mouth > 0 ? 2 : Math.floor(this.t / 7) % 2;
		drawSprite(
			c,
			enemySprite("drako", f),
			this.cx,
			this.bottom + 4,
			this.dir < 0,
		);
	}
}

/** ドラコロの 小さな 火の玉（こうげきで けせる） */
export class EnemyFire extends Entity {
	constructor(x: number, cy: number, dir: number, vy: number) {
		super();
		this.w = 7;
		this.h = 7;
		this.x = x - 3.5;
		this.y = cy - 3.5;
		this.vx = dir * 1.9;
		this.vy = vy;
		this.enemy = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.shot = true;
		this.points = 0;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		if (this.t % 5 === 0) w.ember(this.cx, this.cy);
		if (
			w.level.solid(Math.floor(this.cx / T), Math.floor(this.cy / T)) ||
			this.t > 110
		)
			this.die(w);
	}
	die(w: World): void {
		this.dead = true;
		w.ember(this.cx, this.cy);
		w.ember(this.cx, this.cy);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(c, items().ember, this.cx, this.cy, this.t % 6 < 3);
	}
}

/** マジョリン：ほうきに のった 見習い 魔女。波を えがいて 飛び、きらきらを まく。のみこむと 魔女 */
export class Majo extends Enemy {
	private readonly x0: number;
	private y0: number;
	private pt = 30;
	private cast = 0;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 4, 14, 12);
		this.ability = "witch";
		this.points = 200;
		this.x0 = this.x;
		this.y0 = this.y;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) {
			this.y0 = this.y;
			return;
		}
		if (this.cast > 0) {
			this.cast--;
			if (this.cast === 10) {
				// プレイヤーへ むけて 3つ ばらまく
				const p = w.player;
				const a = Math.atan2(p.cy - this.cy, p.cx - this.cx);
				for (const d of [-0.4, 0, 0.4])
					w.add(
						new Twinkle(
							this.cx,
							this.cy,
							Math.cos(a + d) * 1.2,
							Math.sin(a + d) * 1.2,
						),
					);
				se.magic();
			}
		} else {
			this.x += this.dir * 0.8;
			if (Math.abs(this.x - this.x0) > 90) this.dir = this.x > this.x0 ? -1 : 1;
			if (++this.pt > 110 && w.onScreen(this)) {
				this.pt = 0;
				this.cast = 22;
			}
		}
		this.y = this.y0 + Math.sin(this.t * 0.05) * 16;
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = this.cast > 0 ? 2 : Math.floor(this.t / 6) % 2;
		drawSprite(
			c,
			enemySprite("majo", f),
			this.cx,
			this.bottom + 4,
			this.dir < 0,
		);
	}
}

/** マジョリンの きらきら（ゆっくり とぶ・こうげきで けせる） */
export class Twinkle extends Entity {
	constructor(cx: number, cy: number, vx: number, vy: number) {
		super();
		this.w = 7;
		this.h = 7;
		this.x = cx - 3.5;
		this.y = cy - 3.5;
		this.vx = vx;
		this.vy = vy;
		this.enemy = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.shot = true;
		this.points = 0;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		if (
			w.level.solid(Math.floor(this.cx / T), Math.floor(this.cy / T)) ||
			this.t > 120
		)
			this.die(w);
	}
	die(w: World): void {
		this.dead = true;
		w.sparkle(this.cx, this.cy, 1);
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 100 && this.t % 4 < 2) return;
		drawSprite(c, items().twinkle, this.cx, this.cy, this.t % 8 < 4);
	}
}

/** ユニポコ：ユニコーンの 子ども。ポムを 見つけると 足で 地面を かいて とっしん。のみこむと ユニコーン */
export class Pony extends Enemy {
	private st: "walk" | "paw" | "charge" | "rest" = "walk";
	private pt = 0;
	private cool = 40;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 14, 11);
		this.ability = "unicorn";
		this.points = 200;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		if (this.cool > 0) this.cool--;
		const p = w.player;
		switch (this.st) {
			case "walk": {
				const dx = p.cx - this.cx;
				if (
					this.cool === 0 &&
					Math.abs(p.cy - this.cy) < 16 &&
					Math.abs(dx) < 120 &&
					Math.sign(dx) === this.dir &&
					w.onScreen(this)
				) {
					this.st = "paw";
					this.pt = 0;
					se.neigh();
				}
				this.walk(w, 0.45);
				return;
			}
			case "paw":
				this.vx = 0;
				if (this.pt % 8 === 0) w.dust(this.cx - this.dir * 5, this.bottom);
				if (this.pt > 30) {
					this.st = "charge";
					this.pt = 0;
				}
				break;
			case "charge": {
				this.vx = this.dir * 2.8;
				if (this.pt % 6 === 0) w.dust(this.cx - this.dir * 6, this.bottom);
				const ahead = this.dir > 0 ? this.x + this.w + 2 : this.x - 2;
				const edge =
					this.onGround && !w.level.standableAt(ahead, this.bottom + 2);
				this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
				const r = w.moveBody(this);
				if (r.wallX && w.onScreen(this)) {
					w.shake(6, 1);
					se.thud();
				}
				if (r.wallX || edge || this.pt > 80) {
					this.st = "rest";
					this.pt = 0;
					this.vx = r.wallX ? -this.dir * 1 : 0;
				}
				this.fallOut(w);
				return;
			}
			case "rest":
				this.vx *= 0.85;
				if (this.pt > 50) {
					this.st = "walk";
					this.cool = 60;
				}
				break;
		}
		this.fall(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f =
			this.st === "paw"
				? 2
				: this.st === "charge"
					? 3 - (Math.floor(this.t / 4) % 2)
					: Math.floor(this.t / (this.st === "rest" ? 20 : 8)) % 2;
		drawSprite(c, enemySprite("pony", f), this.cx, this.bottom, this.dir < 0);
	}
}

/** ガーゴ：いせきの 石像。そばを とおると 目を さまして とびかかり、また 石に もどる */
export class Gargoyle extends Enemy {
	private st: "stone" | "wake" | "swoop" | "back" = "stone";
	private pt = 0;
	private cool = 0;
	private readonly hx: number;
	private readonly hy: number;
	constructor(cx: number, bottom: number) {
		super(cx, bottom, 14, 12);
		this.hp = 2;
		this.points = 300;
		this.hx = this.x;
		this.hy = this.y;
		this.sleep(true);
	}
	/** 石の あいだは かざり（さわっても いたくない・すいこめない） */
	private sleep(on: boolean): void {
		this.harmful = !on;
		this.inhalable = !on;
		this.freezable = !on;
		this.foe = !on;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		const p = w.player;
		switch (this.st) {
			case "stone":
				if (this.cool > 0) this.cool--;
				else if (
					Math.abs(p.cx - this.cx) < 52 &&
					Math.abs(p.cy - this.cy) < 80 &&
					w.onScreen(this)
				) {
					this.st = "wake";
					this.pt = 0;
					this.sleep(false);
					this.dir = this.facing(w);
					se.grind();
				}
				return;
			case "wake":
				this.y = this.hy - Math.min(8, this.pt * 0.4);
				if (this.pt > 26) {
					// ねらいを きめて まっすぐ とびかかる
					const dx = p.cx - this.cx;
					const dy = p.cy - this.cy;
					const d = Math.max(1, Math.hypot(dx, dy));
					this.vx = (dx / d) * 2.6;
					this.vy = (dy / d) * 2.6;
					this.dir = Math.sign(dx) || this.dir;
					this.st = "swoop";
					this.pt = 0;
					se.swoop();
				}
				return;
			case "swoop":
				this.x += this.vx;
				this.y += this.vy;
				if (
					this.pt > 64 ||
					w.level.solid(
						Math.floor(this.cx / T),
						Math.floor((this.bottom - 2) / T),
					)
				) {
					this.st = "back";
					this.pt = 0;
				}
				return;
			case "back": {
				const dx = this.hx - this.x;
				const dy = this.hy - this.y;
				const d = Math.hypot(dx, dy);
				if (d < 1.6) {
					this.x = this.hx;
					this.y = this.hy;
					this.st = "stone";
					this.cool = 120;
					this.sleep(true);
					w.dust(this.cx, this.bottom);
					return;
				}
				this.x += (dx / d) * 1.4;
				this.y += (dy / d) * 1.4;
				this.dir = Math.sign(dx) || this.dir;
				return;
			}
		}
	}
	hurt(w: World, dmg: number, fromX: number): boolean {
		if (this.st === "stone") {
			if (this.invT === 0) {
				se.block();
				this.invT = 10;
			}
			return false;
		}
		return super.hurt(w, dmg, fromX);
	}
	draw(c: CanvasRenderingContext2D): void {
		let f = 0;
		let dx = 0;
		if (this.st === "wake") {
			f = this.pt < 12 ? 0 : 1 + (Math.floor(this.t / 4) % 2);
			dx = this.pt < 12 ? (this.pt % 4 < 2 ? -1 : 1) : 0;
		} else if (this.st !== "stone") f = 1 + (Math.floor(this.t / 5) % 2);
		drawSprite(
			c,
			enemySprite("gargo", f),
			this.cx + dx,
			this.bottom,
			this.dir < 0,
		);
	}
}

/** スミッコ：水に すむ 小さな たこ。ふわふわ およいで、すみの 玉を ふく（すみは すいこめる） */
export class Kraken extends Enemy {
	private pt = 60;
	private squirt = 0;
	private flop = false;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 2, 13, 12);
		this.points = 150;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		const wy = w.waterY;
		const p = w.player;
		if (wy !== null && this.cy > wy + 3) {
			this.flop = false;
			const near =
				p.cy > wy &&
				Math.abs(p.cx - this.cx) < 100 &&
				Math.abs(p.cy - this.cy) < 48;
			if (near) this.dir = p.cx < this.cx ? -1 : 1;
			// ふわっと 上がって ゆっくり しずむ
			const tvx = near ? this.dir * 0.35 : Math.sin(this.t * 0.02) * 0.3;
			if (this.t % 50 === 0) this.vy = -0.9;
			this.vy = Math.min(this.vy + 0.03, 0.4);
			if (this.cy < wy + 12) this.vy = Math.max(this.vy, 0.3);
			this.vx += (tvx - this.vx) * 0.06;
			if (this.squirt > 0) {
				this.squirt--;
				if (this.squirt === 7) {
					const a = Math.atan2(p.cy - this.cy, p.cx - this.cx);
					w.add(
						new InkBlob(this.cx, this.cy, Math.cos(a) * 1.6, Math.sin(a) * 1.6),
					);
					this.vx = -Math.cos(a) * 1.4;
					se.ink();
				}
			} else if (++this.pt > 120 && near && w.onScreen(this)) {
				this.pt = 0;
				this.squirt = 16;
			}
			if (w.moveBody(this).wallX) this.dir *= -1;
		} else {
			// 水が ない：ぴちぴち
			this.flop = true;
			this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
			if (this.onGround) {
				this.vx *= 0.8;
				if (this.t % 44 === 0) {
					this.vy = -2;
					this.vx = (Math.random() < 0.5 ? -1 : 1) * 0.5;
				}
			}
			w.moveBody(this);
		}
		this.fallOut(w);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = this.squirt > 0 || this.flop ? 2 : Math.floor(this.t / 12) % 2;
		drawSprite(
			c,
			enemySprite("tako", f),
			this.cx,
			this.bottom + 3,
			this.dir < 0,
		);
	}
}

/** スミッコの すみ：ゆっくり ただよう。すいこんで はきかえせる */
export class InkBlob extends Entity {
	constructor(cx: number, cy: number, vx: number, vy: number) {
		super();
		this.w = 9;
		this.h = 9;
		this.x = cx - 4.5;
		this.y = cy - 4.5;
		this.vx = vx;
		this.vy = vy;
		this.enemy = true;
		this.inhalable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.shot = true;
		this.points = 0;
		this.layer = 2;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.x += this.vx;
		this.y += this.vy;
		this.vx *= 0.985;
		this.vy *= 0.985;
		if (
			w.level.solid(Math.floor(this.cx / T), Math.floor(this.cy / T)) ||
			this.t > 130
		)
			this.die(w);
	}
	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#3a2a50", 4);
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 110 && this.t % 4 < 2) return;
		drawSprite(c, items().ink, this.cx, this.cy);
	}
}

/** グリピィ：グリフォンの ひな。高い ところを まわり、ねらいを さだめて ななめに まいおりる */
export class Gryph extends Enemy {
	private st: "circle" | "aim" | "swoop" | "climb" = "circle";
	private pt = 0;
	private cool = 60;
	private ang = 0;
	private readonly hx: number;
	private readonly hy: number;
	constructor(cx: number, bottom: number) {
		super(cx, bottom - 4, 14, 11);
		this.points = 250;
		this.hx = cx;
		this.hy = this.cy;
	}
	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.pt++;
		const p = w.player;
		switch (this.st) {
			case "circle": {
				this.ang += 0.03;
				const nx = this.hx + Math.cos(this.ang) * 28 - this.w / 2;
				this.dir = nx > this.x ? 1 : -1;
				this.x = nx;
				this.y = this.hy + Math.sin(this.ang) * 8 - this.h / 2;
				if (this.cool > 0) this.cool--;
				else if (
					Math.abs(p.cx - this.cx) < 110 &&
					p.cy > this.cy + 16 &&
					w.onScreen(this)
				) {
					this.st = "aim";
					this.pt = 0;
					se.chirp();
				}
				return;
			}
			case "aim":
				// その場で はばたいて ねらう（予告）
				this.dir = this.facing(w);
				this.y -= this.pt < 10 ? 0.4 : 0;
				if (this.pt > 30) {
					const dx = p.cx - this.cx;
					const dy = Math.max(16, p.cy - this.cy);
					// いつも ななめ（よこ 2.4・たては 1.2〜3.2）
					this.vx = (Math.sign(dx) || this.dir) * 2.4;
					this.vy = Math.max(
						1.2,
						Math.min(3.2, (dy / Math.max(16, Math.abs(dx))) * 2.4),
					);
					this.dir = Math.sign(this.vx);
					this.st = "swoop";
					this.pt = 0;
					se.swoop();
				}
				return;
			case "swoop":
				this.x += this.vx;
				this.y += this.vy;
				this.vy -= 0.035;
				if (
					this.pt > 70 ||
					this.vy < -1 ||
					w.level.solid(Math.floor(this.cx / T), Math.floor(this.bottom / T))
				) {
					this.st = "climb";
					this.pt = 0;
				}
				return;
			case "climb": {
				const tx = this.hx + Math.cos(this.ang) * 28 - this.w / 2;
				const ty = this.hy + Math.sin(this.ang) * 8 - this.h / 2;
				const dx = tx - this.x;
				const dy = ty - this.y;
				const d = Math.hypot(dx, dy);
				if (d < 2) {
					this.st = "circle";
					this.cool = 110;
					return;
				}
				this.x += (dx / d) * 1.5;
				this.y += (dy / d) * 1.5;
				this.dir = Math.sign(dx) || this.dir;
				return;
			}
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		const f =
			this.st === "swoop"
				? 2
				: Math.floor(this.t / (this.st === "aim" ? 3 : 7)) % 2;
		const blink = this.st === "aim" && this.pt % 8 < 2;
		if (blink) return;
		drawSprite(
			c,
			enemySprite("gryph", f),
			this.cx,
			this.bottom + 4,
			this.dir < 0,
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
		i: (x, b) => new Yuki(x, b),
		r: (x, b) => new Goro(x, b),
		p: (x, b) => new Kasa(x, b),
		h: (x, b) => new Tonten(x, b),
		n: (x, b) => new Fish(x, b),
		k: (x, b) => new Crab(x, b),
		j: (x, b) => new Knight(x, b),
		x: (x, b) => new Kikoris(x, b),
		d: (x, b) => new Drako(x, b),
		v: (x, b) => new Majo(x, b),
		e: (x, b) => new Pony(x, b),
		b: (x, b) => new Gargoyle(x, b),
		t: (x, b) => new Kraken(x, b),
		z: (x, b) => new Gryph(x, b),
	};

/** ユキマルの つめたい いき（プレイヤーに 当たると いたい） */
export class ColdPuff extends Entity {
	constructor(x: number, cy: number, dir: number) {
		super();
		this.w = 8;
		this.h = 8;
		this.x = x - 4;
		this.y = cy - 4;
		this.vx = dir * 1.7;
		this.vy = (Math.random() - 0.5) * 0.4;
		this.harmful = true;
		this.shot = true;
		this.layer = 2;
		this.points = 0;
	}
	update(): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		this.vx *= 0.96;
		if (this.t > 30) this.dead = true;
	}
	die(): void {
		this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = items().cold;
		drawSprite(c, f[this.t < 18 ? 0 : 1], this.cx, this.cy);
	}
}

// ───────────────── ボスの 石（ゴロンガは bosses.ts） ─────────────────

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
		this.foe = true;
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

/** ひみつの たね（ステージに 3つ）。前に とった ものは うすく 見える */
export class Seed extends Entity {
	constructor(
		cx: number,
		cy: number,
		readonly key: string,
		readonly ghost: boolean,
	) {
		super();
		this.w = 12;
		this.h = 14;
		this.x = cx - 6;
		this.y = cy - 7;
		this.layer = 0;
	}
	update(w: World): void {
		this.t++;
		if (!this.ghost && this.t % 24 === 0)
			w.sparkle(this.cx + (Math.random() - 0.5) * 14, this.cy - 4, 1);
	}
	touch(w: World): void {
		this.dead = true;
		w.gotSeed(this);
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.ghost) c.globalAlpha = 0.45;
		drawSprite(
			c,
			items().seed,
			this.cx,
			this.cy + Math.round(Math.sin(this.t * 0.08) * 1.5),
		);
		c.globalAlpha = 1;
	}
}

/** 1UP（ポムの 人形） */
export class OneUp extends Entity {
	constructor(
		cx: number,
		cy: number,
		readonly key: string,
	) {
		super();
		this.w = 12;
		this.h = 12;
		this.x = cx - 6;
		this.y = cy - 6;
		this.layer = 0;
	}
	update(): void {
		this.t++;
	}
	touch(w: World): void {
		this.dead = true;
		w.oneUp(this);
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			items().oneUp,
			this.cx,
			this.cy + (Math.floor(this.t / 15) % 2),
		);
	}
}

/** すてた／落とした 能力の 星。はねまわって、しばらくで 消える。すいこむと また 使える */
export class AbilityStar extends Entity {
	constructor(
		cx: number,
		cy: number,
		ab: Ability,
		dir: number,
		/** その場で ふわふわ まつ（ボスラッシュの えらぶ 星。消えない） */
		private readonly stay = false,
	) {
		super();
		this.w = 12;
		this.h = 12;
		this.x = cx - 6;
		this.y = cy - 6;
		this.ability = ab;
		this.vx = stay ? 0 : dir * 1.3;
		this.vy = stay ? 0 : -3;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.inhalable = this.stay || this.t > 24;
		if (this.pulled()) return;
		if (this.stay) {
			this.y += Math.sin(this.t * 0.08) * 0.15;
			return;
		}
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

/** くずれて 落ちていく 岩（見た目だけ） */
export class FallingTile extends Entity {
	constructor(tx: number, ty: number) {
		super();
		this.x = tx * T;
		this.y = ty * T;
		this.w = T;
		this.h = T;
		this.layer = 0;
		this.points = 0;
	}
	update(w: World): void {
		this.t++;
		this.vy = Math.min(this.vy + 0.25, 6);
		this.y += this.vy;
		if (this.y > w.level.ph || this.t > 90) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 60 && this.t % 4 < 2) return;
		c.drawImage(tileImg("crumble"), Math.round(this.x), Math.round(this.y));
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
		const p = w.player;
		if (!this.on && p.cx > this.cx && Math.abs(p.cy - this.cy) < 48) {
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

/** ゴールの 星（ステージの おわり・ボスを たおすと 出る） */
export class GoalStar extends Entity {
	private y0: number;
	constructor(cx: number, cy: number, drop = true) {
		super();
		this.w = 22;
		this.h = 22;
		this.x = cx - 11;
		this.y0 = cy - 11;
		this.y = drop ? this.y0 - 80 : this.y0;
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

// ───────────────── しかけ ─────────────────

/** スイッチ：どんな 攻撃でも たたくと 鉄の とびらが しばらく ひらく */
export class Switch extends Entity {
	constructor(cx: number, bottom: number) {
		super();
		this.w = 14;
		this.h = 12;
		this.x = cx - 7;
		this.y = bottom - 12;
		this.enemy = true;
		this.points = 0;
		this.layer = 0;
	}
	update(): void {
		this.t++;
	}
	hurt(w: World): boolean {
		w.openGates();
		return true;
	}
	draw(c: CanvasRenderingContext2D, w: World): void {
		const it = items();
		drawSprite(
			c,
			w.level.gateOpen ? it.switchOn : it.switchOff,
			this.cx,
			this.bottom,
		);
		if (w.level.gateOpen) {
			const k = w.gateLeft;
			c.fillStyle = "#14112a";
			c.fillRect(Math.round(this.x - 1), Math.round(this.y - 6), 16, 3);
			c.fillStyle = k < 0.3 ? "#ff7a3d" : "#8ff0cf";
			c.fillRect(
				Math.round(this.x),
				Math.round(this.y - 5),
				Math.round(14 * k),
				1,
			);
		}
	}
}

/** 溶岩の ふんか：ぶくぶく（予告）→ 火の 柱 */
export class Geyser extends Entity {
	private readonly base: number;
	private readonly offset: number;
	private height = 0;
	constructor(cx: number, bottom: number) {
		super();
		this.w = 12;
		this.x = cx - 6;
		this.base = bottom;
		this.y = bottom;
		this.h = 1;
		this.offset = Math.floor(cx / T) * 37;
		this.layer = 2;
		this.points = 0;
	}
	update(w: World): void {
		this.t++;
		const k = (this.t + this.offset) % 220;
		const on = w.onScreen({ x: this.x, y: this.base - 80, w: this.w, h: 80 });
		if (k < 110) this.height = 0;
		else if (k < 160) {
			this.height = 0;
			if (k % 5 === 0)
				w.ember(this.cx + (Math.random() - 0.5) * 10, this.base - 2);
			if (k === 110 && on) se.bubble();
		} else {
			if (k === 160 && on) {
				se.geyser();
				w.shake(6, 1);
			}
			const target = k > 208 ? 0 : 72;
			this.height +=
				Math.sign(target - this.height) *
				Math.min(8, Math.abs(target - this.height));
		}
		this.harmful = this.height > 6;
		this.y = this.base - this.height;
		this.h = Math.max(1, this.height);
	}
	die(): void {}
	draw(c: CanvasRenderingContext2D, w: World): void {
		if (this.height <= 0) return;
		const x = Math.round(this.x);
		for (let y = 0; y < this.height; y += 2) {
			const wob = Math.round(Math.sin((y + w.t * 2) * 0.3) * 1.5);
			const top = y < 8;
			c.fillStyle = top ? "#ffe080" : "#e8501a";
			c.fillRect(x - 1 + wob, Math.round(this.base - this.height + y), 14, 2);
			c.fillStyle = top ? "#ffffff" : "#ffb03a";
			c.fillRect(x + 3 + wob, Math.round(this.base - this.height + y), 6, 2);
		}
	}
}

/** つらら：下を とおると ふるえて 落ちる。しばらくで また のびる */
export class Icicle extends Entity {
	private st: "hang" | "shake" | "fall" | "gone" = "hang";
	private pt = 0;
	private readonly y0: number;
	constructor(cx: number, top: number) {
		super();
		this.w = 8;
		this.h = 14;
		this.x = cx - 4;
		this.y = top;
		this.y0 = top;
		this.enemy = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.points = 10;
	}
	get falling(): boolean {
		return this.st === "fall";
	}
	update(w: World): void {
		this.t++;
		this.pt++;
		const p = w.player;
		switch (this.st) {
			case "hang":
				if (
					Math.abs(p.cx - this.cx) < 22 &&
					p.y > this.y &&
					p.y - this.y < 160
				) {
					this.st = "shake";
					this.pt = 0;
					se.crack();
				}
				break;
			case "shake":
				if (this.pt > 26) {
					this.st = "fall";
					this.pt = 0;
					this.vy = 0;
				}
				break;
			case "fall": {
				this.vy = Math.min(this.vy + 0.35, 6);
				this.y += this.vy;
				const h = w.helper;
				if (h && overlap(this, h)) h.damage(w, this.cx);
				if (w.level.solid(Math.floor(this.cx / T), Math.floor(this.bottom / T)))
					this.die(w);
				else if (this.y > w.level.ph) this.die(w);
				break;
			}
			case "gone":
				if (this.pt > 300 && Math.abs(p.cx - this.cx) > 40) {
					this.st = "hang";
					this.y = this.y0;
					this.harmful = true;
					this.enemy = true;
				}
				break;
		}
	}
	hurt(w: World): boolean {
		if (this.st === "gone") return false;
		w.addScore(this.points, this.cx, this.y);
		this.die(w);
		return true;
	}
	/** くだける（消えずに、しばらくで のびなおす） */
	die(w: World): void {
		if (this.st === "gone") return;
		this.st = "gone";
		this.pt = 0;
		this.harmful = false;
		this.enemy = false;
		w.debris(this.cx, this.bottom - 4, "#c8ecff", 5);
		se.shatter();
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.st === "gone") return;
		const dx = this.st === "shake" ? (this.pt % 4 < 2 ? -1 : 1) : 0;
		drawSprite(c, items().icicle, this.cx + dx, this.y);
	}
}

/** うきいかだ：水面に うかぶ（しおが 満ちると いっしょに 上がる）。上に 乗れる */
export class Raft extends Entity {
	private readonly restY: number;
	constructor(cx: number, bottom: number, level: Level) {
		super();
		this.w = 24;
		this.h = 8;
		this.x = cx - 12;
		this.platform = true;
		this.layer = 0;
		this.points = 0;
		let ty = Math.floor(bottom / T);
		while (ty < level.h && !level.solid(Math.floor(cx / T), ty)) ty++;
		this.restY = ty * T - this.h;
		this.y = this.restY;
	}
	update(w: World): void {
		this.t++;
		const wy = w.waterY;
		const target =
			wy === null
				? this.restY
				: Math.min(this.restY, wy - 5 + Math.sin(this.t * 0.06));
		const ny = this.y + Math.max(-1.4, Math.min(1.4, target - this.y));
		this.dx = 0;
		this.dy = ny - this.y;
		this.y = ny;
	}
	draw(c: CanvasRenderingContext2D): void {
		c.drawImage(items().raft, Math.round(this.x - 1), Math.round(this.y - 1));
	}
}

/** 動く 床：| まで 行って もどる（m＝横・l＝たて） */
export class Lift extends Entity {
	private readonly ax: number;
	private readonly ay: number;
	private readonly bx: number;
	private readonly by: number;
	private k = 0;
	private sgn = 1;
	private wait = 0;
	private readonly len: number;
	constructor(tx: number, ty: number, level: Level, vertical: boolean) {
		super();
		this.w = 32;
		this.h = 8;
		this.platform = true;
		this.layer = 0;
		this.points = 0;
		this.ax = tx * T + 8 - 16;
		this.ay = ty * T + 4;
		let bx = this.ax;
		let by = this.ay;
		if (vertical) {
			for (let y = ty - 1; y >= 0; y--)
				if (level.isMarker(tx, y)) {
					by = y * T + 4;
					break;
				}
		} else
			for (let x = tx + 1; x < level.w; x++)
				if (level.isMarker(x, ty)) {
					bx = x * T + 8 - 16;
					break;
				}
		this.bx = bx;
		this.by = by;
		this.len = Math.max(1, Math.hypot(bx - this.ax, by - this.ay));
		this.x = this.ax;
		this.y = this.ay;
	}
	update(): void {
		this.t++;
		const px = this.x;
		const py = this.y;
		if (this.wait > 0) this.wait--;
		else {
			this.k += (this.sgn * 0.7) / this.len;
			if (this.k >= 1 || this.k <= 0) {
				this.k = Math.max(0, Math.min(1, this.k));
				this.sgn *= -1;
				this.wait = 40;
			}
		}
		// はしで ゆっくりに なる
		const e = 0.5 - Math.cos(this.k * Math.PI) / 2;
		this.x = this.ax + (this.bx - this.ax) * e;
		this.y = this.ay + (this.by - this.ay) * e;
		this.dx = this.x - px;
		this.dy = this.y - py;
	}
	draw(c: CanvasRenderingContext2D): void {
		c.drawImage(items().slab, Math.round(this.x - 1), Math.round(this.y - 1));
	}
}

// ───────────────── プレイヤー（と なかま）の 攻撃 ─────────────────

/** 箱に 重なった 敵に 当てる。当たった 敵の 配列を 返す */
export const hitArea = (
	w: World,
	box: Box,
	dmg: number,
	fromX: number,
	once?: Set<Entity>,
	self?: Entity,
): Entity[] => {
	const hit: Entity[] = [];
	for (const e of w.entities) {
		if (!e.enemy || e.dead || e === self || !overlap(box, e)) continue;
		if (once?.has(e)) continue;
		once?.add(e);
		if (e.hurt(w, dmg, fromX) || e.blocksShots) hit.push(e);
	}
	return hit;
};

const strike = (
	w: World,
	self: Entity,
	dmg: number,
	once?: Set<Entity>,
): Entity[] => hitArea(w, self, dmg, self.cx, once, self);

/**
 * 何で こわれるか：
 * star＝ほしブロックだけ・fire＝こおりと つた（もえ広がる）も・hammer＝こおり・ひびわれ・くい・
 * stone＝ひびわれ・くい・blade（剣・ブーメラン）＝つた・axe＝つたと まるた（まるたは 斧だけ）
 */
export type Tool =
	| "none"
	| "star"
	| "fire"
	| "hammer"
	| "stone"
	| "blade"
	| "axe";

export const breaks = (tool: Tool, tile: number): boolean => {
	switch (tile) {
		case TILE.STAR:
			return tool !== "none";
		case TILE.ICEBLOCK:
			return tool === "fire" || tool === "hammer";
		case TILE.CRACK:
		case TILE.STAKE:
			return tool === "hammer" || tool === "stone";
		case TILE.VINE:
			return tool === "blade" || tool === "axe" || tool === "fire";
		case TILE.WOOD:
			return tool === "axe";
		default:
			return false;
	}
};

/** こわせる マスなら こわす（くいは いちばん 上を 1つ うちこむ・つたに 火は もえ広がる） */
export const smashTile = (
	w: World,
	tx: number,
	ty: number,
	tool: Tool,
): boolean => {
	const L = w.level;
	const t = L.get(tx, ty);
	if (!breaks(tool, t)) return false;
	if (t === TILE.VINE && tool === "fire") {
		ignite(w, tx, ty);
		return true;
	}
	let top = ty;
	if (t === TILE.STAKE) while (L.get(tx, top - 1) === TILE.STAKE) top--;
	w.breakTile(tx, top);
	return true;
};

/** 箱の 四すみの マスを しらべる。hit＝かたい マスに ふれた・wall＝こわせない マスが あった */
const touchTiles = (
	w: World,
	e: Box,
	tool: Tool,
): { hit: boolean; wall: boolean } => {
	let hit = false;
	let wall = false;
	const done = new Set<number>();
	for (const x of [e.x + 1, e.x + e.w - 1])
		for (const y of [e.y + 1, e.y + e.h - 1]) {
			const tx = Math.floor(x / T);
			const ty = Math.floor(y / T);
			const k = ty * 4096 + tx;
			if (done.has(k) || !w.level.solid(tx, ty)) continue;
			done.add(k);
			hit = true;
			if (!smashTile(w, tx, ty, tool)) wall = true;
		}
	return { hit, wall };
};

/** マスに 当たったか。こわせる マスなら こわす */
const hitTile = (w: World, e: Entity, tool: Tool): boolean =>
	touchTiles(w, e, tool).hit;

/** 箱に 重なった プレイヤーと なかまを いたくする（敵の こうげき） */
const hurtFriends = (w: World, box: Box, fromX: number): void => {
	if (overlap(box, w.player.hitbox())) w.player.hurt(w, fromX);
	const h = w.helper;
	if (h && overlap(box, h)) h.damage(w, fromX);
};

/** 敵を こおらせて けとばせる 氷に する */
export const freezeFoe = (w: World, e: Entity): void => {
	e.dead = true;
	w.add(new FrozenCube(e.cx, e.bottom));
	if (e.points) w.addScore(e.points, e.cx, e.y);
	se.freeze();
};

/**
 * はきだした 星。すいこんだ 数で 強く なる：
 * 1つ＝小さな 星（3）・2つ＝大きな 星（5・つらぬく）・3つ 以上＝きょだい星（7・つらぬき ほしブロックも つきやぶる）
 */
export class StarShot extends Entity {
	private readonly big: boolean;
	private readonly mega: boolean;
	constructor(x: number, cy: number, dir: number, count: number) {
		super();
		this.big = count >= 2;
		this.mega = count >= 3;
		this.w = this.h = this.mega ? 20 : this.big ? 16 : 10;
		this.x = dir > 0 ? x : x - this.w;
		this.y = cy - this.h / 2;
		this.vx = dir * (this.mega ? 5.2 : 4.6);
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		if (this.t % (this.mega ? 1 : 3) === 0)
			w.sparkle(
				this.cx - Math.sign(this.vx) * (this.w / 2 + 1),
				this.cy + (this.mega ? (Math.random() - 0.5) * 14 : 0),
				1,
			);
		const hit = strike(w, this, this.mega ? 7 : this.big ? 5 : 3);
		// マスとの 当たりは まんなかの 高さ 10 だけ（大きな 星が 足もとの 床で すぐ きえないように）
		const core = { x: this.x, y: this.cy - 5, w: this.w, h: 10 };
		const tile = touchTiles(w, core, "star");
		if (hit.length && (!this.big || hit.some((e) => e.blocksShots)))
			this.pop(w);
		else if (this.mega ? tile.wall : tile.hit) this.pop(w);
		else if (this.t > (this.mega ? 90 : 80)) this.pop(w);
	}
	private pop(w: World): void {
		this.dead = true;
		w.poof(this.cx, this.cy);
	}
	draw(c: CanvasRenderingContext2D): void {
		const it = items();
		drawSprite(
			c,
			this.mega ? it.megaShot : this.big ? it.bigShot : it.shot,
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
		if (strike(w, this, 1).length || hitTile(w, this, "none") || this.t > 20)
			this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 14 && this.t % 2) return;
		drawSprite(c, items().puff, this.cx, this.cy, this.vx < 0);
	}
}

/** 水の 中で はく 水てっぽう。aim：0＝前・-1＝上・1＝下（ポムの 頭の 上・足の 下から） */
export class WaterShot extends Entity {
	private readonly aim: number;
	constructor(x: number, cy: number, dir: number, aim = 0) {
		super();
		this.aim = aim;
		if (aim === 0) {
			this.w = 9;
			this.h = 7;
			this.x = dir > 0 ? x : x - this.w;
			this.y = cy - 3;
			this.vx = dir * 3.2;
		} else {
			// たて むき：x は ポムの まんなか、cy は 頭の 上 か 足の 下
			this.w = 7;
			this.h = 9;
			this.x = x - this.w / 2;
			this.y = aim < 0 ? cy - this.h : cy;
			this.vy = aim * 3.2;
		}
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		this.vx *= 0.94;
		this.vy *= 0.94;
		if (strike(w, this, 1).length || hitTile(w, this, "star") || this.t > 24) {
			this.dead = true;
			w.bubble(this.cx, this.cy);
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.aim === 0) {
			drawSprite(c, items().drop, this.cx, this.cy, this.vx < 0);
			return;
		}
		// しずくの とがった ほうを すすむ むきへ（右むきの 絵を 90度 まわす）
		c.save();
		c.translate(Math.round(this.cx), Math.round(this.cy));
		c.rotate((this.aim * Math.PI) / 2);
		drawSprite(c, items().drop, 0, 0);
		c.restore();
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
		if (hitTile(w, this, "fire") || this.t > 18) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = items().flame;
		drawSprite(c, f[this.t < 7 ? 0 : this.t < 13 ? 1 : 2], this.cx, this.cy);
	}
}

/** こおりの いき：敵を こおらせ（ボスには 少し 効く）、溶岩を かためる。つめたい 空気は 下へ 流れる */
export class IceShard extends Entity {
	/** vy を わたすと その むきに とぶ（つらら・しもふみ） */
	constructor(x: number, cy: number, dir: number, baseVx: number, vy?: number) {
		super();
		this.w = 7;
		this.h = 7;
		this.x = x - 3.5;
		this.y = cy - 3.5 + (Math.random() - 0.5) * 3;
		this.vx = dir * (2.3 + Math.random() * 0.7) + baseVx * 0.5;
		this.vy = vy ?? 0.15 + Math.random() * 0.2;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		this.vy += 0.04;
		for (const e of w.entities) {
			if (!e.enemy || e.dead || !overlap(this, e)) continue;
			// こおらせて けとばせる 氷に する
			if (e.freezable) freezeFoe(w, e);
			else e.hurt(w, 1, this.cx);
			this.dead = true;
			return;
		}
		// 溶岩を かためる（すぐ 下も 見る）
		for (const y of [this.cy, this.bottom + 3]) {
			const tx = Math.floor(this.cx / T);
			const ty = Math.floor(y / T);
			if (w.level.get(tx, ty) === TILE.LAVA) {
				w.coolLava(tx, ty);
				this.dead = true;
				return;
			}
		}
		if (hitTile(w, this, "star") || this.t > 20) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = items().ice;
		drawSprite(c, f[this.t < 7 ? 0 : this.t < 14 ? 1 : 2], this.cx, this.cy);
	}
}

/** こおった 敵：さわると けとばせて、すべって 敵を たおす。しばらくで とける */
export class FrozenCube extends Entity {
	private kicked = false;
	constructor(cx: number, bottom: number) {
		super();
		this.w = 14;
		this.h = 14;
		this.x = cx - 7;
		this.y = bottom - 14;
		this.inhalable = true;
		this.points = 0;
	}
	update(w: World): void {
		this.t++;
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		if (this.kicked) {
			const hit = strike(w, this, 3);
			if (hit.some((e) => e.blocksShots)) {
				this.shatter(w);
				return;
			}
		}
		const r = w.moveBody(this);
		if (r.wallX) {
			if (this.kicked) {
				this.shatter(w);
				return;
			}
			this.vx = 0;
		}
		if (!this.kicked && this.t > 420) {
			this.dead = true;
			w.sparkle(this.cx, this.cy, 3);
		}
		this.fallOut(w);
	}
	touch(w: World): void {
		if (this.kicked) return;
		const p = w.player;
		const dir = this.cx >= p.cx ? 1 : -1;
		this.kicked = true;
		this.vx = dir * 4.2;
		se.kick();
	}
	private shatter(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#c8ecff", 6);
		se.shatter();
	}
	draw(c: CanvasRenderingContext2D): void {
		if (!this.kicked && this.t > 360 && this.t % 6 < 3) return;
		drawSprite(c, items().cube, this.cx, this.cy);
	}
}

/** ブーメラン：前へ 飛んで、もどってくる。とちゅうの 敵を みんな 切り、つたも 切る */
export class Boomerang extends Entity {
	private hitOnce = new Set<Entity>();
	private ax: number;
	readonly big: boolean;
	constructor(
		private owner: Box & { cx: number; cy: number },
		dir: number,
		/** big＝ためて なげた 大ブーメラン・up＝ななめ上へ なげる */
		opt: { big?: boolean; up?: boolean } = {},
	) {
		super();
		this.big = !!opt.big;
		this.w = this.big ? 18 : 12;
		this.h = this.big ? 18 : 12;
		this.x = owner.cx - this.w / 2 + dir * 8;
		this.y = owner.cy - this.h / 2 - 1;
		this.vx = dir * (this.big ? 4.8 : opt.up ? 3.4 : 4.4);
		this.vy = opt.up ? -3.2 : 0;
		this.ax = -dir * (this.big ? 0.12 : 0.17);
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
		} else this.vy *= 0.96;
		this.x += this.vx;
		this.y += this.vy;
		if (this.t % 8 === 0) se.cutter();
		// 大きい ブーメランは あいてが 入れかわれば また 切る
		if (this.big && this.t % 16 === 0) this.hitOnce.clear();
		strike(w, this, this.big ? 3 : 2, this.hitOnce);
		hitTile(w, this, "blade");
		if ((back && overlap(this, this.owner)) || this.t > 170) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const it = items();
		const b = this.big ? it.bigBoomerang : it.boomerang;
		drawSprite(c, b[Math.floor(this.t / 3) % 4], this.cx, this.cy);
	}
}

/** ドラゴンの 火の玉：まっすぐ とんで はじける。こおりを とかし、つたを もやす */
export class Fireball extends Entity {
	constructor(
		x: number,
		cy: number,
		vx: number,
		vy: number,
		readonly big = false,
	) {
		super();
		this.w = big ? 10 : 8;
		this.h = this.w;
		this.x = x - this.w / 2;
		this.y = cy - this.h / 2;
		this.vx = vx;
		this.vy = vy;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		this.y += this.vy;
		if (this.t % 3 === 0) w.ember(this.cx - Math.sign(this.vx) * 3, this.cy);
		const hit = strike(w, this, this.big ? 3 : 2);
		if (hit.length || hitTile(w, this, "fire") || this.t > 70) this.burst(w);
	}
	/** はじけて まわりにも 少し 当たる */
	private burst(w: World): void {
		this.dead = true;
		hitArea(w, { x: this.cx - 10, y: this.cy - 10, w: 20, h: 20 }, 1, this.cx);
		for (let i = 0; i < 4; i++) w.ember(this.cx, this.cy);
		w.poof(this.cx, this.cy);
		se.pop();
	}
	draw(c: CanvasRenderingContext2D): void {
		const it = items();
		drawSprite(
			c,
			this.big ? it.fireball : it.ember,
			this.cx,
			this.cy,
			this.t % 6 < 3,
		);
	}
}

/** 魔女の 星：いちばん 近い 敵（スイッチも）を おいかける。homing＝false なら まっすぐ */
export class MagicStar extends Entity {
	private target: Entity | null = null;
	constructor(
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		readonly homing: boolean,
	) {
		super();
		this.w = 9;
		this.h = 9;
		this.x = cx - 4.5;
		this.y = cy - 4.5;
		this.vx = vx;
		this.vy = vy;
		this.layer = 2;
	}
	private seek(w: World): Entity | null {
		let best: Entity | null = null;
		let bd = 150;
		for (const e of w.entities) {
			if (!e.enemy || e.dead || e.shot) continue;
			if (!e.foe && !(e instanceof Switch)) continue;
			if (e === w.boss && !w.boss.active) continue;
			const d = Math.hypot(e.cx - this.cx, e.cy - this.cy);
			if (d < bd) {
				bd = d;
				best = e;
			}
		}
		return best;
	}
	update(w: World): void {
		this.t++;
		if (this.homing && this.t > 5) {
			if (!this.target || this.target.dead || !this.target.enemy)
				this.target = this.seek(w);
			const tg = this.target;
			if (tg) {
				const dx = tg.cx - this.cx;
				const dy = tg.cy - this.cy;
				const d = Math.max(1, Math.hypot(dx, dy));
				this.vx += ((dx / d) * 3 - this.vx) * 0.14;
				this.vy += ((dy / d) * 3 - this.vy) * 0.14;
			}
		}
		this.x += this.vx;
		this.y += this.vy;
		if (this.t % 4 === 0) w.sparkle(this.cx, this.cy, 1);
		if (strike(w, this, 2).length || hitTile(w, this, "star") || this.t > 110) {
			this.dead = true;
			w.sparkle(this.cx, this.cy, 3);
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			items().magicStar,
			this.cx,
			this.cy,
			Math.floor(this.t / 3) % 2 === 1,
		);
	}
}

/** つるぎの 波：ためて はなつ 三日月。敵を つらぬき、つたを 切って すすむ */
export class SwordWave extends Entity {
	private hitOnce = new Set<Entity>();
	constructor(x: number, cy: number, dir: number) {
		super();
		this.w = 10;
		this.h = 18;
		this.x = x - 5;
		this.y = cy - 9;
		this.vx = dir * 4.2;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		this.x += this.vx;
		strike(w, this, 3, this.hitOnce);
		if (touchTiles(w, this, "blade").wall || this.t > 36) {
			this.dead = true;
			w.sparkle(this.cx, this.cy, 3);
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 28 && this.t % 4 < 2) return;
		drawSprite(c, items().wave, this.cx, this.cy, this.vx < 0);
	}
}

/** なげた おの：弧を えがいて とび、もどってくる。まるたも つたも わる */
export class ThrownAxe extends Entity {
	private hitOnce = new Set<Entity>();
	private back = false;
	constructor(
		private owner: Box & { cx: number; cy: number },
		dir: number,
	) {
		super();
		this.w = 12;
		this.h = 12;
		this.x = owner.cx - 6 + dir * 6;
		this.y = owner.cy - 12;
		this.vx = dir * 3.1;
		this.vy = -3.8;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		if (!this.back) {
			this.vy += 0.17;
			this.x += this.vx;
			this.y += this.vy;
			if (touchTiles(w, this, "axe").wall || this.t > 36) {
				this.back = true;
				this.hitOnce.clear();
			}
		} else {
			// もちぬしへ まっすぐ もどる（かべは すりぬける）
			const dx = this.owner.cx - this.cx;
			const dy = this.owner.cy - this.cy;
			const d = Math.max(1, Math.hypot(dx, dy));
			const sp = Math.min(4.6, 1.6 + (this.t - 36) * 0.08);
			this.vx = (dx / d) * sp;
			this.vy = (dy / d) * sp;
			this.x += this.vx;
			this.y += this.vy;
			if (d < 9) this.dead = true;
		}
		if (this.t % 9 === 0) se.axeSpin();
		strike(w, this, 3, this.hitOnce);
		if (this.t > 170) this.dead = true;
	}
	draw(c: CanvasRenderingContext2D): void {
		const a = items().axeSpin;
		drawSprite(c, a[Math.floor(this.t / 3) % 4], this.cx, this.cy, this.vx < 0);
	}
}

/** 地を はう 波の 見た目 */
export type WaveLook = "rock" | "spark" | "frost" | "fire" | "star";

/**
 * 地を はう 波（じならし・たたきつけ・でんき・しも・ほのお）。床に そって すすみ、1マスの 段差は おりる。
 * 前の マスが tool で こわせれば こわして すすむ。frost は 敵を こおらせ、前の 溶岩を かためる
 */
export class Shockwave extends Entity {
	private hitOnce = new Set<Entity>();
	constructor(
		cx: number,
		bottom: number,
		dir: number,
		readonly look: WaveLook,
		readonly tool: Tool,
		readonly dmg: number,
		readonly life = 26,
	) {
		super();
		this.w = 10;
		this.h = 12;
		this.x = cx - 5;
		this.y = bottom - 12;
		this.vx = dir * 3;
		this.layer = 2;
	}
	update(w: World): void {
		this.t++;
		const L = w.level;
		const front = this.vx > 0 ? this.x + this.w + 1 : this.x - 1;
		const ftx = Math.floor(front / T);
		const fty = Math.floor((this.bottom - 6) / T);
		if (L.solid(ftx, fty) && !smashTile(w, ftx, fty, this.tool)) {
			this.end(w);
			return;
		}
		// 前の 足もと：しもは 溶岩を かためて わたる
		const gy = Math.floor((this.bottom + 2) / T);
		if (this.look === "frost" && L.get(ftx, gy) === TILE.LAVA)
			w.coolLava(ftx, gy);
		this.x += this.vx;
		if (!L.standableAt(this.cx, this.bottom + 2)) {
			if (L.standableAt(this.cx, this.bottom + 2 + T)) this.y += T;
			else {
				this.end(w);
				return;
			}
		}
		for (const e of w.entities) {
			if (!e.enemy || e.dead || this.hitOnce.has(e) || !overlap(this, e))
				continue;
			this.hitOnce.add(e);
			if (this.look === "frost" && e.freezable) freezeFoe(w, e);
			else e.hurt(w, this.dmg, this.cx);
		}
		if (this.look === "fire" && this.t % 2 === 0)
			w.ember(this.cx, this.bottom - 4);
		if (this.t > this.life) this.end(w);
	}
	private end(w: World): void {
		this.dead = true;
		if (this.look === "rock") w.dust(this.cx, this.bottom);
	}
	draw(c: CanvasRenderingContext2D, w: World): void {
		const x = Math.round(this.cx);
		const b = Math.round(this.bottom);
		const k = 1 - this.t / this.life;
		switch (this.look) {
			case "rock":
			case "frost": {
				const [a, hi] =
					this.look === "rock"
						? ["#a08a6a", "#d8c8a8"]
						: ["#8fe3ff", "#ffffff"];
				// とがった いわ（しも）が つきでる
				for (const [ox, h] of [
					[-4, 5],
					[0, 9],
					[4, 6],
				]) {
					const hh = Math.max(1, Math.round(h * (0.4 + k * 0.6)));
					c.fillStyle = a;
					c.fillRect(x + ox - 1, b - hh, 3, hh);
					c.fillStyle = hi;
					c.fillRect(x + ox, b - hh, 1, 1);
				}
				break;
			}
			case "spark":
				drawZaps(c, this.cx, this.bottom - 5, 9, w.t);
				break;
			case "fire": {
				const f = items().flame;
				drawSprite(c, f[this.t % 6 < 3 ? 0 : 1], x, b - 5);
				drawSprite(c, f[2], x - Math.sign(this.vx) * 5, b - 3);
				break;
			}
			case "star":
				drawSprite(c, items().sparkle, x, b - 5);
				break;
		}
	}
}

/** 魔女の まほうの 足場（上に 乗れる・しばらくで 消える） */
export class MagicPlatform extends Entity {
	constructor(
		cx: number,
		top: number,
		readonly life = 200,
	) {
		super();
		this.w = 24;
		this.h = 6;
		this.x = cx - 12;
		this.y = top;
		this.platform = true;
		this.layer = 0;
		this.points = 0;
	}
	update(w: World): void {
		this.t++;
		this.dx = 0;
		this.dy = 0;
		if (this.t % 20 === 0)
			w.sparkle(this.x + Math.random() * this.w, this.y, 1);
		if (this.t > this.life) {
			this.dead = true;
			w.sparkle(this.cx, this.cy, 4);
		}
	}
	draw(c: CanvasRenderingContext2D): void {
		if (this.t > this.life - 50 && this.t % 6 < 3) return;
		c.drawImage(
			items().magicSlab,
			Math.round(this.x - 1),
			Math.round(this.y - 1),
		);
	}
}

/** もえている つた：しばらくで もえつき、となりの つたに うつる */
export class Burn extends Entity {
	constructor(
		readonly tx: number,
		readonly ty: number,
	) {
		super();
		this.x = tx * T;
		this.y = ty * T;
		this.w = T;
		this.h = T;
		this.layer = 2;
		this.points = 0;
	}
	update(w: World): void {
		this.t++;
		if (this.t === 1 && w.onScreen(this)) se.burn();
		if (this.t % 3 === 0)
			w.ember(this.x + Math.random() * T, this.y + 4 + Math.random() * 10);
		if (this.t < 16) return;
		this.dead = true;
		if (w.level.get(this.tx, this.ty) !== TILE.VINE) return;
		w.breakTile(this.tx, this.ty);
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1],
		])
			if (w.level.get(this.tx + dx, this.ty + dy) === TILE.VINE)
				ignite(w, this.tx + dx, this.ty + dy);
	}
	draw(c: CanvasRenderingContext2D): void {
		const f = items().flame;
		for (const [ox, oy, i] of [
			[4, 11, 0],
			[11, 9, 1],
			[8, 4, 2],
		])
			drawSprite(
				c,
				f[(i + Math.floor(this.t / 3)) % 3],
				this.x + ox,
				this.y + oy,
			);
	}
}

/** つたに 火を つける（もう もえていれば なにもしない） */
export const ignite = (w: World, tx: number, ty: number): void => {
	if (
		w.entities.some(
			(e) => e instanceof Burn && !e.dead && e.tx === tx && e.ty === ty,
		)
	)
		return;
	w.add(new Burn(tx, ty));
};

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
