// 大きなボスと、物語の真の黒幕。
//
// 遺跡の巨兵（robo）：5-EXの奥で眠る古代の巨大ロボ。画面の半分ほどの大きさ。
//   体は壁のように前へ進ませない（上は越えられる）。体のどこに当ててもダメージが入る。
//   ・げんこつ：拳が上へ浮き、ポムの真上へ（床に赤い印）→落ちてくる。床でボルトがはじける（吸いこめる）。
//   ・目のビーム：目が光り、床すれすれに線がちらつく（予告）→横いっぱいのビーム。跳んでよける。
//     怒ると続けて高いビームも（こちらは立っていれば当たらない）。
//   ・ミサイル：肩から打ち上げ、床の印の場所へ落ちる。落ちるとくず鉄（吸いこめる）。
//   ・じしん：足を踏み鳴らし、床を走る衝撃波（跳び越える）。
// 大怪鳥（roc）：2-EXの岬の上空にすむ巨大な鳥。
//   ・羽根の雨：羽ばたいて（予告）羽根を扇状に飛ばす。地面に刺さった羽根は吸いこめる。
//   ・かすめ飛び：空へ消え、画面の端に「!」（予告）→ポムの高さを横切る。
//   ・つかみおとし：ポムの真上で止まって影が落ちる（予告）→まっすぐ落ちて着地（隙）。
//   ・おおかぜ：大きく羽ばたいてポムを押し戻す。
// 黒幕（nox）：敵に取りつくエネルギーの生き物。各エリアのボスを倒すと、ボスから黒い光（Wisp）が
//   逃げていく＝ボスたちは取りつかれていたという伏線。エリア5の地図の奥の「黒い光」の点で戦う。
//   まず取りついた巨兵（紫に光る）→ポムの影から生んだカゲポム→本体。
//   ・本体の周りを6つの結晶が回り、3つ以上あると攻撃が効かない（バリア）。
//   ・結晶うち：結晶を1つずつ光らせて（予告）ポムへ撃つ。壁や床に刺さった結晶は吸いこめる。
//     全部撃ちつくすと本体がむき出しに（隙）。しばらくすると結晶が戻る。
//   ・やみのたま：渦巻き状に弾をまく（吸いこめない）。怒るとむき出しの間もまく。
//   ・とりつき：近くに敵を2体呼び出す（吸いこめる）。
//   怒ると謎の剣士が駆けつけ、一閃で結晶を全部砕く（shatter。1回だけ）。
//   エリア2から普通の敵にも取りつき始める（world.ts の HAUNT）。詳しくは STAGES.md「黒い光の物語」。

import { noise, tone } from "../shared/audio";
import { drawSprite, Pix, type Sprite, sprite } from "../shared/pixel";
import { BossBase } from "./bosses";
import { MAX_FALL, T, W } from "./consts";
import { ENEMY_OF, Entity } from "./entities";
import type { RoomDef } from "./level";
import { se } from "./sound";
import type { World } from "./world";

const ROAR_T = 70;
const clamp = (v: number, a: number, b: number): number =>
	Math.max(a, Math.min(b, v));

const sfx = {
	charge: () =>
		tone({ freq: 200, to: 1400, dur: 0.7, type: "sawtooth", vol: 0.08 }),
	beam: () => noise({ dur: 0.5, freq: 3000, to: 1200, q: 0.8, vol: 0.16 }),
	launch: () => noise({ dur: 0.3, freq: 400, to: 1600, q: 1, vol: 0.14 }),
	screech: () =>
		tone({ freq: 1800, to: 900, dur: 0.45, type: "square", vol: 0.07 }),
	flap: () => noise({ dur: 0.2, freq: 300, to: 160, q: 0.7, vol: 0.14 }),
	laugh: () => {
		for (let i = 0; i < 4; i++)
			tone({
				freq: 520 - i * 60,
				to: 380 - i * 60,
				dur: 0.12,
				type: "triangle",
				vol: 0.07,
				at: i * 0.14,
			});
	},
	shard: () =>
		tone({ freq: 1600, to: 2600, dur: 0.1, type: "sine", vol: 0.08 }),
	block: () =>
		tone({ freq: 900, to: 700, dur: 0.08, type: "square", vol: 0.08 }),
	squeak: () =>
		tone({ freq: 1400, to: 2200, dur: 0.12, type: "triangle", vol: 0.05 }),
};

/** 横へ押す（マスの壁で止まる） */
const pushX = (
	w: World,
	b: { x: number; y: number; w: number; h: number },
	dx: number,
): void => {
	if (dx === 0) return;
	const L = w.level;
	const nx = b.x + dx;
	const r0 = Math.floor(b.y / T);
	const r1 = Math.floor((b.y + b.h - 0.01) / T);
	const tx = dx > 0 ? Math.floor((nx + b.w - 0.01) / T) : Math.floor(nx / T);
	for (let ty = r0; ty <= r1; ty++)
		if (L.solid(tx, ty)) {
			b.x = dx > 0 ? tx * T - b.w : (tx + 1) * T;
			return;
		}
	b.x = nx;
};

/** 部屋の床の上端（px）：その列を下へ探して最初に立てるマス */
const floorAt = (w: World, x: number, fromY: number): number => {
	const L = w.level;
	for (let ty = Math.max(0, Math.floor(fromY / T)); ty < L.h; ty++)
		if (L.standableAt(x, ty * T + 1)) return ty * T;
	return L.ph;
};

// ───────────────── 絵の道具 ─────────────────

const cache = new Map<string, Sprite>();
const memo = (key: string, make: () => Sprite): Sprite => {
	let s = cache.get(key);
	if (!s) {
		s = make();
		cache.set(key, s);
	}
	return s;
};

/** 絵に色を重ねる（取りつかれた紫・当たったときの白） */
const tint = (s: Sprite, color: string, a: number, key: string): Sprite =>
	memo(`tint:${key}:${color}:${a}`, () => {
		const cv = document.createElement("canvas");
		cv.width = s.img.width;
		cv.height = s.img.height;
		const c = cv.getContext("2d");
		if (c) {
			c.drawImage(s.img, 0, 0);
			c.globalCompositeOperation = "source-atop";
			c.globalAlpha = a;
			c.fillStyle = color;
			c.fillRect(0, 0, cv.width, cv.height);
		}
		return { img: cv, ax: s.ax, ay: s.ay };
	});

// ───────────────── 出すもの ─────────────────

/** 吸いこめるかけら（ボルト・くず鉄・刺さった羽根・結晶）。触っても痛くない */
class Bit extends Entity {
	constructor(
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		private readonly look: "bolt" | "scrap" | "feather" | "shard",
		private readonly stuck = false,
	) {
		super();
		this.w = 10;
		this.h = 8;
		this.x = cx - 5;
		this.y = cy - 4;
		this.vx = vx;
		this.vy = vy;
		this.foe = true;
		this.inhalable = true;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		if (!this.stuck) {
			this.vy = Math.min(this.vy + 0.2, MAX_FALL);
			this.vx *= this.onGround ? 0.8 : 0.99;
			w.moveBody(this);
		}
		if (this.t > 600) {
			this.dead = true;
			w.sparkle(this.cx, this.cy, 2);
		}
		this.fallOut(w);
	}

	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#c8d0e0", 3);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 540 && this.t % 6 < 3) return;
		const x = Math.round(this.x);
		const y = Math.round(this.y);
		switch (this.look) {
			case "bolt":
				c.fillStyle = "#2a2d3a";
				c.fillRect(x + 1, y + 1, 8, 6);
				c.fillStyle = "#c8d0e0";
				c.fillRect(x + 2, y + 2, 6, 4);
				c.fillStyle = "#6a7488";
				c.fillRect(x + 4, y + 3, 2, 2);
				break;
			case "scrap":
				c.fillStyle = "#2a2d3a";
				c.fillRect(x, y + 1, 10, 7);
				c.fillStyle = "#8a94a8";
				c.fillRect(x + 1, y + 2, 8, 5);
				c.fillStyle = "#b0703a";
				c.fillRect(x + 2, y + 3, 3, 2);
				break;
			case "feather":
				c.fillStyle = "#3a2a20";
				c.fillRect(x + 4, y - 4, 2, 12);
				c.fillStyle = "#e8dcc0";
				c.fillRect(x + 2, y - 3, 6, 8);
				c.fillStyle = "#a87850";
				c.fillRect(x + 2, y + 3, 6, 2);
				break;
			case "shard":
				c.fillStyle = "#b07aff";
				c.beginPath();
				c.moveTo(x + 5, y - 3);
				c.lineTo(x + 9, y + 4);
				c.lineTo(x + 5, y + 9);
				c.lineTo(x + 1, y + 4);
				c.fill();
				c.fillStyle = "#f0e0ff";
				c.fillRect(x + 4, y + 1, 2, 3);
				break;
		}
	}
}

/** 飛んでくるもの（羽根・結晶・ミサイル・やみのたま）。壁で止まると吸いこめるかけらになる */
class Missile extends Entity {
	constructor(
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		private readonly look: "feather" | "shard" | "orb" | "missile",
		private readonly g = 0,
	) {
		super();
		this.w = look === "orb" ? 8 : 8;
		this.h = 8;
		this.x = cx - 4;
		this.y = cy - 4;
		this.vx = vx;
		this.vy = vy;
		this.harmful = true;
		this.shot = true;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		this.vy += this.g;
		this.x += this.vx;
		this.y += this.vy;
		const L = w.level;
		// ミサイルは上へ昇る間は天井をすり抜ける
		const hit =
			(this.look !== "missile" || this.vy > 0) &&
			L.solid(Math.floor(this.cx / T), Math.floor(this.cy / T));
		if (hit || this.t > 300) {
			this.dead = true;
			if (this.look === "orb") {
				w.poof(this.cx, this.cy);
				return;
			}
			// 戻して、刺さった所にかけらを残す
			const bx = this.cx - this.vx;
			const by = this.cy - this.vy;
			if (this.look === "missile") {
				w.shake(6, 2);
				se.boom();
				w.poof(this.cx, this.cy);
				w.add(new Bit(bx, by - 4, (Math.random() - 0.5) * 2, -2, "scrap"));
			} else w.add(new Bit(bx, by, 0, 0, this.look, true));
		}
		if (this.y > w.level.ph + 40) this.dead = true;
	}

	die(w: World): void {
		this.dead = true;
		w.poof(this.cx, this.cy);
	}

	draw(c: CanvasRenderingContext2D): void {
		const cx = Math.round(this.cx);
		const cy = Math.round(this.cy);
		c.save();
		c.translate(cx, cy);
		c.rotate(Math.atan2(this.vy, this.vx));
		switch (this.look) {
			case "feather":
				c.fillStyle = "#e8dcc0";
				c.fillRect(-7, -2, 12, 4);
				c.fillStyle = "#a87850";
				c.fillRect(-7, -2, 4, 4);
				c.fillStyle = "#3a2a20";
				c.fillRect(-8, 0, 15, 1);
				break;
			case "shard":
				c.fillStyle = "#b07aff";
				c.beginPath();
				c.moveTo(7, 0);
				c.lineTo(-3, -4);
				c.lineTo(-6, 0);
				c.lineTo(-3, 4);
				c.fill();
				c.fillStyle = "#f0e0ff";
				c.fillRect(0, -1, 4, 2);
				break;
			case "missile":
				c.fillStyle = "#2a2d3a";
				c.fillRect(-7, -3, 13, 6);
				c.fillStyle = "#c8d0e0";
				c.fillRect(-6, -2, 10, 4);
				c.fillStyle = "#e04a3a";
				c.fillRect(3, -2, 3, 4);
				c.fillStyle = this.t % 4 < 2 ? "#ffd84a" : "#ff7a2a";
				c.fillRect(-10, -1, 3, 2);
				break;
			case "orb":
				c.fillStyle = "#3a1d63";
				c.beginPath();
				c.arc(0, 0, 4.5, 0, Math.PI * 2);
				c.fill();
				c.fillStyle = this.t % 6 < 3 ? "#e0a0ff" : "#ff6aa8";
				c.beginPath();
				c.arc(0, 0, 2.5, 0, Math.PI * 2);
				c.fill();
				break;
		}
		c.restore();
	}
}

/** 横いっぱいのビーム（予告の線→本物） */
class Beam extends Entity {
	constructor(
		x0: number,
		x1: number,
		y: number,
		private readonly warn: number,
		private readonly life: number,
	) {
		super();
		this.x = x0;
		this.w = x1 - x0;
		this.y = y;
		this.h = 7;
		this.layer = 2;
	}

	update(): void {
		this.t++;
		this.harmful = this.t > this.warn;
		if (this.t === this.warn) sfx.beam();
		if (this.t > this.warn + this.life) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.t <= this.warn) {
			if (this.t % 6 < 3) {
				c.fillStyle = "#ff4a5a";
				c.fillRect(this.x, this.y + 3, this.w, 1);
			}
			return;
		}
		c.fillStyle = "#ff4a5a";
		c.fillRect(this.x, this.y, this.w, this.h);
		c.fillStyle = "#ffe0e0";
		c.fillRect(this.x, this.y + 2, this.w, 3);
	}
}

/** 床を走る衝撃波（跳び越える） */
class Quake extends Entity {
	constructor(cx: number, bottom: number, vx: number) {
		super();
		this.w = 12;
		this.h = 10;
		this.x = cx - 6;
		this.y = bottom - 10;
		this.vx = vx;
		this.harmful = true;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		this.x += this.vx;
		const L = w.level;
		const tx = Math.floor((this.vx > 0 ? this.x + this.w : this.x) / T);
		if (L.solid(tx, Math.floor(this.cy / T)) || this.t > 200) this.dead = true;
		if (this.t % 4 === 0) w.dust(this.cx, this.bottom);
	}

	draw(c: CanvasRenderingContext2D): void {
		c.fillStyle = "#d8c8a0";
		const h = 6 + (this.t % 6 < 3 ? 2 : 0);
		c.fillRect(Math.round(this.x), Math.round(this.bottom - h), this.w, h);
		c.fillStyle = "#8a7a5a";
		c.fillRect(Math.round(this.x), Math.round(this.bottom - 2), this.w, 2);
	}
}

/** 黒い光：倒したボスから逃げ出す黒幕のかけら（触れられない。伏線） */
/**
 * 黒い光（黒幕のかけら）。
 * - boss：倒したボスから抜けて、くるくる回って右上へ逃げる（次のエリアの方）
 * - small：取りつかれた敵から抜ける小さな光。すぐ右上へ逃げる
 * - pass：画面の上を右へさっと横切る（剣士が追いかける）
 */
export type WispMode = "boss" | "small" | "pass";

export class Wisp extends Entity {
	constructor(
		cx: number,
		cy: number,
		readonly mode: WispMode = "boss",
	) {
		super();
		this.w = 8;
		this.h = 8;
		this.x = cx - 4;
		this.y = cy - 4;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		if (this.mode === "pass") {
			if (this.t === 1) sfx.laugh();
			this.x += 3.2;
			this.y += Math.sin(this.t * 0.18) * 0.8;
			if (this.t % 3 === 0) w.sparkle(this.cx, this.cy, 1);
			if (this.x > w.camX + W + 30 || this.t > 240) this.dead = true;
			return;
		}
		const small = this.mode === "small";
		if (small && this.t === 6) sfx.squeak();
		if (!small && this.t === 30) sfx.laugh();
		const spinT = small ? 16 : 50;
		if (this.t < spinT) {
			// くるくる回って
			const r = small ? 1.2 : 2;
			this.x += Math.cos(this.t * 0.35) * r;
			this.y += Math.sin(this.t * 0.35) * r * 0.75 - 0.5;
		} else {
			// 右上へ逃げる（次のエリアの方）
			const max = small ? 3.4 : 4;
			this.vx = Math.min(this.vx + (small ? 0.22 : 0.15), max);
			this.vy = Math.max(this.vy - (small ? 0.18 : 0.12), -max * 0.75);
			this.x += this.vx;
			this.y += this.vy;
		}
		if (this.t % (small ? 5 : 3) === 0) w.sparkle(this.cx, this.cy, 1);
		if (this.t > (small ? 110 : 200)) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		drawWisp(c, this.cx, this.cy, this.t, this.mode === "small" ? 0.6 : 1);
	}
}

/** 黒い光の絵（k＝大きさ） */
export const drawWisp = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	t: number,
	k = 1,
): void => {
	const cx = Math.round(x);
	const cy = Math.round(y);
	c.fillStyle = "#3a1d6388";
	c.beginPath();
	c.arc(cx, cy, (7 + (t % 8 < 4 ? 1 : 0)) * k, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = "#b07aff";
	c.beginPath();
	c.arc(cx, cy, Math.max(2, 4 * k), 0, Math.PI * 2);
	c.fill();
	// 目
	c.fillStyle = "#ff4a7a";
	if (k < 0.8) c.fillRect(cx, cy - 1, 1, 2);
	else c.fillRect(cx - 1, cy - 1, 2, 2);
};

// ───────────────── 遺跡の巨兵 ─────────────────

const RW = 64;
const RH = 96;

const makeRobo = (eye: "calm" | "glow" | "angry" | "off"): Sprite => {
	const p = new Pix(RW + 8, RH + 2);
	const ox = 4;
	const steel = "#8a94a8";
	const dark = "#4a5268";
	const hi = "#c8d0e0";
	const moss = "#6a9a5a";
	const rust = "#b0703a";
	// 足
	p.rect(ox + 8, 70, 18, 26, dark).rect(ox + 38, 70, 18, 26, dark);
	p.rect(ox + 10, 72, 14, 20, steel).rect(ox + 40, 72, 14, 20, steel);
	p.rect(ox + 4, 90, 26, 8, dark).rect(ox + 34, 90, 26, 8, dark);
	// 胴
	p.rect(ox + 2, 30, 60, 42, dark);
	p.rect(ox + 4, 32, 56, 38, steel);
	p.rect(ox + 4, 32, 56, 4, hi);
	// 胸の核
	p.ellipse(ox + 32, 52, 9, 9, dark);
	p.ellipse(ox + 32, 52, 7, 7, eye === "off" ? "#5a3030" : "#e04a3a");
	p.ellipse(ox + 30, 50, 2.5, 2.5, eye === "off" ? "#7a5050" : "#ffc0b0");
	// 苔とさび
	p.rect(ox + 6, 34, 10, 3, moss).rect(ox + 8, 37, 4, 2, moss);
	p.rect(ox + 50, 62, 6, 4, rust).rect(ox + 12, 64, 4, 3, rust);
	// 肩のミサイル箱
	p.rect(ox - 2, 22, 18, 12, dark).rect(ox + 48, 22, 18, 12, dark);
	p.rect(ox, 24, 14, 8, steel).rect(ox + 50, 24, 14, 8, steel);
	for (const x of [2, 7, 52, 57]) p.rect(ox + x, 26, 3, 3, "#2a2d3a");
	// 頭
	p.rect(ox + 16, 6, 32, 26, dark);
	p.rect(ox + 18, 8, 28, 22, steel);
	p.rect(ox + 18, 8, 28, 3, hi);
	p.rect(ox + 20, 16, 24, 8, "#1a1c28");
	const ec =
		eye === "off"
			? "#304050"
			: eye === "angry"
				? "#ff4a5a"
				: eye === "glow"
					? "#ffffff"
					: "#5af0ff";
	p.rect(ox + 22, 18, 10, 4, ec);
	// 角
	p.rect(ox + 30, 0, 4, 7, dark).rect(ox + 31, 1, 2, 5, rust);
	p.outline("#1a1c28");
	return sprite(p, RW / 2 + ox, RH + 1);
};

const roboSprite = (eye: "calm" | "glow" | "angry" | "off"): Sprite =>
	memo(`robo:${eye}`, () => makeRobo(eye));

const fistSprite = (): Sprite =>
	memo("fist", () => {
		const p = new Pix(24, 20);
		p.rect(2, 4, 20, 14, "#4a5268");
		p.rect(3, 5, 18, 12, "#8a94a8");
		for (let i = 0; i < 4; i++) p.rect(4 + i * 4, 3, 4, 4, "#c8d0e0");
		p.rect(4, 14, 16, 2, "#4a5268");
		p.rect(15, 8, 5, 4, "#b0703a");
		p.outline("#1a1c28");
		return sprite(p, 12, 20);
	});

type FistState = "rest" | "rise" | "aim" | "drop" | "land" | "back";

/** 巨兵の拳（体から離れて浮く） */
class Fist extends Entity {
	state: FistState = "rest";
	private st = 0;
	private tx = 0;
	private ty = 0;
	floorY = 0;

	constructor(
		private readonly owner: Robo,
		private readonly slot: number,
	) {
		super();
		this.w = 22;
		this.h = 18;
		this.layer = 2;
		this.home();
		this.x = this.tx;
		this.y = this.ty;
	}

	private home(): void {
		const o = this.owner;
		this.tx = o.x - 26 - this.slot * 6;
		this.ty = o.y + 44 + this.slot * 22 + Math.sin(o.t * 0.06 + this.slot) * 3;
	}

	slam(targetX: number, fast: boolean): void {
		this.state = "rise";
		this.st = 0;
		this.tx = targetX - this.w / 2;
		this.fast = fast;
	}

	private fast = false;

	get busy(): boolean {
		return this.state !== "rest";
	}

	update(w: World): void {
		this.t++;
		this.st++;
		const top = w.camY + 8;
		switch (this.state) {
			case "rest":
				this.harmful = false;
				this.home();
				this.x += (this.tx - this.x) * 0.15;
				this.y += (this.ty - this.y) * 0.15;
				break;
			case "rise":
				this.x += (this.tx - this.x) * 0.12;
				this.y += (top - this.y) * 0.12;
				this.floorY = floorAt(w, this.cx, top + 24);
				if (this.st > 30) {
					this.state = "aim";
					this.st = 0;
				}
				break;
			case "aim":
				// ポムを少し追いかける
				this.tx += clamp(w.player.cx - this.w / 2 - this.tx, -1, 1);
				this.x += (this.tx - this.x) * 0.2;
				this.floorY = floorAt(w, this.cx, top + 24);
				if (this.st > (this.fast ? 12 : 24)) {
					this.state = "drop";
					this.st = 0;
					this.vy = 2;
				}
				break;
			case "drop":
				this.harmful = true;
				this.vy = Math.min(this.vy + 0.8, 10);
				this.y += this.vy;
				if (this.bottom >= this.floorY) {
					this.y = this.floorY - this.h;
					this.state = "land";
					this.st = 0;
					w.shake(10, 3);
					se.stomp();
					w.dust(this.x, this.bottom);
					w.dust(this.x + this.w, this.bottom);
					for (const d of [-1, 1])
						w.add(new Bit(this.cx + d * 8, this.y, d * 1.6, -3, "bolt"));
				}
				break;
			case "land":
				this.harmful = false;
				if (this.st > (this.fast ? 24 : 40)) {
					this.state = "back";
					this.st = 0;
				}
				break;
			case "back":
				this.home();
				this.x += (this.tx - this.x) * 0.1;
				this.y += (this.ty - this.y) * 0.1;
				if (this.st > 34) this.state = "rest";
				break;
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		// 落ちる場所の印
		if (
			this.state === "aim" ||
			this.state === "rise" ||
			this.state === "drop"
		) {
			if (this.t % 6 < 4) {
				c.fillStyle = "#ff4a5a";
				c.fillRect(Math.round(this.x + 2), this.floorY - 2, this.w - 4, 2);
				c.fillRect(Math.round(this.cx) - 1, this.floorY - 8, 2, 4);
			}
		}
		const s = this.owner.possessed
			? tint(fistSprite(), "#8a3aff", 0.35, "fist")
			: fistSprite();
		drawSprite(c, s, this.cx, this.bottom, false);
	}
}

type RoboState = "idle" | "slam" | "laser" | "missile" | "quake" | "rest";

export class Robo extends BossBase<RoboState> {
	private fists: Fist[] = [];
	private beams = 0;

	constructor(
		cx: number,
		bottom: number,
		hp: number,
		readonly possessed = false,
	) {
		super(cx, bottom, RW - 8, RH - 4, hp);
		this.harmful = false;
		this.points = 12000;
		this.dir = -1;
	}

	private floor(): number {
		return this.bottom;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		if (this.fists.length === 0)
			for (let i = 0; i < 2; i++)
				this.fists.push(this.shoot(w, new Fist(this, i)));
		// 体は壁：前から入れない（上には乗れない・越えられる）
		const wall = this.x - 2;
		if (this.state !== "dying") {
			for (const e of [p, w.helper?.dead ? null : w.helper])
				if (e && e.bottom > this.y + 8 && e.x + e.w > wall) e.x = wall - e.w;
		}
		switch (this.state) {
			case "sleep":
				if (Math.abs(p.cx - this.cx) < 220 || this.st > 60) {
					this.go("roar");
					w.shake(50, 3);
					se.roar();
					sfx.charge();
				}
				break;
			case "roar":
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				if (
					this.st > (this.angry ? 30 : 50) &&
					!this.fists.some((f) => f.busy)
				) {
					const m = this.pick(
						w,
						["slam", "laser", "missile", "slam", "quake"] as RoboState[],
						(s) => s === "missile" || s === "slam",
						"missile",
					);
					this.go(m);
				}
				break;
			case "slam": {
				const f = this.fists;
				if (this.st === 1) f[0].slam(p.cx, this.fury);
				if (this.fury && this.st === 36) f[1].slam(p.cx, true);
				if (this.st > 40 && !f.some((x) => x.busy)) this.go("idle");
				break;
			}
			case "laser": {
				const warn = this.fury ? 34 : 48;
				if (this.st === 1) {
					sfx.charge();
					this.beams = 0;
				}
				if (this.st === 1 || (this.fury && this.st === warn + 30)) {
					const high = this.beams++ > 0;
					const y = high ? this.floor() - 40 : this.floor() - 13;
					this.shoot(w, new Beam(T, this.x + 8, y, high ? 30 : warn, 24));
				}
				if (this.st > warn + (this.fury ? 90 : 40)) this.go("rest");
				break;
			}
			case "missile": {
				const n = this.fury ? 5 : 3;
				if (this.st % 10 === 1 && this.st < n * 10) {
					sfx.launch();
					// 1つ目はポムの場所、ほかはばらばら
					const k = Math.floor(this.st / 10);
					const x0 = w.camX + 24;
					const x1 = Math.min(this.x - 20, w.camX + W - 24);
					const tx = k === 0 ? p.cx : x0 + Math.random() * (x1 - x0);
					const m = this.shoot(
						w,
						new Missile(
							this.x + (k % 2 ? 0 : RW - 8),
							this.y + 24,
							0,
							-6,
							"missile",
						),
					);
					this.targets.push({ m, tx, t: 0 });
				}
				if (this.st > n * 10 + 80) this.go("idle");
				break;
			}
			case "quake":
				if (this.st === 20 || (this.fury && this.st === 50)) {
					w.shake(14, 3);
					se.stomp();
					this.shoot(w, new Quake(this.x - 6, this.floor(), -2.6));
				}
				if (this.st > (this.fury ? 90 : 60)) this.go("idle");
				break;
			case "rest":
				if (this.st > (this.fury ? 30 : 60)) this.go("idle");
				break;
			case "dying":
				for (const f of this.fists) f.dead = true;
				this.dyingTick(w);
				return;
		}
		// ミサイル：上へ出たら印の真上から落とす
		for (const g of this.targets) {
			g.t++;
			if (g.t === 30 && !g.m.dead) {
				g.m.x = g.tx - g.m.w / 2;
				g.m.y = w.camY - 20;
				g.m.vx = 0;
				g.m.vy = 4.5;
			}
		}
		this.targets = this.targets.filter((g) => g.t < 200 && !g.m.dead);
	}

	private targets: { m: Missile; tx: number; t: number }[] = [];

	draw(c: CanvasRenderingContext2D, w: World): void {
		// ミサイルが落ちる印
		for (const g of this.targets)
			if (g.t > 4 && g.t % 6 < 4) {
				const fy = floorAt(w, g.tx, w.camY);
				c.fillStyle = "#ffb03a";
				c.fillRect(Math.round(g.tx) - 5, fy - 2, 10, 2);
				c.fillRect(Math.round(g.tx) - 1, fy - 8, 2, 4);
			}
		const charging = this.state === "laser" && this.st < (this.fury ? 34 : 48);
		const eye =
			this.state === "dying"
				? "off"
				: charging && this.st % 6 < 3
					? "glow"
					: this.angry
						? "angry"
						: "calm";
		let s = roboSprite(eye);
		if (this.possessed) s = tint(s, "#8a3aff", 0.35, `robo:${eye}`);
		if (this.flashing) s = tint(roboSprite(eye), "#ffffff", 0.8, `robo:${eye}`);
		const dx =
			this.state === "roar" || this.state === "dying" ? this.jitter(true) : 0;
		drawSprite(c, s, this.cx + dx, this.bottom + 1, false);
		if (this.possessed) {
			c.fillStyle = "#b07aff88";
			for (let i = 0; i < 3; i++)
				c.fillRect(
					Math.round(this.x + Math.random() * this.w),
					Math.round(this.y + Math.random() * this.h),
					2,
					2,
				);
		}
	}
}

// ───────────────── 大怪鳥 ─────────────────

const makeRoc = (up: boolean, mouth: boolean): Sprite => {
	const p = new Pix(84, 56);
	const cx = 42;
	const cy = 32;
	const body = "#8a5a3a";
	const sh = "#5a3a24";
	const hi = "#b8845a";
	// しっぽ
	p.poly(
		[
			[cx + 14, cy + 2],
			[cx + 34, cy - 2],
			[cx + 36, cy + 8],
			[cx + 14, cy + 8],
		],
		sh,
	);
	// 翼（後ろ）
	const wing = (dy: number, c: string) =>
		p.poly(
			up
				? [
						[cx - 6, cy - 4 + dy],
						[cx + 30, cy - 28 + dy],
						[cx + 40, cy - 22 + dy],
						[cx + 12, cy + 2 + dy],
					]
				: [
						[cx - 6, cy + dy],
						[cx + 32, cy + 16 + dy],
						[cx + 24, cy + 22 + dy],
						[cx + 6, cy + 8 + dy],
					],
			c,
		);
	wing(-2, sh);
	// 体
	p.ellipse(cx, cy, 18, 12, (nx, ny) =>
		nx * 0.55 + ny * 0.85 > 0.55 ? sh : ny < -0.5 && nx < 0 ? hi : body,
	);
	// 胸の模様
	p.ellipse(cx - 6, cy + 4, 8, 6, "#e8dcc0");
	// 頭（白い）
	p.ellipse(cx - 18, cy - 10, 9, 8, "#f0ece0");
	p.rect(cx - 26, cy - 14, 6, 2, "#d8d0c0");
	// くちばし
	p.poly(
		[
			[cx - 26, cy - 12],
			[cx - 38, cy - 7],
			[cx - 26, cy - 5],
		],
		"#ffc83a",
	);
	if (mouth)
		p.poly(
			[
				[cx - 26, cy - 6],
				[cx - 34, cy - 1],
				[cx - 26, cy - 3],
			],
			"#e09a20",
		);
	// 目
	p.rect(cx - 22, cy - 13, 3, 3, "#1a1c28");
	p.set(cx - 22, cy - 13, "#ffffff");
	p.line(cx - 24, cy - 16, cx - 18, cy - 14, "#1a1c28");
	// 翼（手前）
	wing(4, body);
	// 足
	p.rect(cx - 6, cy + 11, 3, 6, "#ffc83a").rect(
		cx + 2,
		cy + 11,
		3,
		6,
		"#ffc83a",
	);
	p.rect(cx - 9, cy + 16, 8, 2, "#ffc83a").rect(cx, cy + 16, 8, 2, "#ffc83a");
	p.outline("#2a1a10");
	return sprite(p, cx, cy + 20);
};

const rocSprite = (up: boolean, mouth: boolean): Sprite =>
	memo(`roc:${up}:${mouth}`, () => makeRoc(up, mouth));

type RocState = "hover" | "feather" | "swoop" | "dive" | "gust" | "sit";

export class Roc extends BossBase<RocState> {
	private phase = 0;
	private side = 1;
	private warnY = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 44, 28, hp);
		this.points = 12000;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		const L = w.level;
		const homeY = w.camY + 34;
		switch (this.state) {
			case "sleep":
				if (this.st > 50) {
					this.go("roar");
					w.shake(40, 3);
					sfx.screech();
				}
				this.y += (homeY - this.y) * 0.05;
				break;
			case "roar":
				this.face(w);
				if (this.st % 16 === 0) sfx.flap();
				if (this.st > ROAR_T) this.go("hover");
				break;
			case "hover": {
				this.face(w);
				const tx = clamp(p.cx - this.dir * 70, T * 3, L.pw - T * 3);
				this.x += clamp((tx - this.cx) * 0.03, -2, 2);
				this.y += (homeY + Math.sin(this.t * 0.07) * 8 - this.y) * 0.05;
				if (this.st % 20 === 0) sfx.flap();
				if (this.st > (this.angry ? 36 : 60)) {
					const m = this.pick(
						w,
						["feather", "swoop", "dive", "feather", "gust"] as RocState[],
						(s) => s === "feather" || s === "dive",
						"feather",
					);
					this.phase = 0;
					this.go(m);
				}
				break;
			}
			case "feather": {
				const k = this.fury ? 22 : 34;
				this.face(w);
				if (this.st === 1) sfx.screech();
				if (this.st === k || (this.fury && this.st === k + 24)) {
					const a0 = Math.atan2(p.cy - this.cy, p.cx - this.cx);
					const n = this.fury ? 7 : 5;
					for (let i = 0; i < n; i++) {
						const a = a0 + (i - (n - 1) / 2) * 0.22;
						this.shoot(
							w,
							new Missile(
								this.cx,
								this.cy,
								Math.cos(a) * 3,
								Math.sin(a) * 3,
								"feather",
							),
						);
					}
					sfx.flap();
				}
				if (this.st > k + (this.fury ? 60 : 40)) this.go("hover");
				break;
			}
			case "swoop": {
				const warn = this.fury ? 30 : 46;
				if (this.phase === 0) {
					this.y -= 4;
					if (this.y < w.camY - 60) {
						this.phase = 1;
						this.st = 0;
						this.hide(true);
						this.side = p.cx < w.camX + W / 2 ? 1 : -1;
						this.warnY = p.cy - this.h / 2;
						se.roar();
					}
				} else if (this.phase === 1) {
					this.warnY += clamp(p.cy - this.h / 2 - this.warnY, -1, 1);
					if (this.st > warn) {
						this.phase = 2;
						this.hide(false);
						this.x = this.side > 0 ? w.camX + W + 20 : w.camX - this.w - 20;
						this.y = this.warnY;
						this.dir = -this.side;
						sfx.screech();
					}
				} else {
					this.x += this.dir * (this.fury ? 6 : 5);
					if (
						(this.dir < 0 && this.x + this.w < w.camX - 30) ||
						(this.dir > 0 && this.x > w.camX + W + 30)
					) {
						this.x = clamp(p.cx, T * 3, L.pw - T * 3);
						this.y = w.camY - 60;
						this.go("hover");
					}
				}
				break;
			}
			case "dive":
				if (this.phase === 0) {
					this.x += clamp((p.cx - this.cx) * 0.08, -3, 3);
					this.y += (w.camY + 20 - this.y) * 0.08;
					if (this.st > (this.fury ? 34 : 50)) {
						this.phase = 1;
						this.vy = 2;
						sfx.screech();
					}
				} else {
					this.vy = Math.min(this.vy + 0.6, 8);
					this.vx = 0;
					w.moveBody(this);
					if (this.onGround) {
						w.shake(14, 3);
						se.stomp();
						w.dust(this.x, this.bottom);
						w.dust(this.x + this.w, this.bottom);
						for (const d of [-1, 1])
							w.add(new Bit(this.cx + d * 12, this.y, d * 1.8, -3, "feather"));
						this.go("sit");
					}
				}
				break;
			case "sit":
				if (this.st > (this.fury ? 40 : 70)) {
					this.y -= 2;
					this.go("hover");
				}
				break;
			case "gust": {
				this.face(w);
				this.y += (homeY - 10 - this.y) * 0.05;
				if (this.st % 10 === 0) sfx.flap();
				if (this.st > 24 && this.st < (this.fury ? 160 : 120)) {
					const d = Math.sign(p.cx - this.cx) || 1;
					const duck = p.mode === "normal" && p.vx === 0 && p.onGround;
					pushX(w, p, d * (duck ? 0.5 : 0.9));
					if (this.st % 4 === 0)
						w.sparkle(
							this.cx + d * (20 + Math.random() * 60),
							this.cy + Math.random() * 40,
							1,
						);
				}
				if (this.st > (this.fury ? 180 : 140)) this.go("hover");
				break;
			}
			case "dying":
				this.vy = Math.min(this.vy + 0.1, 2);
				this.y += this.vy;
				this.dyingTick(w);
				return;
		}
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		// かすめ飛びの予告
		if (this.state === "swoop" && this.phase === 1 && this.st % 8 < 5) {
			const x = this.side > 0 ? w.camX + W - 14 : w.camX + 6;
			c.fillStyle = "#ff4a5a";
			c.fillRect(Math.round(x) + 3, Math.round(this.warnY), 3, 12);
			c.fillRect(Math.round(x) + 3, Math.round(this.warnY) + 15, 3, 3);
		}
		// つかみおとしの影
		if (this.state === "dive" && this.phase === 0) {
			const fy = floorAt(w, this.cx, this.bottom);
			c.fillStyle = this.st % 6 < 3 ? "#14112a88" : "#ff4a5a88";
			c.beginPath();
			c.ellipse(this.cx, fy - 1, 18, 3, 0, 0, Math.PI * 2);
			c.fill();
		}
		if (this.hidden) return;
		const fast = this.state === "gust" || this.state === "feather" ? 5 : 9;
		const up =
			this.state === "sit" || this.state === "dying"
				? false
				: this.state === "dive" && this.phase === 1
					? true
					: Math.floor(this.t / fast) % 2 === 0;
		const mouth =
			this.state === "roar" ||
			(this.state === "feather" && this.st < (this.fury ? 22 : 34));
		let s = rocSprite(up, mouth);
		if (this.flashing) s = tint(s, "#ffffff", 0.8, `roc:${up}:${mouth}`);
		const dx = this.state === "dying" ? this.jitter(true) : 0;
		drawSprite(c, s, this.cx + dx, this.bottom + 6, this.dir > 0);
	}
}

// ───────────────── 黒幕 ─────────────────

type NoxState = "drift" | "shards" | "orbs" | "call" | "bare" | "regrow";

export class Nox extends BossBase<NoxState> {
	/** 周りの結晶の数（3つ以上でバリア） */
	private ring = 6;
	private spin = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom - 40, 20, 20, hp);
		this.harmful = true;
		this.points = 30000;
	}

	get shielded(): boolean {
		return this.ring >= 3;
	}

	hurt(w: World, dmg: number, fromX: number): boolean {
		if (this.shielded && this.active && this.state !== "dying") {
			if (this.invT === 0) {
				sfx.block();
				w.sparkle(this.cx, this.cy, 3);
				this.invT = 10;
			}
			return false;
		}
		return super.hurt(w, dmg, fromX);
	}

	/** 剣士の一閃で結晶が全部砕け、むき出しになる */
	shatter(w: World): void {
		if (this.state === "dying") return;
		for (let i = 0; i < this.ring; i++) {
			const b = this.spin + i * ((Math.PI * 2) / 6);
			w.sparkle(this.cx + Math.cos(b) * 26, this.cy + Math.sin(b) * 26, 4);
		}
		this.ring = 0;
		sfx.shard();
		sfx.block();
		w.flash(6);
		w.shake(12, 2);
		this.go("bare");
	}

	update(w: World): void {
		this.tick();
		this.st++;
		this.spin += this.state === "bare" ? 0 : this.angry ? 0.05 : 0.03;
		const p = w.player;
		const L = w.level;
		const drift = (ty: number) => {
			const tx = clamp(p.cx, T * 3, L.pw - T * 3);
			this.x += clamp((tx - this.cx) * 0.02, -1.4, 1.4);
			this.y += (ty + Math.sin(this.t * 0.05) * 6 - this.y) * 0.04;
		};
		switch (this.state) {
			case "sleep":
				drift(w.camY + 30);
				if (this.st > 60) {
					this.go("roar");
					w.shake(60, 3);
					w.flash(20);
					sfx.laugh();
				}
				break;
			case "roar":
				if (this.st > ROAR_T) this.go("drift");
				break;
			case "drift":
				drift(w.camY + 36);
				if (this.st > (this.angry ? 30 : 50)) {
					const m = this.pick(
						w,
						["shards", "orbs", "call", "shards"] as NoxState[],
						(s) => s === "shards" || s === "call",
						"shards",
					);
					this.go(m);
				}
				break;
			case "shards": {
				drift(w.camY + 36);
				const gap = this.fury ? 16 : 24;
				const per = this.fury ? 3 : 2;
				// 1つずつ光らせて撃つ
				if (this.st % gap === 0 && this.ring > 0) {
					const a = this.spin + (this.ring - 1) * ((Math.PI * 2) / 6);
					const sx = this.cx + Math.cos(a) * 26;
					const sy = this.cy + Math.sin(a) * 26;
					const ang = Math.atan2(p.cy - sy, p.cx - sx);
					this.shoot(
						w,
						new Missile(
							sx,
							sy,
							Math.cos(ang) * 3.4,
							Math.sin(ang) * 3.4,
							"shard",
						),
					);
					sfx.shard();
					this.ring--;
				}
				if (this.ring === 0) this.go("bare");
				else if (this.st > gap * per + 10) this.go("drift");
				break;
			}
			case "orbs":
				drift(w.camY + 30);
				if (this.st % (this.fury ? 5 : 8) === 0 && this.st < 90) {
					const a = this.st * 0.35;
					this.shoot(
						w,
						new Missile(
							this.cx,
							this.cy,
							Math.cos(a) * 1.8,
							Math.sin(a) * 1.8,
							"orb",
						),
					);
				}
				if (this.st > 110) this.go("drift");
				break;
			case "call":
				drift(w.camY + 36);
				if (this.st === 20) {
					sfx.laugh();
					const kinds = ["w", "f", "i", "k", "j"];
					for (const d of [-1, 1]) {
						const x = clamp(p.cx + d * 80, T * 2, L.pw - T * 2);
						const fy = floorAt(w, x, w.camY + 20);
						const e = ENEMY_OF[kinds[Math.floor(Math.random() * kinds.length)]](
							x,
							fy,
						);
						w.add(e);
						w.poof(x, fy - 8);
					}
				}
				if (this.st > 50) this.go("drift");
				break;
			case "bare":
				// むき出し：ゆっくり下りてきて隙を見せる
				this.y += (w.camY + 70 - this.y) * 0.03;
				if (this.fury && this.st % 14 === 0) {
					const a = this.st * 0.5;
					this.shoot(
						w,
						new Missile(
							this.cx,
							this.cy,
							Math.cos(a) * 1.5,
							Math.sin(a) * 1.5,
							"orb",
						),
					);
				}
				if (this.st > (this.fury ? 170 : 220)) this.go("regrow");
				break;
			case "regrow":
				drift(w.camY + 36);
				if (this.st % 10 === 0 && this.ring < 6) {
					this.ring++;
					sfx.shard();
				}
				if (this.ring >= 6) this.go("drift");
				break;
			case "dying":
				this.ring = 0;
				if (this.st % 10 === 0) w.flash(4);
				this.dyingTick(w);
				return;
		}
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		const cx = Math.round(
			this.cx + (this.state === "dying" ? this.jitter(true) : 0),
		);
		const cy = Math.round(this.cy);
		// バリア
		if (this.shielded && this.state !== "sleep") {
			c.strokeStyle = this.t % 8 < 4 ? "#b07aff88" : "#e0a0ff66";
			c.lineWidth = 2;
			c.beginPath();
			c.arc(cx, cy, 18, 0, Math.PI * 2);
			c.stroke();
		}
		// もや
		c.fillStyle = "#3a1d6355";
		c.beginPath();
		c.arc(cx, cy, 15 + Math.sin(this.t * 0.2) * 2, 0, Math.PI * 2);
		c.fill();
		// 本体
		c.fillStyle = this.flashing ? "#ffffff" : "#5a2a9a";
		c.beginPath();
		c.arc(cx, cy, 10, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = this.flashing ? "#ffffff" : "#b07aff";
		c.beginPath();
		c.arc(cx - 2, cy - 2, 6, 0, Math.PI * 2);
		c.fill();
		// 目（ポムを見る）
		const p = w.player;
		const a = Math.atan2(p.cy - cy, p.cx - cx);
		const open = this.state === "bare" || this.state === "roar";
		c.fillStyle = "#14112a";
		c.fillRect(cx - 5, cy - (open ? 3 : 1), 10, open ? 6 : 2);
		c.fillStyle = "#ff4a7a";
		c.fillRect(
			Math.round(cx + Math.cos(a) * 3) - 1,
			cy - (open ? 2 : 1),
			2,
			open ? 4 : 2,
		);
		// 結晶
		for (let i = 0; i < this.ring; i++) {
			const b = this.spin + i * ((Math.PI * 2) / 6);
			const sx = Math.round(cx + Math.cos(b) * 26);
			const sy = Math.round(cy + Math.sin(b) * 26);
			const next =
				this.state === "shards" && i === this.ring - 1 && this.st % 6 < 3;
			c.fillStyle = next ? "#ffffff" : "#b07aff";
			c.beginPath();
			c.moveTo(sx, sy - 5);
			c.lineTo(sx + 3, sy);
			c.lineTo(sx, sy + 5);
			c.lineTo(sx - 3, sy);
			c.fill();
		}
	}
}

// ───────────────── 部屋 ─────────────────

const row = (inner: string): string => `X${inner}X`;
const rep = (s: string, n: number): string[] => Array<string>(n).fill(s);
const dots = (n: number): string => ".".repeat(n);

/** 巨兵・大怪鳥・黒幕の部屋。どれも14行で床は下の2行、真ん中の床には立てる */
export const GIANT_ROOM: Record<"robo" | "roc" | "nox", RoomDef> = {
	robo: {
		sky: "ruins",
		theme: "ruins",
		boss: true,
		rows: [
			"X".repeat(32),
			...rep(row(dots(30)), 6),
			row(".....===......................"),
			...rep(row(dots(30)), 3),
			row("..P....................K......"),
			row("#".repeat(30)),
			"X".repeat(32),
		],
	},
	roc: {
		sky: "sea",
		theme: "beach",
		boss: true,
		rows: [
			"X".repeat(30),
			...rep(row(dots(28)), 6),
			row("....====............====...."),
			...rep(row(dots(28)), 3),
			row("..P..........K.............."),
			row("#".repeat(28)),
			"X".repeat(30),
		],
	},
	nox: {
		sky: "ruins",
		theme: "ruins",
		boss: true,
		rows: [
			"X".repeat(28),
			...rep(row(dots(26)), 6),
			row("...====............====..."),
			...rep(row(dots(26)), 3),
			row("..P..........K............"),
			row("#".repeat(26)),
			"X".repeat(28),
		],
	},
};

/** 黒幕への道：取りつかれた敵が待つ暗い遺跡 */
export const NOX_GATE: RoomDef = {
	sky: "ruins",
	theme: "ruins",
	rows: [
		...rep(dots(44), 5),
		"............o.o.o..............o.o.o........",
		"...........=====..............=====.........",
		...rep(dots(44), 3),
		"..P.....j.....v......x.....b......d...a..D..",
		...rep("#".repeat(44), 3),
	],
};
