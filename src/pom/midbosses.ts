// 中ボス（ステージの途中で画面が止まる戦い）。エリアごとに1体、専用の絵と技。
//
// どの中ボスも：画面の端から飛びこんでくる（飛びこむ間は当たらない）→ほえる→戦い。
//   技の前には予告、後には隙。ポムが手ぶらで吸いこめるものもないときは、吸いこめるものを出す技を選ぶ。
//   倒すとその中ボスのコピーの星とりんごを落とす。
//
// 1ホリドン（草原・ハンマー）：ヘルメットのモグラ。
//   ・もぐる：震えて潜り、土の盛り上がりがポムを追う→止まって揺れたら下から飛び出す。
//   ・つるはし：振り上げて（予告）地面を叩き、左右に地響きが走る（跳び越える）。怒ると2回。
//   ・つちなげ：土くれを3つ投げる（地面で止まると吸いこめる）。
// 2ヤドカリ大将（岬・いし）：大きな巻き貝にすむヤドカリ。
//   ・はさみ：横歩きで近づき、はさみを振り上げて（予告）突き出す。
//   ・からごろ：貝にこもって（攻撃が効かない）ぐるぐる→壁で跳ね返って転がる。止まると目を回す（隙）。
//   ・あわ：泡を3つ（5つ）吹く。ゆっくりポムへ漂う（吸いこめる）。
// 3ユキダルマン（雪山・こおり）：バケツの帽子の雪だるま。
//   ・ゆきだま：雪玉を投げる（地面で止まると吸いこめる）。
//   ・ごろごろ：大きな雪玉になって転がる（予告：その場で回る）。壁で跳ね返り、止まると隙。
//   ・ふぶき：息を吸って（予告）、低い雪と高い雪を交互に吹く（低いのは跳ぶ・高いのは立つ）。
// 4ヒバチン（火山・ほのお）：火のついた石の火鉢。
//   ・ぴょんぴょん：3回跳ねて近づき、着地した所に火が残る。
//   ・ひばしら：床の3か所が赤く光り（予告）、火の柱が立つ。
//   ・ひのこ：火の玉を投げる。冷めると炭（吸いこめる）。
// 5マドウショ（遺跡・まじょ）：目のある魔法の本。ずっと飛んでいる。
//   ・ページ：開いて（予告）ページを扇状に飛ばす。真ん中はあいていて、動かなければ当たらない。
//     壁や床に刺さったページは吸いこめる。
//   ・とじおとし：閉じて（攻撃が効かない）ポムの上へ→斜めに突っこむ。床に刺さって隙。
//   ・ほしのまほう：ポムを追う星を3つ。歩くより遅く、少しで追うのをやめる。
//   ・ページとまほうのあとは、床の近くまで下りてひと休み（隙）。

import { noise, tone } from "../shared/audio";
import { drawSprite, Pix, type Sprite, sprite } from "../shared/pixel";
import { BossBase } from "./bosses";
import { type Ability, MAX_FALL, T, W } from "./consts";
import { Entity } from "./entities";
import { se } from "./sound";
import type { World } from "./world";

export type MidBossKind = "mole" | "hermit" | "snowman" | "brazier" | "tome";

const ROAR_T = 50;
const ENTER_T = 40;

const clamp = (v: number, a: number, b: number): number =>
	Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

const sfx = {
	dig: () => noise({ dur: 0.4, freq: 300, to: 120, q: 0.8, vol: 0.16 }),
	pop: () => tone({ freq: 700, to: 1300, dur: 0.06, type: "sine", vol: 0.06 }),
	snap: () => noise({ dur: 0.08, freq: 2600, q: 2, vol: 0.18 }),
	whoosh: () => noise({ dur: 0.3, freq: 600, to: 2000, q: 1, vol: 0.12 }),
	flame: () => noise({ dur: 0.4, freq: 900, to: 400, q: 0.8, vol: 0.14 }),
	page: () => noise({ dur: 0.1, freq: 3000, to: 1800, q: 2, vol: 0.08 }),
	magic: () =>
		tone({ freq: 880, to: 1760, dur: 0.25, type: "triangle", vol: 0.08 }),
	clank: () =>
		tone({ freq: 900, to: 600, dur: 0.08, type: "square", vol: 0.08 }),
};

/** その列を下へ探して最初に立てる床（px） */
const floorAt = (w: World, x: number, fromY: number): number => {
	const L = w.level;
	for (let ty = Math.max(0, Math.floor(fromY / T)); ty < L.h; ty++)
		if (L.standableAt(x, ty * T + 1)) return ty * T;
	return L.ph;
};

// ───────────────── 出すもの ─────────────────

type ArcLook = "clod" | "snow" | "fire" | "page";

/** 投げるもの。飛んでいる間は危ない。止まると吸いこめる（火は冷めて炭になる） */
class Arc extends Entity {
	private restT = -1;

	constructor(
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		private readonly look: ArcLook,
		private readonly g = 0.18,
	) {
		super();
		this.w = 10;
		this.h = 9;
		this.x = cx - 5;
		this.y = cy - 4;
		this.vx = vx;
		this.vy = vy;
		this.harmful = true;
		this.enemy = true;
		this.breaksOnTouch = true;
		this.foe = true;
		this.inhalable = true;
		this.shot = true;
		this.points = 0;
		this.layer = 2;
	}

	private calm(): void {
		this.harmful = false;
		this.enemy = false;
		this.breaksOnTouch = false;
		this.shot = false;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		if (this.restT >= 0) {
			this.restT++;
			if (this.look !== "page") {
				this.vy = Math.min(this.vy + 0.2, MAX_FALL);
				this.vx *= 0.8;
				w.moveBody(this);
			}
			if (this.look === "fire" && this.restT === 40) {
				this.calm();
				w.steam(this.cx, this.y);
			}
			if (this.restT > 480) {
				this.dead = true;
				w.sparkle(this.cx, this.cy, 2);
			}
			this.fallOut(w);
			return;
		}
		this.vy = Math.min(this.vy + this.g, MAX_FALL);
		if (this.look === "page") {
			// ページはまっすぐ飛んで壁に刺さる
			this.x += this.vx;
			this.y += this.vy;
			const L = w.level;
			if (L.solid(Math.floor(this.cx / T), Math.floor(this.cy / T))) {
				this.x -= this.vx;
				this.y -= this.vy;
				this.restT = 0;
				this.calm();
			}
		} else {
			const r = w.moveBody(this);
			if (r.wallX) this.vx = -this.vx * 0.4;
			if (this.onGround) {
				this.restT = 0;
				if (this.look === "fire") {
					w.add(new Patch(this.cx, this.bottom, 70));
					w.ember(this.cx, this.y);
				} else this.calm();
			}
		}
		if (this.t > 400) this.dead = true;
		this.fallOut(w);
	}

	die(w: World): void {
		this.dead = true;
		const c =
			this.look === "clod"
				? "#8a5a3a"
				: this.look === "snow"
					? "#ffffff"
					: this.look === "fire"
						? "#ff7a2a"
						: "#f0e8d0";
		w.debris(this.cx, this.cy, c, 4);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.restT > 420 && this.t % 6 < 3) return;
		const x = Math.round(this.x);
		const y = Math.round(this.y);
		switch (this.look) {
			case "clod":
				c.fillStyle = "#2a1a10";
				c.fillRect(x, y + 1, 10, 8);
				c.fillStyle = "#8a5a3a";
				c.fillRect(x + 1, y + 2, 8, 6);
				c.fillStyle = "#6fd36a";
				c.fillRect(x + 2, y + 1, 3, 2);
				break;
			case "snow":
				c.fillStyle = "#8ab0d0";
				c.beginPath();
				c.arc(x + 5, y + 5, 5, 0, Math.PI * 2);
				c.fill();
				c.fillStyle = "#ffffff";
				c.beginPath();
				c.arc(x + 4.5, y + 4.5, 4, 0, Math.PI * 2);
				c.fill();
				break;
			case "fire":
				if (this.harmful) {
					c.fillStyle = this.t % 6 < 3 ? "#ff7a2a" : "#ffd84a";
					c.beginPath();
					c.arc(x + 5, y + 5, 5, 0, Math.PI * 2);
					c.fill();
					c.fillStyle = "#fff4a0";
					c.fillRect(x + 3, y + 3, 3, 3);
				} else {
					c.fillStyle = "#2a2028";
					c.fillRect(x + 1, y + 2, 8, 7);
					c.fillStyle = "#5a4a50";
					c.fillRect(x + 2, y + 3, 4, 3);
				}
				break;
			case "page":
				c.save();
				c.translate(x + 5, y + 4);
				if (this.restT < 0) c.rotate(this.t * 0.4);
				c.fillStyle = "#2a1d40";
				c.fillRect(-6, -5, 12, 10);
				c.fillStyle = "#f0e8d0";
				c.fillRect(-5, -4, 10, 8);
				c.fillStyle = "#a89878";
				c.fillRect(-3, -2, 6, 1);
				c.fillRect(-3, 1, 5, 1);
				c.restore();
				break;
		}
	}
}

/** 床に残る火（しばらく危ない） */
class Patch extends Entity {
	constructor(
		cx: number,
		bottom: number,
		private readonly life: number,
	) {
		super();
		this.w = 12;
		this.h = 8;
		this.x = cx - 6;
		this.y = bottom - 8;
		this.harmful = true;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		if (this.t % 10 === 0) w.ember(this.cx, this.y);
		if (this.t > this.life) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		const f = Math.floor(this.t / 4) % 2;
		const x = Math.round(this.x);
		const b = Math.round(this.bottom);
		c.fillStyle = "#e04a2a";
		c.fillRect(x, b - 4 - f, 12, 4 + f);
		c.fillStyle = "#ffb03a";
		c.fillRect(x + 2, b - 6 + f, 3, 4);
		c.fillRect(x + 7, b - 5 - f, 3, 3);
	}
}

/** 床を走る地響き（跳び越える） */
class Shock extends Entity {
	constructor(cx: number, bottom: number, vx: number) {
		super();
		this.w = 10;
		this.h = 10;
		this.x = cx - 5;
		this.y = bottom - 10;
		this.vx = vx;
		this.harmful = true;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		this.x += this.vx;
		const L = w.level;
		const ahead = this.vx > 0 ? this.x + this.w : this.x;
		if (
			L.solid(Math.floor(ahead / T), Math.floor(this.cy / T)) ||
			!L.standableAt(this.cx, this.bottom + 2) ||
			this.t > 160
		)
			this.dead = true;
		if (this.t % 4 === 0) w.dust(this.cx, this.bottom);
	}

	draw(c: CanvasRenderingContext2D): void {
		const h = 7 + (this.t % 6 < 3 ? 2 : 0);
		const x = Math.round(this.x);
		const b = Math.round(this.bottom);
		c.fillStyle = "#8a5a3a";
		c.fillRect(x, b - h, this.w, h);
		c.fillStyle = "#c8a070";
		c.fillRect(x + 2, b - h, this.w - 4, 2);
	}
}

/** 火の柱（予告の光→柱） */
class Pillar extends Entity {
	constructor(
		cx: number,
		private readonly floor: number,
		private readonly warn: number,
	) {
		super();
		this.w = 14;
		this.h = 44;
		this.x = cx - 7;
		this.y = floor - 44;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		this.harmful = this.t > this.warn && this.t < this.warn + 34;
		if (this.t === this.warn) {
			sfx.flame();
			w.shake(4, 1);
		}
		if (this.t > this.warn + 40) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		const x = Math.round(this.x);
		if (this.t <= this.warn) {
			if (this.t % 8 < 5) {
				c.fillStyle = "#ff4a2a";
				c.fillRect(x, this.floor - 3, this.w, 3);
				c.fillStyle = "#ffb03a";
				c.fillRect(x + 4, this.floor - 6, 6, 2);
			}
			return;
		}
		const k = Math.min(1, (this.t - this.warn) / 6);
		const h = Math.round(this.h * k * (this.t > this.warn + 30 ? 0.6 : 1));
		const f = this.t % 4 < 2 ? 1 : 0;
		c.fillStyle = "#e04a2a";
		c.fillRect(x - f, this.floor - h, this.w + f * 2, h);
		c.fillStyle = "#ffb03a";
		c.fillRect(x + 3, this.floor - h + 4, this.w - 6, h - 4);
		c.fillStyle = "#fff4a0";
		c.fillRect(x + 5, this.floor - h + 10, this.w - 10, Math.max(0, h - 14));
	}
}

/** 漂う泡（ポムへゆっくり。吸いこめる） */
class Bubble extends Entity {
	constructor(cx: number, cy: number, vx: number) {
		super();
		this.w = 10;
		this.h = 10;
		this.x = cx - 5;
		this.y = cy - 5;
		this.vx = vx;
		this.vy = -0.3;
		this.harmful = true;
		this.enemy = true;
		this.breaksOnTouch = true;
		this.foe = true;
		this.inhalable = true;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		const p = w.player;
		this.vx += clamp((p.cx - this.cx) * 0.002, -0.03, 0.03);
		this.vy += clamp((p.cy - this.cy) * 0.002, -0.03, 0.03);
		this.vx = clamp(this.vx, -1, 1);
		this.vy = clamp(this.vy, -0.7, 0.7);
		this.x += this.vx;
		this.y += this.vy + Math.sin(this.t * 0.1) * 0.2;
		if (this.t > 320) this.die(w);
	}

	die(w: World): void {
		this.dead = true;
		sfx.pop();
		w.sparkle(this.cx, this.cy, 2);
	}

	draw(c: CanvasRenderingContext2D): void {
		const cx = Math.round(this.cx);
		const cy = Math.round(this.cy);
		c.strokeStyle = "#c8f0ff";
		c.lineWidth = 1;
		c.beginPath();
		c.arc(cx, cy, 5, 0, Math.PI * 2);
		c.stroke();
		c.fillStyle = "#c8f0ff55";
		c.fill();
		c.fillStyle = "#ffffff";
		c.fillRect(cx - 3, cy - 3, 2, 2);
	}
}

/** まっすぐ飛ぶ雪（ふぶき）・ポムを追う星（まほう） */
class Dart extends Entity {
	constructor(
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		private readonly look: "flake" | "star",
	) {
		super();
		this.w = 8;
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
		// 星：歩く（1.5）より遅く、少しで追うのをやめる。走ればふりきれる
		if (this.look === "star" && this.t < 50) {
			const p = w.player;
			const a = Math.atan2(p.cy - this.cy, p.cx - this.cx);
			this.vx += Math.cos(a) * 0.06;
			this.vy += Math.sin(a) * 0.06;
			const s = Math.hypot(this.vx, this.vy);
			if (s > 1.2) {
				this.vx *= 1.2 / s;
				this.vy *= 1.2 / s;
			}
		}
		this.x += this.vx;
		this.y += this.vy;
		const L = w.level;
		if (
			L.solid(Math.floor(this.cx / T), Math.floor(this.cy / T)) ||
			this.t > 240
		)
			this.die(w);
	}

	die(w: World): void {
		this.dead = true;
		w.sparkle(this.cx, this.cy, 1);
	}

	draw(c: CanvasRenderingContext2D): void {
		const cx = Math.round(this.cx);
		const cy = Math.round(this.cy);
		if (this.look === "flake") {
			c.fillStyle = "#ffffff";
			c.fillRect(cx - 3, cy, 7, 1);
			c.fillRect(cx, cy - 3, 1, 7);
			c.fillStyle = "#c8e8ff";
			c.fillRect(cx - 1, cy - 1, 3, 3);
			return;
		}
		c.fillStyle = this.t % 6 < 3 ? "#ffe14d" : "#ff9ec4";
		c.beginPath();
		for (let i = 0; i < 10; i++) {
			const r = i % 2 === 0 ? 5 : 2.2;
			const a = -Math.PI / 2 + (i * Math.PI) / 5 + this.t * 0.1;
			c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
		}
		c.fill();
	}
}

/** 体の前の見えない当たり（はさみ） */
class Reach extends Entity {
	constructor(
		private readonly owner: Entity & { dir: number },
		private readonly len: number,
		private readonly life: number,
	) {
		super();
		this.w = len;
		this.h = 14;
		this.harmful = true;
		this.follow();
	}

	private follow(): void {
		const o = this.owner;
		this.x = o.dir > 0 ? o.x + o.w : o.x - this.len;
		this.y = o.bottom - 18;
	}

	update(): void {
		this.t++;
		this.follow();
		if (this.t > this.life || this.owner.dead) this.dead = true;
	}

	draw(): void {}
}

// ───────────────── 絵 ─────────────────

const OL = "#2a1a10";

const shade =
	(body: string, sh: string, hi: string) =>
	(nx: number, ny: number): string => {
		if (nx * 0.55 + ny * 0.85 > 0.6) return sh;
		if ((nx + 0.42) ** 2 + (ny + 0.5) ** 2 < 0.05) return hi;
		return body;
	};

const cache = new Map<string, Sprite>();
const memo = (key: string, make: () => Sprite): Sprite => {
	let s = cache.get(key);
	if (!s) {
		s = make();
		cache.set(key, s);
	}
	return s;
};

const done = (p: Pix, white: boolean, ax: number, ay: number, ol = OL) => {
	p.outline(ol);
	return sprite(white ? p.silhouette("#ffffff") : p, ax, ay);
};

/** バツの目（目を回す） */
const xEye = (p: Pix, x: number, y: number) => {
	p.set(x, y, "#1a1c28")
		.set(x + 2, y, "#1a1c28")
		.set(x + 1, y + 1, "#1a1c28")
		.set(x, y + 2, "#1a1c28")
		.set(x + 2, y + 2, "#1a1c28");
};

type MolePose = "stand" | "raise" | "slam" | "dizzy";
const moleSprite = (pose: MolePose, white: boolean): Sprite =>
	memo(`mole:${pose}:${white}`, () => {
		const p = new Pix(48, 44);
		const cx = 26;
		const by = 42;
		const wood = "#6a4a2a";
		const steel = "#8a94a8";
		// つるはし（体の後ろ）
		if (pose === "raise") {
			p.line(cx + 6, by - 16, cx + 12, 4, wood).line(
				cx + 7,
				by - 16,
				cx + 13,
				4,
				wood,
			);
			p.rect(cx + 4, 0, 18, 6, steel).rect(cx + 4, 0, 18, 2, "#c8d0e0");
		}
		if (pose === "stand" || pose === "dizzy") {
			p.line(cx + 10, by - 8, cx + 16, by - 28, wood).line(
				cx + 11,
				by - 8,
				cx + 17,
				by - 28,
				wood,
			);
			p.rect(cx + 10, by - 34, 14, 6, steel).rect(
				cx + 10,
				by - 34,
				14,
				2,
				"#c8d0e0",
			);
		}
		// 足
		p.ellipse(cx - 8, by - 2, 5, 2.6, "#5a3a24").ellipse(
			cx + 8,
			by - 2,
			5,
			2.6,
			"#5a3a24",
		);
		// 体
		p.ellipse(cx, by - 14, 15, 13, shade("#8a5a3a", "#5a3a24", "#b07a50"));
		p.ellipse(cx - 5, by - 11, 8, 7, "#e0c090");
		// 鼻
		p.ellipse(cx - 15, by - 16, 4.5, 3.2, "#ff9ec4");
		p.rect(cx - 20, by - 17, 2, 2, "#6a1f3a");
		// 目
		if (pose === "dizzy") {
			xEye(p, cx - 11, by - 23);
			xEye(p, cx - 6, by - 23);
		} else {
			p.rect(cx - 11, by - 22, 3, 1, "#1a1c28").rect(
				cx - 6,
				by - 22,
				3,
				1,
				"#1a1c28",
			);
			if (pose === "raise")
				p.set(cx - 12, by - 23, "#1a1c28").set(cx - 4, by - 23, "#1a1c28");
		}
		// ヘルメット
		p.ellipse(cx - 1, by - 25, 13, 8, (_nx, ny) =>
			ny > 0.05 ? null : "#ffd84a",
		);
		p.rect(cx - 15, by - 26, 28, 2, "#e0a820");
		p.rect(cx - 9, by - 32, 5, 4, "#fff4a0");
		// 爪
		p.ellipse(cx - 13, by - 6, 5, 3.5, "#f0e0c0");
		p.line(cx - 17, by - 6, cx - 12, by - 6, "#b8a080");
		// 叩きつけ：つるはしは前の地面
		if (pose === "slam") {
			p.line(cx - 10, by - 12, cx - 22, by - 4, wood).line(
				cx - 10,
				by - 11,
				cx - 22,
				by - 3,
				wood,
			);
			p.rect(cx - 26, by - 9, 6, 9, steel).rect(
				cx - 26,
				by - 9,
				2,
				9,
				"#c8d0e0",
			);
		}
		return done(p, white, cx, by + 1);
	});

type HermitPose = "stand" | "snap" | "shell" | "dizzy";
const hermitSprite = (pose: HermitPose, white: boolean): Sprite =>
	memo(`hermit:${pose}:${white}`, () => {
		const p = new Pix(52, 42);
		const cx = 28;
		const by = 40;
		const red = "#e05a3a";
		if (pose !== "shell") {
			// 足
			for (const dx of [-14, -8, -2])
				p.line(cx + dx, by - 10, cx + dx - 3, by - 1, "#b03a2a").line(
					cx + dx + 1,
					by - 10,
					cx + dx - 2,
					by - 1,
					"#b03a2a",
				);
			// 体
			p.ellipse(cx - 8, by - 12, 10, 7, shade(red, "#b03a2a", "#ff9a7a"));
			// 目の茎
			p.line(cx - 12, by - 17, cx - 14, by - 27, "#b03a2a").line(
				cx - 7,
				by - 17,
				cx - 8,
				by - 28,
				"#b03a2a",
			);
			for (const [ex, ey] of [
				[cx - 14, by - 29],
				[cx - 8, by - 30],
			]) {
				p.ellipse(ex, ey, 2.6, 2.6, "#ffffff");
				if (pose === "dizzy")
					p.set(ex, ey, "#1a1c28")
						.set(ex - 1, ey - 1, "#1a1c28")
						.set(ex + 1, ey + 1, "#1a1c28");
				else p.rect(ex - 1, ey, 2, 2, "#1a1c28");
			}
			// 大きなはさみ
			if (pose === "snap") {
				p.line(cx - 14, by - 12, cx - 30, by - 14, "#b03a2a").line(
					cx - 14,
					by - 11,
					cx - 30,
					by - 13,
					"#b03a2a",
				);
				p.ellipse(cx - 34, by - 15, 6, 4, shade(red, "#b03a2a", "#ff9a7a"));
				p.poly(
					[
						[cx - 40, by - 20],
						[cx - 32, by - 18],
						[cx - 40, by - 17],
					],
					"#ff9a7a",
				);
			} else {
				p.ellipse(cx - 20, by - 14, 6, 6, shade(red, "#b03a2a", "#ff9a7a"));
				p.rect(cx - 26, by - 15, 5, 1, "#7a2018");
			}
		}
		// 巻き貝
		const sx = cx + 6;
		const sy = by - 17;
		p.ellipse(sx, sy, 15, 15, shade("#e8a0b0", "#c07080", "#ffe0e8"));
		p.ellipse(sx + 1, sy - 1, 10, 10, "#c07080");
		p.ellipse(sx + 1, sy - 1, 8, 8, "#e8a0b0");
		p.ellipse(sx + 2, sy - 2, 5, 5, "#c07080");
		p.ellipse(sx + 2, sy - 2, 3, 3, "#e8a0b0");
		for (const dx of [-8, 0, 8])
			p.poly(
				[
					[sx + dx - 3, sy - 13],
					[sx + dx, sy - 19],
					[sx + dx + 3, sy - 13],
				],
				"#ffe0e8",
			);
		if (pose === "shell") p.ellipse(sx - 11, sy + 5, 4, 6, "#3a2030");
		return done(p, white, cx, by + 1);
	});

type SnowPose = "stand" | "throw" | "breath" | "dizzy";
const snowSprite = (pose: SnowPose, white: boolean): Sprite =>
	memo(`snow:${pose}:${white}`, () => {
		const p = new Pix(44, 52);
		const cx = 22;
		const by = 50;
		const sn = shade("#ffffff", "#c8dcf0", "#ffffff");
		const twig = "#6a4a2a";
		// 腕の枝
		p.line(cx + 10, by - 18, cx + 18, by - 26, twig);
		if (pose === "throw") {
			p.line(cx - 10, by - 18, cx - 14, by - 38, twig);
			p.ellipse(cx - 14, by - 42, 4.5, 4.5, "#ffffff");
		} else p.line(cx - 10, by - 18, cx - 20, by - 24, twig);
		// 体と頭
		p.ellipse(cx, by - 12, 13, 12, sn);
		p.ellipse(cx, by - 31, 9, 8, sn);
		// ボタン
		p.rect(cx - 1, by - 16, 2, 2, "#3a3a48").rect(
			cx - 1,
			by - 10,
			2,
			2,
			"#3a3a48",
		);
		// マフラー
		p.rect(cx - 9, by - 24, 18, 3, "#e04a5a").rect(
			cx + 4,
			by - 23,
			3,
			8,
			"#e04a5a",
		);
		// バケツ
		p.rect(cx - 6, by - 46, 13, 8, "#3a5aa0").rect(
			cx - 8,
			by - 39,
			17,
			2,
			"#2a4080",
		);
		// 目・鼻・口
		if (pose === "dizzy") {
			xEye(p, cx - 6, by - 35);
			xEye(p, cx - 1, by - 35);
		} else
			p.rect(cx - 5, by - 34, 2, 2, "#1a1c28").rect(
				cx,
				by - 34,
				2,
				2,
				"#1a1c28",
			);
		p.poly(
			[
				[cx - 3, by - 31],
				[cx - 14, by - 30],
				[cx - 3, by - 28],
			],
			"#ff8a2a",
		);
		if (pose === "breath") p.ellipse(cx - 3, by - 26, 2.4, 2, "#1a1c28");
		else for (const dx of [-5, -3, -1]) p.set(cx + dx, by - 26, "#3a3a48");
		return done(p, white, cx, by + 1, "#3a4a6a");
	});

/** ごろごろの大きな雪玉（回して描く） */
const snowBall = (white: boolean): Sprite =>
	memo(`snowball:${white}`, () => {
		const p = new Pix(32, 32);
		p.ellipse(16, 16, 14, 14, shade("#ffffff", "#c8dcf0", "#ffffff"));
		p.rect(3, 14, 26, 3, "#e04a5a");
		p.poly(
			[
				[16, 4],
				[11, -1],
				[18, 3],
			],
			"#ff8a2a",
		);
		p.rect(9, 8, 2, 2, "#1a1c28").rect(20, 9, 2, 2, "#1a1c28");
		p.rect(14, 22, 2, 2, "#3a3a48");
		return done(p, white, 16, 16, "#3a4a6a");
	});

type BrazierPose = "stand" | "big" | "squash" | "dizzy";
const brazierSprite = (pose: BrazierPose, f: number, white: boolean): Sprite =>
	memo(`brazier:${pose}:${f}:${white}`, () => {
		const p = new Pix(44, 66);
		const cx = 22;
		const by = 64;
		const sq = pose === "squash" ? 3 : 0;
		const top = by - 26 + sq;
		// 火
		const s = pose === "big" ? 1.5 : pose === "dizzy" ? 0.4 : 1;
		const fl = (k: number, c: string) => {
			const h = (n: number) => top - n * s * k - (f ? 2 : 0);
			p.poly(
				[
					[cx - 13 * k, top + 1],
					[cx - 9 * k, h(12)],
					[cx - 4 * k, h(8)],
					[cx + 1 * k, h(f ? 22 : 18)],
					[cx + 5 * k, h(10)],
					[cx + 9 * k, h(f ? 13 : 16)],
					[cx + 13 * k, top + 1],
				],
				c,
			);
		};
		fl(1, "#e04a2a");
		fl(0.7, "#ff9a2a");
		fl(0.4, "#ffe14d");
		// 足
		p.rect(cx - 11, by - 7, 4, 7, "#4a4450").rect(
			cx + 7,
			by - 7,
			4,
			7,
			"#4a4450",
		);
		// 火鉢
		p.poly(
			[
				[cx - 15, top],
				[cx + 15, top],
				[cx + 11, by - 5],
				[cx - 11, by - 5],
			],
			"#6a6470",
		);
		p.poly(
			[
				[cx + 6, top],
				[cx + 15, top],
				[cx + 11, by - 5],
				[cx + 4, by - 5],
			],
			"#4a4450",
		);
		p.rect(cx - 17, top - 2, 34, 4, "#8a8494").rect(
			cx - 17,
			top - 2,
			34,
			1,
			"#b0aab8",
		);
		// 顔（光る目）
		const ey = top + 6;
		if (pose === "dizzy") {
			xEye(p, cx - 9, ey);
			xEye(p, cx - 3, ey);
		} else {
			p.rect(cx - 9, ey, 3, 3, "#ffb03a").rect(cx - 3, ey, 3, 3, "#ffb03a");
			p.set(cx - 9, ey, "#fff4a0").set(cx - 3, ey, "#fff4a0");
		}
		p.rect(cx - 7, ey + 6, 5, 1, "#2a2028");
		return done(p, white, cx, by + 1, "#1a1418");
	});

type TomePose = "open" | "flap" | "closed" | "dizzy";
const tomeSprite = (pose: TomePose, white: boolean): Sprite =>
	memo(`tome:${pose}:${white}`, () => {
		const p = new Pix(48, 40);
		const cx = 24;
		const cy = 20;
		const cover = "#6a3aa0";
		const gold = "#e0b84a";
		if (pose === "closed") {
			p.rect(cx - 12, cy - 15, 24, 30, cover);
			p.rect(cx - 10, cy - 13, 20, 26, "#5a2a90");
			p.rect(cx - 12, cy - 15, 24, 2, gold).rect(cx - 12, cy + 13, 24, 2, gold);
			p.rect(cx - 12, cy - 15, 2, 30, gold);
			// 閉じた目
			p.line(cx - 6, cy, cx + 6, cy, "#ff4a7a");
			p.set(cx - 7, cy - 1, "#ff4a7a").set(cx + 7, cy - 1, "#ff4a7a");
			return done(p, white, cx, cy, "#1a1028");
		}
		const up = pose === "flap" ? 5 : 0;
		const page = "#f0e8d0";
		// 左右のページ（下に表紙がのぞく）
		p.poly(
			[
				[cx - 1, cy - 9],
				[cx - 22, cy - 13 - up],
				[cx - 22, cy + 9],
				[cx - 1, cy + 11],
			],
			cover,
		);
		p.poly(
			[
				[cx + 1, cy - 9],
				[cx + 22, cy - 13 - up],
				[cx + 22, cy + 9],
				[cx + 1, cy + 11],
			],
			cover,
		);
		p.poly(
			[
				[cx - 1, cy - 10],
				[cx - 20, cy - 14 - up],
				[cx - 20, cy + 7],
				[cx - 1, cy + 9],
			],
			page,
		);
		p.poly(
			[
				[cx + 1, cy - 10],
				[cx + 20, cy - 14 - up],
				[cx + 20, cy + 7],
				[cx + 1, cy + 9],
			],
			page,
		);
		for (let i = 0; i < 4; i++) {
			const y = cy - 7 + i * 4;
			p.line(cx - 17, y - up + i, cx - 5, y, "#a89878");
			p.line(cx + 5, y, cx + 17, y - up + i, "#a89878");
		}
		p.rect(cx - 1, cy - 10, 2, 21, "#4a2a70");
		// 真ん中の目
		p.ellipse(cx, cy - 1, 5, 4, "#ffffff");
		if (pose === "dizzy") xEye(p, cx - 1, cy - 2);
		else p.rect(cx - 1, cy - 3, 3, 4, "#ff4a7a");
		return done(p, white, cx, cy, "#1a1028");
	});

// ───────────────── 中ボスのもと ─────────────────

abstract class MidBase<S extends string> extends BossBase<S | "dizzy"> {
	abstract readonly drop: Ability;
	private ex0 = 0;
	private ey0 = 0;
	private ex1 = 0;
	private ey1 = 0;
	constructor(cx: number, bottom: number, w: number, h: number, hp: number) {
		super(cx, bottom, w, h, hp);
		this.points = 3000;
	}

	/** sleep の間：画面の端から飛びこむ。着いたらほえる */
	protected enter(w: World, fly = false): void {
		if (this.st === 1) {
			this.ex1 = this.x;
			this.ey1 = this.y;
			// 戦う場所の外から（カメラがまだ寄っている途中でも）
			const a = w.arena;
			const side = this.cx > (a.x0 + a.x1) / 2 ? 1 : -1;
			this.ex0 = side > 0 ? a.x1 + 8 : a.x0 - this.w - 8;
			this.ey0 = fly ? this.y : this.y - 24;
			this.dir = -side;
			this.hide(true);
		}
		const k = Math.min(1, this.st / ENTER_T);
		this.x = lerp(this.ex0, this.ex1, k);
		this.y =
			lerp(this.ey0, this.ey1, k) - (fly ? 0 : Math.sin(Math.PI * k) * 44);
		if (k >= 1) {
			this.hide(false);
			if (!fly) {
				w.shake(16, 3);
				se.stomp();
				w.dust(this.x, this.bottom);
				w.dust(this.x + this.w, this.bottom);
			}
			this.go("roar");
			se.roar();
		}
	}

	protected fall(w: World, g = 0.3): { wallX: boolean; wallY: boolean } {
		this.vy = Math.min(this.vy + g, 7);
		const r = w.moveBody(this);
		// 戦う場所の端は壁（転がる技で画面の外へ出ていかない。端で跳ね返る）
		let wall = r.wallX;
		const lk = w.lock;
		if (lk && !this.hidden && this.state !== "dying") {
			if (this.x < lk.x0) {
				this.x = lk.x0;
				wall = true;
			} else if (this.x + this.w > lk.x1) {
				this.x = lk.x1 - this.w;
				wall = true;
			}
		}
		this.fallOut(w);
		return { wallX: wall, wallY: r.wallY };
	}

	/** 固いマスに重なっているか */
	protected inWall(w: World, x = this.x, y = this.y): boolean {
		const L = w.level;
		const tx0 = Math.floor(x / T);
		const tx1 = Math.floor((x + this.w - 1) / T);
		const ty0 = Math.floor(y / T);
		const ty1 = Math.floor((y + this.h - 1) / T);
		for (let ty = ty0; ty <= ty1; ty++)
			for (let tx = tx0; tx <= tx1; tx++) if (L.solid(tx, ty)) return true;
		return false;
	}

	/** 天井や壁にめりこんだら、いちばん近い空きへずらす（めりこむと攻撃が当たらない） */
	protected unstick(w: World): void {
		if (!this.inWall(w)) return;
		for (let d = 1; d <= T * 4; d++)
			for (const [dx, dy] of [
				[0, d],
				[-d, 0],
				[d, 0],
				[0, -d],
			]) {
				if (!this.inWall(w, this.x + dx, this.y + dy)) {
					this.x += dx;
					this.y += dy;
					return;
				}
			}
	}

	/** 真上の天井の下の端（天井がなければ -Infinity） */
	protected ceilingAt(w: World, fromY = this.cy): number {
		const L = w.level;
		const tx0 = Math.floor(this.x / T);
		const tx1 = Math.floor((this.x + this.w - 1) / T);
		for (let ty = Math.floor(fromY / T); ty >= 0; ty--)
			for (let tx = tx0; tx <= tx1; tx++)
				if (L.solid(tx, ty)) return (ty + 1) * T;
		return Number.NEGATIVE_INFINITY;
	}

	protected commonTick(w: World): boolean {
		switch (this.state) {
			case "roar":
				this.face(w);
				this.vx = 0;
				if (this.st > ROAR_T) this.go("idle" as S);
				this.fall(w);
				return true;
			case "dizzy":
				this.vx *= 0.85;
				if (this.st > (this.fury ? 40 : 60)) this.go("idle" as S);
				this.fall(w);
				return true;
			case "dying":
				this.vx = 0;
				this.dyingTick(w);
				return true;
		}
		return false;
	}

	/** ぐるぐるの星（目を回している） */
	protected stars(c: CanvasRenderingContext2D): void {
		if (this.state !== "dizzy") return;
		c.fillStyle = "#ffe14d";
		for (let i = 0; i < 3; i++) {
			const a = this.t * 0.15 + (i * Math.PI * 2) / 3;
			c.fillRect(
				Math.round(this.cx + Math.cos(a) * 10),
				Math.round(this.y - 4 + Math.sin(a) * 3),
				2,
				2,
			);
		}
	}
}

// ───────────────── 1ホリドン ─────────────────

type MoleState = "idle" | "dig" | "pound" | "throw";

class Mole extends MidBase<MoleState> {
	readonly drop: Ability = "hammer";
	private under = false;
	private pounds = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 26, 24, hp);
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		if (this.state === "sleep") {
			this.enter(w);
			return;
		}
		if (this.commonTick(w)) return;
		switch (this.state) {
			case "idle":
				this.vx = 0;
				this.face(w);
				if (this.st > (this.angry ? 24 : 40)) {
					this.pounds = this.angry ? 2 : 1;
					this.go(
						this.pick(
							w,
							["dig", "throw", "pound", "throw"] as MoleState[],
							(s) => s === "throw" || s === "dig",
							"throw",
						),
					);
				}
				break;
			case "dig":
				// 0〜20：震えて潜る→盛り上がりが追う→揺れて→飛び出す
				if (this.st === 20) {
					this.under = true;
					this.hide(true);
					sfx.dig();
				}
				if (this.under) {
					const chase = this.fury ? 60 : 80;
					if (this.st < chase) {
						this.vx = clamp((p.cx - this.cx) * 0.08, -2, 2);
						if (this.st % 4 === 0) w.dust(this.cx, this.bottom);
					} else this.vx = 0;
					// 潜っている間も戦う場所の中、壁のない所だけ
					const x0 = this.x;
					this.x += this.vx;
					const lk = w.lock;
					if (lk) this.x = clamp(this.x, lk.x0, lk.x1 - this.w);
					if (this.inWall(w)) this.x = x0;
					if (this.st === chase + (this.fury ? 10 : 18)) {
						this.under = false;
						this.hide(false);
						this.unstick(w);
						this.vy = -6;
						w.shake(10, 2);
						sfx.dig();
						for (const d of [-1, 0, 1])
							this.shoot(w, new Arc(this.cx, this.y, d * 1.6, -3.5, "clod"));
					}
					return;
				}
				if (this.st > 20 && this.onGround && this.vy >= 0) this.go("dizzy");
				break;
			case "pound":
				this.vx = 0;
				if (this.st === 1) this.face(w);
				if (this.st === (this.fury ? 16 : 26)) {
					w.shake(12, 3);
					se.stomp();
					for (const d of [-1, 1])
						this.shoot(w, new Shock(this.cx + d * 16, this.bottom, d * 2.4));
				}
				if (this.st > (this.fury ? 36 : 50)) {
					if (--this.pounds > 0) this.st = 0;
					else this.go("idle");
				}
				break;
			case "throw":
				this.vx = 0;
				if (this.st === 1) this.face(w);
				if ([16, 28, 40].includes(this.st)) {
					const dx = p.cx - this.cx;
					this.shoot(
						w,
						new Arc(
							this.cx + this.dir * 10,
							this.y + 4,
							clamp(dx / 50, -3, 3),
							-4.2,
							"clod",
						),
					);
					se.throwRock();
				}
				if (this.st > 60) this.go("idle");
				break;
		}
		this.fall(w);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.state === "sleep" && this.st < 2) return;
		if (this.under) {
			// 土の盛り上がり（飛び出す前は揺れる）
			const jit = this.vx === 0 && this.st % 4 < 2 ? 1 : 0;
			const x = Math.round(this.cx) + jit;
			const b = Math.round(this.bottom);
			c.fillStyle = "#5a3a24";
			c.fillRect(x - 10, b - 4, 20, 4);
			c.fillStyle = "#8a5a3a";
			c.fillRect(x - 7, b - 7, 14, 4);
			c.fillStyle = "#ffd84a";
			c.fillRect(x - 3, b - 9, 6, 2);
			return;
		}
		let pose: MolePose = "stand";
		if (this.state === "dizzy" || this.state === "dying") pose = "dizzy";
		else if (this.state === "pound")
			pose = this.st < (this.fury ? 16 : 26) ? "raise" : "slam";
		else if (this.state === "throw" || this.state === "roar") pose = "raise";
		const jit = this.state === "dig" && this.st < 20 ? this.jitter(true) : 0;
		const dy =
			this.state === "dig" && this.st < 20 ? Math.floor(this.st / 5) : 0;
		drawSprite(
			c,
			moleSprite(pose, this.flashing),
			this.cx + jit,
			this.bottom + 1 + dy,
			this.dir > 0,
		);
		this.stars(c);
	}
}

// ───────────────── 2ヤドカリ大将 ─────────────────

type HermitState = "idle" | "snap" | "roll" | "bubble";

class Hermit extends MidBase<HermitState> {
	readonly drop: Ability = "stone";
	private bounces = 0;
	private spin = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 28, 26, hp);
	}

	private get inShell(): boolean {
		return this.state === "roll";
	}

	hurt(w: World, dmg: number, fromX: number): boolean {
		if (this.inShell && this.active) {
			if (this.invT === 0) {
				sfx.clank();
				w.sparkle(this.cx, this.cy, 2);
				this.invT = 8;
			}
			return false;
		}
		return super.hurt(w, dmg, fromX);
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		if (this.state === "sleep") {
			this.enter(w);
			return;
		}
		if (this.commonTick(w)) return;
		switch (this.state) {
			case "idle":
				this.vx = 0;
				this.face(w);
				if (this.st > (this.angry ? 24 : 40))
					this.go(
						this.pick(
							w,
							["snap", "bubble", "roll", "snap"] as HermitState[],
							(s) => s === "bubble",
							"bubble",
						),
					);
				break;
			case "snap": {
				const walk = 46;
				const wind = this.fury ? 12 : 20;
				if (this.st < walk && Math.abs(p.cx - this.cx) > 40) {
					this.face(w);
					this.vx = this.dir * 1.6;
				} else if (this.st < walk) this.st = walk;
				else if (this.st < walk + wind) this.vx = 0;
				else if (this.st === walk + wind) {
					sfx.snap();
					this.vx = this.dir * 2.4;
					this.shoot(w, new Reach(this, 22, 10));
				} else {
					this.vx *= 0.8;
					if (this.st > walk + wind + 30) this.go("idle");
				}
				break;
			}
			case "roll": {
				const wind = this.fury ? 20 : 32;
				if (this.st === 1) {
					this.face(w);
					this.bounces = this.fury ? 3 : 2;
					se.roar();
				}
				if (this.st < wind) {
					this.vx = 0;
					this.spin += 0.3;
				} else {
					this.vx = this.dir * (this.fury ? 3.8 : 3.2);
					this.spin += 0.35 * this.dir;
				}
				break;
			}
			case "bubble":
				this.vx = 0;
				if (this.st === 1) this.face(w);
				if (
					this.st > 16 &&
					this.st % 10 === 0 &&
					this.st <= 16 + (this.fury ? 50 : 30)
				) {
					this.shoot(
						w,
						new Bubble(this.cx + this.dir * 14, this.y + 8, this.dir * 0.8),
					);
					sfx.pop();
				}
				if (this.st > 90) this.go("idle");
				break;
		}
		const r = this.fall(w);
		if (this.state === "roll" && r.wallX && this.st > 10) {
			w.shake(8, 2);
			se.stomp();
			this.dir = -this.dir;
			if (--this.bounces <= 0) {
				this.vx = 0;
				this.go("dizzy");
			}
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.state === "sleep" && this.st < 2) return;
		if (this.state === "roll") {
			const s = hermitSprite("shell", this.flashing);
			c.save();
			c.translate(Math.round(this.cx), Math.round(this.cy));
			c.rotate(Math.round(this.spin / (Math.PI / 4)) * (Math.PI / 4));
			drawSprite(c, s, 6, 15, false);
			c.restore();
			return;
		}
		let pose: HermitPose = "stand";
		if (this.state === "dizzy" || this.state === "dying") pose = "dizzy";
		else if (this.state === "snap" && this.st >= 46 + (this.fury ? 12 : 20))
			pose = "snap";
		const jit =
			this.state === "snap" &&
			this.st >= 46 &&
			this.st < 46 + (this.fury ? 12 : 20)
				? this.jitter(true)
				: 0;
		drawSprite(
			c,
			hermitSprite(pose, this.flashing),
			this.cx + jit,
			this.bottom + 1,
			this.dir > 0,
		);
		this.stars(c);
	}
}

// ───────────────── 3ユキダルマン ─────────────────

type SnowState = "idle" | "throw" | "roll" | "blizzard";

class Snowman extends MidBase<SnowState> {
	readonly drop: Ability = "ice";
	private bounces = 0;
	private spin = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 24, 32, hp);
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		if (this.state === "sleep") {
			this.enter(w);
			return;
		}
		if (this.commonTick(w)) return;
		switch (this.state) {
			case "idle":
				this.vx = 0;
				this.face(w);
				if (this.st > (this.angry ? 24 : 40))
					this.go(
						this.pick(
							w,
							["throw", "roll", "blizzard", "throw"] as SnowState[],
							(s) => s === "throw",
							"throw",
						),
					);
				break;
			case "throw": {
				this.vx = 0;
				const times = this.fury ? [14, 26, 38, 50] : [18, 34, 50];
				if (this.st === 1) this.face(w);
				if (times.includes(this.st)) {
					const dx = p.cx - this.cx + (Math.random() - 0.5) * 30;
					this.shoot(
						w,
						new Arc(
							this.cx - this.dir * -8,
							this.y,
							clamp(dx / 48, -3.2, 3.2),
							-4.4,
							"snow",
						),
					);
					se.throwRock();
				}
				if (this.st > times[times.length - 1] + 24) this.go("idle");
				break;
			}
			case "roll": {
				const wind = this.fury ? 18 : 28;
				if (this.st === 1) {
					this.face(w);
					this.bounces = this.fury ? 2 : 1;
				}
				if (this.st < wind) {
					this.vx = 0;
					this.spin += 0.25 * this.dir;
				} else {
					this.vx = this.dir * (this.fury ? 3.6 : 3);
					this.spin += 0.22 * this.dir;
					if (this.st % 6 === 0) w.dust(this.cx, this.bottom);
				}
				break;
			}
			case "blizzard": {
				this.vx = 0;
				const wind = this.fury ? 20 : 30;
				if (this.st === 1) {
					this.face(w);
					se.inhale();
				}
				// 低い雪（跳ぶ）と高い雪（立てば当たらない）を交互に
				const gap = this.fury ? 22 : 30;
				if (
					this.st >= wind &&
					this.st < wind + gap * 4 &&
					(this.st - wind) % gap === 0
				) {
					const low = Math.floor((this.st - wind) / gap) % 2 === 0;
					const y = low ? this.bottom - 6 : this.bottom - 30;
					for (let i = 0; i < 3; i++)
						this.shoot(
							w,
							new Dart(
								this.cx + this.dir * (12 + i * 10),
								y,
								this.dir * 2.6,
								0,
								"flake",
							),
						);
					se.icebreath();
				}
				if (this.st > wind + gap * 4 + 20) this.go("idle");
				break;
			}
		}
		const r = this.fall(w);
		if (this.state === "roll" && r.wallX && this.st > 10) {
			w.shake(10, 2);
			se.stomp();
			this.dir = -this.dir;
			w.add(new Arc(this.cx, this.y, -this.dir * 0.5, -3, "snow"));
			if (--this.bounces < 0) {
				this.vx = 0;
				this.go("dizzy");
			}
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.state === "sleep" && this.st < 2) return;
		if (this.state === "roll") {
			c.save();
			c.translate(Math.round(this.cx), Math.round(this.bottom - 15));
			c.rotate(Math.round(this.spin / (Math.PI / 4)) * (Math.PI / 4));
			drawSprite(c, snowBall(this.flashing), 0, 0, false);
			c.restore();
			return;
		}
		let pose: SnowPose = "stand";
		if (this.state === "dizzy" || this.state === "dying") pose = "dizzy";
		else if (this.state === "throw")
			pose = this.st % 16 < 10 ? "throw" : "stand";
		else if (this.state === "blizzard") pose = "breath";
		else if (this.state === "roar") pose = "breath";
		drawSprite(
			c,
			snowSprite(pose, this.flashing),
			this.cx,
			this.bottom + 1,
			this.dir > 0,
		);
		this.stars(c);
	}
}

// ───────────────── 4ヒバチン ─────────────────

type BrazierState = "idle" | "hop" | "pillar" | "spit";

class Brazier extends MidBase<BrazierState> {
	readonly drop: Ability = "fire";
	private hops = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 26, 26, hp);
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		if (this.state === "sleep") {
			this.enter(w);
			return;
		}
		if (this.commonTick(w)) return;
		switch (this.state) {
			case "idle":
				this.vx = 0;
				this.face(w);
				if (this.st > (this.angry ? 24 : 40)) {
					this.hops = 3;
					this.go(
						this.pick(
							w,
							["hop", "spit", "pillar", "spit"] as BrazierState[],
							(s) => s === "spit",
							"spit",
						),
					);
				}
				break;
			case "hop":
				if (this.st === (this.fury ? 8 : 14)) {
					this.face(w);
					this.vy = -5;
					this.vx = clamp((p.cx - this.cx) / 40, -2.4, 2.4);
				}
				if (this.st < 8) this.vx = 0;
				break;
			case "pillar": {
				this.vx = 0;
				const warn = this.fury ? 34 : 46;
				if (this.st === 1) {
					sfx.flame();
					const xs = [p.cx, p.cx - 52, p.cx + 52];
					if (this.fury) xs.push(p.cx - 104, p.cx + 104);
					for (const x of xs) {
						const cx = clamp(x, w.camX + 12, w.camX + W - 12);
						this.shoot(w, new Pillar(cx, floorAt(w, cx, this.y - T), warn));
					}
				}
				if (this.st > warn + 50) this.go("idle");
				break;
			}
			case "spit":
				this.vx = 0;
				if (this.st === 1) this.face(w);
				if ([18, 30, 42].includes(this.st)) {
					const dx = p.cx - this.cx + (Math.random() - 0.5) * 40;
					this.shoot(
						w,
						new Arc(this.cx, this.y - 10, clamp(dx / 52, -3, 3), -4.6, "fire"),
					);
					se.fire();
				}
				if (this.st > 70) this.go("idle");
				break;
		}
		const wasGround = this.onGround;
		this.fall(w);
		if (this.state === "hop" && this.onGround && !wasGround && this.st > 8) {
			w.shake(6, 1);
			se.stomp();
			this.shoot(w, new Patch(this.cx, this.bottom, this.fury ? 150 : 110));
			this.vx = 0;
			if (--this.hops > 0) this.st = 0;
			else this.go("idle");
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.state === "sleep" && this.st < 2) return;
		const f = Math.floor(this.t / 5) % 2;
		let pose: BrazierPose = "stand";
		if (this.state === "dizzy" || this.state === "dying") pose = "dizzy";
		else if (this.state === "pillar" || this.state === "roar") pose = "big";
		else if (this.state === "hop" && this.onGround) pose = "squash";
		else if (this.state === "spit" && this.st % 12 < 6) pose = "big";
		drawSprite(
			c,
			brazierSprite(pose, f, this.flashing),
			this.cx,
			this.bottom + 1,
			this.dir > 0,
		);
		this.stars(c);
	}
}

// ───────────────── 5マドウショ ─────────────────

type TomeState = "idle" | "pages" | "slam" | "magic" | "stuck" | "rest";

class Tome extends MidBase<TomeState> {
	readonly drop: Ability = "witch";
	private phase = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom - 40, 24, 22, hp);
	}

	private get closed(): boolean {
		return this.state === "slam";
	}

	hurt(w: World, dmg: number, fromX: number): boolean {
		if (this.closed && this.active) {
			if (this.invT === 0) {
				sfx.clank();
				w.sparkle(this.cx, this.cy, 2);
				this.invT = 8;
			}
			return false;
		}
		return super.hurt(w, dmg, fromX);
	}

	/** ポムの少し上をふわふわ */
	private hover(w: World, speed = 0.03): void {
		const p = w.player;
		const tx = clamp(p.cx - this.dir * 50, w.camX + 30, w.camX + W - 30);
		// 天井のある部屋では天井の下まで（めりこむと攻撃が当たらない）
		const top = this.ceilingAt(w, p.cy) + this.h / 2 + 8;
		const ty =
			Math.max(w.camY + 30, p.cy - 56, top) + Math.sin(this.t * 0.06) * 6;
		this.x += clamp((tx - this.cx) * speed, -1.6, 1.6);
		this.y += clamp((ty - this.cy) * speed, -1.6, 1.6);
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		if (this.state === "sleep") {
			this.enter(w, true);
			return;
		}
		switch (this.state) {
			case "roar":
				this.face(w);
				if (this.st % 12 === 0) sfx.page();
				if (this.st > ROAR_T) this.go("idle");
				return;
			case "dizzy":
				if (this.st > (this.fury ? 40 : 60)) {
					this.y -= 2;
					this.go("idle");
				}
				this.unstick(w);
				return;
			case "dying":
				this.vy = Math.min(this.vy + 0.05, 1.5);
				this.y += this.vy;
				this.dyingTick(w);
				return;
			case "idle":
				this.face(w);
				this.hover(w);
				if (this.st > (this.angry ? 30 : 46))
					this.go(
						this.pick(
							w,
							["pages", "slam", "magic", "pages"] as TomeState[],
							(s) => s === "pages",
							"pages",
						),
					);
				break;
			case "pages": {
				this.face(w);
				this.hover(w, 0.015);
				const k = this.fury ? 16 : 26;
				if (this.st === 1) sfx.page();
				if (this.st === k || (this.fury && this.st === k + 20)) {
					// 真ん中（ポムのいる向き）はあける
					const a0 = Math.atan2(p.cy - this.cy, p.cx - this.cx);
					for (const off of [-0.75, -0.4, 0.4, 0.75]) {
						const a = a0 + off;
						this.shoot(
							w,
							new Arc(
								this.cx,
								this.cy,
								Math.cos(a) * 2.8,
								Math.sin(a) * 2.8,
								"page",
								0,
							),
						);
					}
					sfx.page();
				}
				if (this.st > k + (this.fury ? 50 : 36)) this.go("rest");
				break;
			}
			case "rest": {
				// 床の近くまで下りてひと休み。吸いこみや技が届く高さ
				this.face(w);
				const fl = floorAt(w, this.cx, this.cy);
				const ty = fl - this.h - 4 + Math.sin(this.t * 0.08) * 2;
				this.y += clamp((ty - this.y) * 0.12, -2, 2);
				if (this.st > (this.fury ? 36 : 56)) this.go("idle");
				break;
			}
			case "slam":
				if (this.st === 1) {
					this.phase = 0;
					sfx.clank();
				}
				if (this.phase === 0) {
					// ポムの斜め上へ
					const tx = p.cx - this.dir * 70;
					this.x += clamp((tx - this.cx) * 0.08, -3, 3);
					const top = Math.max(w.camY + 24, this.ceilingAt(w, p.cy) + 4);
					this.y += clamp((top - this.y) * 0.08, -3, 3);
					if (this.st > (this.fury ? 30 : 44)) {
						this.phase = 1;
						const a = Math.atan2(p.cy - this.cy, p.cx - this.cx);
						this.vx = Math.cos(a) * 5;
						this.vy = Math.sin(a) * 5;
						sfx.whoosh();
					}
				} else {
					const r = w.moveBody(this);
					if (r.wallX || r.wallY || this.onGround) {
						w.shake(10, 2);
						se.stomp();
						this.vx = 0;
						this.vy = 0;
						this.go("stuck");
					}
					if (this.st > 120) this.go("idle");
				}
				break;
			case "stuck":
				if (this.st > (this.fury ? 50 : 70)) {
					this.y -= 3;
					this.go("idle");
				}
				break;
			case "magic":
				this.face(w);
				this.hover(w, 0.01);
				if (this.st === 1) sfx.magic();
				if (
					this.st >= 24 &&
					this.st <= 24 + (this.fury ? 40 : 24) &&
					(this.st - 24) % 12 === 0
				) {
					const a = (this.st / 12) * 1.3;
					this.shoot(
						w,
						new Dart(
							this.cx,
							this.cy,
							Math.cos(a) * 1.5,
							Math.sin(a) * 1.5 - 0.5,
							"star",
						),
					);
					sfx.magic();
				}
				if (this.st > 110) this.go("rest");
				break;
		}
		this.unstick(w);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.state === "sleep" && this.st < 2) return;
		let pose: TomePose = Math.floor(this.t / 8) % 2 ? "open" : "flap";
		if (this.state === "slam") pose = "closed";
		else if (this.state === "stuck" || this.state === "dying") pose = "dizzy";
		else if (this.state === "rest")
			pose = Math.floor(this.t / 20) % 2 ? "open" : "flap";
		else if (this.state === "pages" && this.st < (this.fury ? 16 : 26))
			pose = "flap";
		const jit =
			this.state === "slam" && this.phase === 0 && this.st > 20
				? this.jitter(true)
				: 0;
		drawSprite(
			c,
			tomeSprite(pose, this.flashing),
			this.cx + jit,
			this.cy,
			this.dir > 0,
		);
		if (this.state === "magic" && this.st < 24 && this.st % 6 < 3) {
			c.fillStyle = "#ffe14d88";
			c.beginPath();
			c.arc(this.cx, this.cy, 16, 0, Math.PI * 2);
			c.fill();
		}
		if (this.state === "stuck") {
			c.fillStyle = "#ffe14d";
			for (let i = 0; i < 3; i++) {
				const a = this.t * 0.15 + (i * Math.PI * 2) / 3;
				c.fillRect(
					Math.round(this.cx + Math.cos(a) * 10),
					Math.round(this.y - 4 + Math.sin(a) * 3),
					2,
					2,
				);
			}
		}
	}
}

// ───────────────── 出す ─────────────────

export const spawnMidBoss = (
	kind: MidBossKind,
	cx: number,
	bottom: number,
	hp: number,
): MidBase<string> => {
	switch (kind) {
		case "mole":
			return new Mole(cx, bottom, hp);
		case "hermit":
			return new Hermit(cx, bottom, hp);
		case "snowman":
			return new Snowman(cx, bottom, hp);
		case "brazier":
			return new Brazier(cx, bottom, hp);
		case "tome":
			return new Tome(cx, bottom, hp);
	}
};

/** 中ボスが落とすコピー（中ボスでなければ none） */
export const midBossDrop = (e: Entity): Ability =>
	e instanceof MidBase ? e.drop : "none";
