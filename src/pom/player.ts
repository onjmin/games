// ポム（プレイヤー）。
//
// 動きの 決まり：
// - A：ジャンプ。空中で もう一度 A で ふくらむ（ふくらむと A の 連打で 飛びつづけられる）。
//   ふくらみは B・↓・C で 空気の 玉に して はきだす。
// - B：すいこむ（能力なし）。口に 入れたら B で 星を はく・↓ で のみこむ（能力が あれば コピー）。
//   能力が あると B は 能力の 技（ほのお・ブーメラン・でんき）。
// - C：能力を すてる（星に なって はねる。もう一度 すいこめる）。
// - ダメージを 受けると 能力は 星に なって 飛び出す。
// - ↓ を おしながら A で 雲から 下りる。

import type { Button, Input } from "../shared/input";
import { drawSprite } from "../shared/pixel";
import { type PomPose, pomSprite, TILE } from "./art";
import {
	ABILITY_COLOR,
	ABILITY_HINT,
	ABILITY_NAME,
	type Ability,
	FLAP,
	GRAVITY,
	JUMP,
	MAX_FALL,
	MAX_HP,
	PUFF_FALL,
	PUFF_GRAVITY,
	T,
	WALK,
} from "./consts";
import {
	AbilityStar,
	AirPuff,
	Boomerang,
	drawZaps,
	type Entity,
	Flame,
	FlyingBlock,
	StarShot,
} from "./entities";
import { se } from "./sound";
import type { World } from "./world";

export type Mode =
	| "normal"
	| "puffed"
	| "inhale"
	| "full"
	| "swallow"
	| "exhale";

const SUCK_RANGE = 60;

export class Player {
	x = 0;
	y = 0;
	readonly w = 12;
	readonly h = 12;
	vx = 0;
	vy = 0;
	dir = 1;
	onGround = false;
	hp = MAX_HP;
	inv = 0;
	stun = 0;
	mode: Mode = "normal";
	modeT = 0;
	ability: Ability = "none";
	mouth: { ability: Ability; count: number } | null = null;
	dying = false;
	t = 0;

	private coyote = 0;
	private jumpHeld = false;
	private dropT = 0;
	private landT = 0;
	private walkT = 0;
	private flapT = 0;
	private throwT = 0;
	private holdT = 0;
	firing = false;
	sparking = false;
	private boomerang: Boomerang | null = null;

	get cx(): number {
		return this.x + this.w / 2;
	}
	get cy(): number {
		return this.y + this.h / 2;
	}
	get bottom(): number {
		return this.y + this.h;
	}

	placeAt(cx: number, bottom: number): void {
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.vx = 0;
		this.vy = 0;
		this.dir = 1;
		this.mode = "normal";
		this.modeT = 0;
		this.mouth = null;
		this.stun = 0;
		this.inv = 60;
		this.dying = false;
		this.boomerang = null;
		this.onGround = false;
	}

	/** 1つ やられて やりなおす とき */
	refill(): void {
		this.hp = MAX_HP;
		this.ability = "none";
	}

	update(w: World, input: Input): void {
		this.t++;
		if (this.inv > 0) this.inv--;
		if (this.landT > 0) this.landT--;
		if (this.throwT > 0) this.throwT--;
		if (this.flapT > 0) this.flapT--;
		this.modeT++;
		const ctl = this.stun === 0;
		if (this.stun > 0) this.stun--;
		const held = (b: Button) => ctl && input.down(b);
		const hit = (b: Button) => ctl && input.pressed(b);
		const ix = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);

		this.firing = false;
		this.sparking = false;
		let maxV = WALK;
		let acc = this.onGround ? 0.2 : 0.12;
		let grav = GRAVITY;
		let maxFall = MAX_FALL;
		if (this.onGround) this.coyote = 6;
		else if (this.coyote > 0) this.coyote--;
		const canJump = this.onGround || this.coyote > 0;

		switch (this.mode) {
			case "normal": {
				if (this.ability === "fire" && held("b")) {
					this.firing = true;
					this.holdT++;
					maxV = 0.3;
					maxFall = 2;
					if (this.holdT % 3 === 1)
						w.add(new Flame(this.mouthX, this.mouthY, this.dir, this.vx));
					if (this.holdT % 10 === 1) se.fire();
				} else if (this.ability === "spark" && held("b")) {
					this.sparking = true;
					this.holdT++;
					maxV = 0;
					maxFall = 1.2;
					this.sparkHit(w);
					if (this.holdT % 8 === 1) se.spark();
				} else this.holdT = 0;
				if (ix !== 0 && !this.firing) this.dir = ix;

				if (hit("a")) {
					if (canJump) {
						if (held("down") && this.onCloud(w)) {
							this.dropT = 10;
							this.onGround = false;
						} else {
							this.vy = -JUMP;
							this.jumpHeld = true;
							this.coyote = 0;
							se.jump();
						}
					} else {
						this.mode = "puffed";
						this.modeT = 0;
						this.vy = -FLAP;
						this.flapT = 8;
						se.puff();
					}
				}
				if (hit("b")) {
					if (this.ability === "none") {
						this.mode = "inhale";
						this.modeT = 0;
						se.inhale();
					} else if (this.ability === "cutter") this.throwBoomerang(w);
				}
				if (hit("c") && this.ability !== "none") this.dropAbility(w, true);
				break;
			}
			case "puffed":
				maxV = 1.1;
				acc = 0.08;
				grav = PUFF_GRAVITY;
				maxFall = PUFF_FALL;
				if (ix !== 0) this.dir = ix;
				if (hit("a")) {
					this.vy = -FLAP;
					this.flapT = 8;
					se.puff();
				}
				if (hit("b") || hit("c") || hit("down")) this.exhale(w);
				break;
			case "inhale":
				maxV = 0;
				acc = 0.25;
				this.suck(w);
				if (this.mouth) {
					this.mode = "full";
					this.modeT = 0;
					se.gulp();
				} else if (!held("b") && this.modeT > 16) {
					this.mode = "normal";
					this.modeT = 0;
				} else if (this.modeT % 14 === 0) se.inhale();
				break;
			case "full":
				maxV = 1.2;
				if (ix !== 0) this.dir = ix;
				if (hit("a") && canJump) {
					this.vy = -JUMP * 0.85;
					this.jumpHeld = true;
					this.coyote = 0;
					se.jump();
				}
				if (hit("b")) this.spit(w);
				else if (hit("down")) {
					this.mode = "swallow";
					this.modeT = 0;
					se.swallow();
				}
				break;
			case "swallow":
				maxV = 0;
				acc = 0.2;
				if (this.modeT >= 18) {
					const ab = this.mouth?.ability ?? "none";
					this.mouth = null;
					this.mode = "normal";
					this.modeT = 0;
					if (ab !== "none") this.gain(w, ab);
				}
				break;
			case "exhale":
				maxV = 0.6;
				if (this.modeT >= 12) {
					this.mode = "normal";
					this.modeT = 0;
				}
				break;
		}

		// 短く おすと 低く とぶ
		if (this.jumpHeld && !held("a")) {
			if (this.vy < 0) this.vy *= 0.45;
			this.jumpHeld = false;
		}
		if (this.vy >= 0) this.jumpHeld = false;

		// 横
		const target = ix * maxV;
		if (this.stun > 0) this.vx *= 0.94;
		else if (this.vx < target) this.vx = Math.min(target, this.vx + acc);
		else if (this.vx > target) this.vx = Math.max(target, this.vx - acc);
		// たて
		if (this.vy > maxFall) this.vy = Math.max(maxFall, this.vy - 0.35);
		else this.vy = Math.min(maxFall, this.vy + grav);

		const wasGround = this.onGround;
		const fallV = this.vy;
		const r = w.moveBody(this, this.dropT > 0);
		if (this.dropT > 0) this.dropT--;
		if (r.wallX) this.vx = 0;
		if (!wasGround && this.onGround && fallV > 2.4) {
			this.landT = 8;
			se.land();
			w.dust(this.cx, this.bottom);
		}
		if (this.onGround && Math.abs(this.vx) > 0.2) this.walkT++;
		else this.walkT = 0;

		if (this.y > w.level.ph + 16) w.miss();
		else if (this.onSpike(w)) this.hurt(w, this.cx, true);
	}

	get mouthX(): number {
		return this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
	}
	get mouthY(): number {
		return this.y + this.h * 0.55;
	}

	/** すいこみ：口の 前の 扇形に いる すいこめる ものを 引きよせる */
	private suck(w: World): void {
		const mx = this.mouthX;
		const my = this.mouthY;
		for (const e of w.entities) {
			if (e.dead || !e.inhalable) continue;
			const dx = (e.cx - mx) * this.dir;
			const dy = e.cy - my;
			if (
				dx < -8 ||
				dx > SUCK_RANGE ||
				Math.abs(dy) > 14 + Math.max(0, dx) * 0.3
			)
				continue;
			e.pulledT = 3;
			const d = Math.hypot(e.cx - mx, dy);
			if (d < 8) {
				this.take(w, e);
				continue;
			}
			const step = Math.min(d, 1.3 + (SUCK_RANGE - Math.max(0, dx)) / 13);
			e.x += ((mx - e.cx) / d) * step;
			e.y += ((my - e.cy) / d) * step;
		}
		// ほしブロックも はがして すいこむ（口の 高さの 行だけ。石の かべの 向こうは とどかない）
		if (this.modeT % 6 === 3) {
			const rows = [
				...new Set([Math.floor((my - 5) / T), Math.floor((my + 5) / T)]),
			];
			for (let i = 0; i < 4; i++) {
				const tx = Math.floor((mx + this.dir * (i * T + 2)) / T);
				let wall = false;
				for (const ty of rows) {
					if (w.level.get(tx, ty) === TILE.STAR) {
						w.level.set(tx, ty, TILE.EMPTY);
						w.add(new FlyingBlock(tx * T, ty * T));
						return;
					}
					if (w.level.solid(tx, ty)) wall = true;
				}
				if (wall) break;
			}
		}
		// 吸いこみの 風
		if (this.modeT % 3 === 0)
			w.wind(
				mx + this.dir * (20 + Math.random() * 36),
				my + (Math.random() - 0.5) * 22,
				mx,
				my,
			);
	}

	private take(w: World, e: Entity): void {
		e.dead = true;
		if (!this.mouth) this.mouth = { ability: e.ability, count: 1 };
		else {
			this.mouth.count++;
			if (this.mouth.ability === "none") this.mouth.ability = e.ability;
		}
		if (e.enemy && e.points) w.addScore(e.points, e.cx, e.y);
	}

	private spit(w: World): void {
		const big = (this.mouth?.count ?? 1) >= 2;
		w.add(new StarShot(this.mouthX, this.cy - 1, this.dir, big));
		this.mouth = null;
		this.mode = "exhale";
		this.modeT = 0;
		this.vx -= this.dir * 0.8;
		se.spit();
	}

	private exhale(w: World): void {
		w.add(new AirPuff(this.mouthX, this.cy, this.dir));
		this.mode = "exhale";
		this.modeT = 0;
		se.exhale();
	}

	private gain(w: World, ab: Ability): void {
		this.ability = ab;
		w.freeze(40);
		w.flash(6);
		w.showBanner(ABILITY_NAME[ab], ABILITY_HINT[ab], ABILITY_COLOR[ab], 110);
		w.sparkle(this.cx, this.cy, 10);
		se.copy();
	}

	dropAbility(w: World, byChoice: boolean): void {
		w.add(
			new AbilityStar(
				this.cx,
				this.y,
				this.ability,
				byChoice ? this.dir : -this.dir,
			),
		);
		this.ability = "none";
		se.drop();
	}

	private throwBoomerang(w: World): void {
		if (this.boomerang && !this.boomerang.dead) return;
		this.boomerang = new Boomerang(this, this.dir);
		w.add(this.boomerang);
		this.throwT = 12;
		se.cutter();
	}

	/** でんき：まわりの 敵と ほしブロックに 当てる */
	private sparkHit(w: World): void {
		for (const e of w.entities)
			if (e.enemy && !e.dead && Math.hypot(e.cx - this.cx, e.cy - this.cy) < 24)
				e.hurt(w, 1, this.cx);
		if (this.holdT % 6 !== 0) return;
		const tx0 = Math.floor(this.cx / T);
		const ty0 = Math.floor(this.cy / T);
		for (let ty = ty0 - 1; ty <= ty0 + 1; ty++)
			for (let tx = tx0 - 1; tx <= tx0 + 1; tx++)
				if (
					w.level.get(tx, ty) === TILE.STAR &&
					Math.hypot(tx * T + 8 - this.cx, ty * T + 8 - this.cy) < 26
				)
					w.breakTile(tx, ty);
	}

	/** ダメージ。受けたら true */
	hurt(w: World, fromX: number, spike = false): boolean {
		if (this.inv > 0 || this.dying || w.missing) return false;
		this.hp--;
		this.inv = 100;
		this.stun = 18;
		this.vx = (this.cx < fromX ? -1 : 1) * 2;
		this.vy = spike ? -3.6 : -2.6;
		this.mouth = null;
		this.mode = "normal";
		this.modeT = 0;
		if (this.ability !== "none") this.dropAbility(w, false);
		se.hurt();
		w.shake(8, 2);
		if (this.hp <= 0) w.miss();
		return true;
	}

	heal(w: World, n: number): void {
		const before = this.hp;
		this.hp = Math.min(MAX_HP, this.hp + n);
		if (this.hp === before) w.addScore(500, this.cx, this.y);
		se.heal();
	}

	private onCloud(w: World): boolean {
		const ty = Math.floor((this.bottom + 1) / T);
		const l = Math.floor((this.x + 1) / T);
		const r = Math.floor((this.x + this.w - 1) / T);
		const cloud = (tx: number) => w.level.get(tx, ty) === TILE.CLOUD;
		return (
			(cloud(l) || cloud(r)) && !w.level.solid(l, ty) && !w.level.solid(r, ty)
		);
	}

	private onSpike(w: World): boolean {
		const ty = Math.floor((this.bottom - 1) / T);
		for (const x of [this.x + 2, this.x + this.w - 2]) {
			const tx = Math.floor(x / T);
			if (w.level.get(tx, ty) === TILE.SPIKE && this.bottom > ty * T + 7)
				return true;
		}
		return false;
	}

	pose(): PomPose {
		if (this.dying) return "dead";
		if (this.stun > 0) return "hurt";
		const step = Math.floor(this.walkT / 7) % 2 === 0 ? 1 : 2;
		switch (this.mode) {
			case "puffed":
				return this.flapT > 0 ? "puff2" : "puff1";
			case "inhale":
				return "inhale";
			case "full":
				return this.walkT > 0 ? (step === 1 ? "full1" : "full2") : "full";
			case "swallow":
				return "swallow";
			case "exhale":
				return "spit";
			case "normal":
				break;
		}
		if (this.firing || this.sparking || this.throwT > 0) return "attack";
		if (!this.onGround) return this.vy < 0 ? "jump" : "fall";
		if (this.landT > 0) return "land";
		if (this.walkT > 0) return step === 1 ? "walk1" : "walk2";
		return "stand";
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		if (
			!this.dying &&
			this.inv > 0 &&
			this.inv < 96 &&
			Math.floor(this.inv / 3) % 2 === 0
		)
			return;
		drawSprite(
			c,
			pomSprite(this.pose(), this.ability, Math.floor(this.t / 5)),
			this.cx,
			this.bottom,
			this.dir < 0,
		);
		if (this.sparking) drawZaps(c, this.cx, this.cy, 24, w.t);
	}
}
