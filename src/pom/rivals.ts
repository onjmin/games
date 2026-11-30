// エリアの ボスとは べつの 強敵たち。
//
// なぞの 剣士（kenshi）：笠を かぶり 赤い えりまきを なびかせる 旅の 剣士。
//   各エリアの ステージの とちゅうに 部下（ナイトン）を つれて あらわれ、中ボスとして たたかう。
//   体力が なくなると たおれずに 部下ごと 空へ とびさる（りんごを おいていく）。
//   エリア5の 地図の おくの 道場で、本気の ボスとして まちかまえている。
//   ・いあい：刀を かまえて 光ったら（予告）ふみこんで 切る。おこると 3れんぞく。
//   ・つきかげ：刀を ふりあげて（予告）地面を はしる 三日月を とばす。すいこめる（のみこむと 剣）。
//     おこると 上にも もう1つ。
//   ・ひらり：ちぢんで とびあがり、真上から つきおろす。着地の あとに すき。
//   ・よびだし：刀を かかげて 部下を 2人 よぶ（中ボスの ときだけ。部下は すいこめる）。
// カゲポム（kage）：ポムの 影から 生まれた にせもの。ボスラッシュの さいごに まつ。
//   すがたは ポムの 色を ぬいた 影。ポムが いま もっている コピーの 形を まねる。
//   ・かげダッシュ：ぎゅっと ちぢんで（予告）かべまで はしる。かべで 目を まわす。
//   ・すいこみ：口を あけて ポムを すいよせ（予告）、影の 星を はく（かべで 止まると すいこめる）。
//   ・ふみつけ：たかく とんで 真上から おちる。着地で 影の 星が 左右へ はしる。
//   ・かがみ：むらさきに 光ったら（予告）しばらく ポムと 左右 反対に うごき、ポムが とぶと いっしょに とぶ。
// 大きな 敵（中ボス）：エリアの 敵の 大きい すがた。はねる・とっしん・なかまを よぶ。
//   たおすと その 敵の コピーの 星を おとす。
//
// 中ボスの たたかいでは 画面が とまり（world.ts の lock）、たおすまで 先へ すすめない。

import { noise, tone } from "../shared/audio";
import { drawSprite, Pix, type Sprite, sprite } from "../shared/pixel";
import { type EnemyKind, enemySprite, type PomPose, pomSprite } from "./art";
import { BossBase, type BossKind, spawnBoss } from "./bosses";
import { type Ability, MAX_FALL, T } from "./consts";
import { ENEMY_OF, Entity } from "./entities";
import { Nox, Robo, Roc } from "./giants";
import type { RoomDef } from "./level";
import { se } from "./sound";
import type { World } from "./world";

export type AnyBossKind = BossKind | "kenshi" | "kage" | "robo" | "roc" | "nox";
export type MidKind = "kenshi" | "tonten" | "crab" | "yuki" | "ember" | "pony";

const ROAR_T = 60;

const clamp = (v: number, a: number, b: number): number =>
	Math.max(a, Math.min(b, v));

const sfx = {
	glint: () =>
		tone({ freq: 2400, to: 3600, dur: 0.12, type: "sine", vol: 0.1 }),
	slash: () => noise({ dur: 0.18, freq: 2800, to: 900, q: 1.2, vol: 0.18 }),
	whoosh: () => noise({ dur: 0.3, freq: 700, to: 2200, q: 1, vol: 0.12 }),
	suck: () => noise({ dur: 0.5, freq: 1600, to: 400, q: 1.2, vol: 0.1 }),
	mirror: () => {
		for (let i = 0; i < 3; i++)
			tone({
				freq: 440 * (i + 2),
				to: 440 * (i + 1),
				dur: 0.2,
				type: "triangle",
				vol: 0.08,
				at: i * 0.08,
			});
	},
};

/** ボスを 出す（ふつうの ボスは bosses.ts に まかせる） */
export const spawnAnyBoss = (
	kind: AnyBossKind,
	cx: number,
	bottom: number,
	hp: number,
	possessed = false,
): BossBase => {
	if (kind === "kenshi") return new Kenshi(cx, bottom, hp, false);
	if (kind === "kage") return new Kage(cx, bottom, hp);
	if (kind === "robo") return new Robo(cx, bottom, hp, possessed);
	if (kind === "roc") return new Roc(cx, bottom, hp);
	if (kind === "nox") return new Nox(cx, bottom, hp);
	return spawnBoss(kind, cx, bottom, hp);
};

/** 中ボスを 出す。area は 0〜4（体力が すこし ふえる） */
export const spawnMid = (
	kind: MidKind,
	cx: number,
	bottom: number,
	area: number,
): BossBase =>
	kind === "kenshi"
		? new Kenshi(cx, bottom, 8 + area * 2, true)
		: new BigFoe(kind, cx, bottom, 8 + area * 2);

/** 中ボスの 戦利品（たおした あとに 出す コピー。なければ none） */
export const midDrop = (b: Entity): Ability =>
	b instanceof BigFoe ? BIG[b.kind].ability : "none";

/** 中ボスが すがたを けすだけ（たおれて 消えない）か */
export const midFlees = (b: Entity): boolean => b instanceof Kenshi;

// ───────────────── 出す もの ─────────────────

/** 刀の ひとふり（見えない 当たり。もち主の 前に くっつく） */
class Slash extends Entity {
	constructor(
		private readonly owner: Entity & { dir: number },
		private readonly life: number,
		private readonly reach: number,
	) {
		super();
		this.w = reach;
		this.h = 22;
		this.harmful = true;
		this.layer = 2;
		this.follow();
	}

	private follow(): void {
		const o = this.owner;
		this.x = o.dir > 0 ? o.cx : o.cx - this.reach;
		this.y = o.bottom - this.h;
	}

	update(): void {
		this.t++;
		this.follow();
		if (this.t > this.life || this.owner.dead) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		const o = this.owner;
		const k = this.t / this.life;
		c.save();
		c.strokeStyle = `rgba(255,255,255,${1 - k})`;
		c.lineWidth = 3;
		c.beginPath();
		const a0 = o.dir > 0 ? -1.2 : Math.PI + 1.2;
		const a1 = o.dir > 0 ? 1.0 : Math.PI - 1.0;
		c.arc(o.cx, o.bottom - 10, this.reach * 0.8, a0, a1, o.dir < 0);
		c.stroke();
		c.restore();
	}
}

/** 剣士の 三日月（地面を はしる。すいこめる・のみこむと 剣） */
class Crescent extends Entity {
	constructor(cx: number, cy: number, vx: number) {
		super();
		this.w = 12;
		this.h = 14;
		this.x = cx - 6;
		this.y = cy - 7;
		this.vx = vx;
		this.harmful = true;
		this.shot = true;
		this.foe = true;
		this.inhalable = true;
		this.breaksOnTouch = true;
		this.ability = "sword";
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.x += this.vx;
		const L = w.level;
		const tx = Math.floor((this.vx > 0 ? this.x + this.w : this.x) / T);
		if (L.solid(tx, Math.floor(this.cy / T)) || this.t > 150) this.die(w);
	}

	die(w: World): void {
		this.dead = true;
		w.sparkle(this.cx, this.cy, 3);
	}

	draw(c: CanvasRenderingContext2D): void {
		const d = this.vx > 0 ? 1 : -1;
		c.save();
		c.fillStyle = this.t % 4 < 2 ? "#e8f4ff" : "#9fd8ff";
		c.beginPath();
		c.ellipse(this.cx, this.cy, 5, 8, 0, -Math.PI / 2, Math.PI / 2, d < 0);
		c.ellipse(
			this.cx - d * 3,
			this.cy,
			3,
			7,
			0,
			Math.PI / 2,
			-Math.PI / 2,
			d > 0,
		);
		c.fill();
		c.restore();
	}
}

/** カゲポムの 影の 星。とんでいる あいだは あぶない。かべで 止まると すいこめる */
class DarkStar extends Entity {
	private calm = false;

	constructor(
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		private readonly ground = false,
	) {
		super();
		this.w = 10;
		this.h = 10;
		this.x = cx - 5;
		this.y = cy - 5;
		this.vx = vx;
		this.vy = vy;
		this.harmful = true;
		this.enemy = true;
		this.shot = true;
		this.foe = true;
		this.inhalable = true;
		this.breaksOnTouch = true;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		if (this.calm) {
			this.vx *= 0.85;
			this.vy = Math.min(this.vy + 0.2, MAX_FALL);
			w.moveBody(this);
			if (this.t > 600) this.die(w);
		} else {
			if (this.ground) this.vy = Math.min(this.vy + 0.3, MAX_FALL);
			const r = w.moveBody(this);
			if (r.wallX || (!this.ground && r.wallY) || this.t > 240) {
				this.calm = true;
				this.harmful = false;
				this.enemy = false;
				this.breaksOnTouch = false;
				this.t = 0;
				w.poof(this.cx, this.cy);
			}
		}
		this.fallOut(w);
	}

	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#8a5ad0", 4);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.calm && this.t > 540 && this.t % 6 < 3) return;
		c.save();
		c.translate(Math.round(this.cx), Math.round(this.cy));
		if (!this.calm) c.rotate(this.t * 0.3 * Math.sign(this.vx || 1));
		c.beginPath();
		for (let i = 0; i < 10; i++) {
			const r = i % 2 === 0 ? 6 : 2.6;
			const a = -Math.PI / 2 + (i * Math.PI) / 5;
			c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		c.closePath();
		c.fillStyle = "#3a1d63";
		c.fill();
		c.strokeStyle = this.calm ? "#b89aff" : "#ff4a7a";
		c.lineWidth = 1.2;
		c.stroke();
		c.restore();
	}
}

// ───────────────── 剣士の 絵 ─────────────────

type KenPose = "stand" | "run1" | "run2" | "raise" | "slash" | "jump" | "stab";

const KW = 48;
const KH = 40;
const KCX = 24;
const KBASE = 37;

const makeKenshi = (pose: KenPose, white: boolean): Sprite => {
	const p = new Pix(KW, KH);
	const cx = KCX;
	const cy = KBASE - 9;
	// 刀（左むきに 描く）
	const blade = "#e8eef8";
	const hilt = "#5a3a22";
	const sword = (x0: number, y0: number, x1: number, y1: number) => {
		p.line(x0, y0, x1, y1, blade);
		const dx = Math.sign(x1 - x0);
		const dy = Math.sign(y1 - y0);
		p.line(x0 - dx * 3, y0 - dy * 3, x0, y0, hilt);
		p.rect(x0 - 1, y0 - 1, 3, 3, "#d8b046");
	};
	// えりまき（体の 後ろ＝右へ なびく）
	const flap =
		pose === "run1" || pose === "jump" ? 2 : pose === "run2" ? -1 : 0;
	p.poly(
		[
			[cx + 4, cy - 5],
			[cx + 18, cy - 7 + flap],
			[cx + 20, cy - 3 + flap],
			[cx + 6, cy - 1],
		],
		"#d8343e",
	);
	// 足
	const fy = pose === "jump" || pose === "stab" ? KBASE - 4 : KBASE - 1;
	const step = pose === "run1" ? 3 : pose === "run2" ? -3 : 0;
	p.ellipse(cx - 4 + step, fy, 3.4, 2, "#1e2038");
	p.ellipse(cx + 4 - step, fy, 3.4, 2, "#1e2038");
	// 体
	p.ellipse(cx, cy, 9, 8.4, (nx, ny) =>
		nx * 0.55 + ny * 0.85 > 0.6
			? "#262a48"
			: (nx + 0.42) ** 2 + (ny + 0.5) ** 2 < 0.05
				? "#6a70a8"
				: "#3b4070",
	);
	// えりまきの まえ
	p.rect(cx - 8, cy - 4, 16, 3, "#d8343e");
	p.rect(cx - 8, cy - 2, 16, 1, "#a82030");
	// 目（笠の かげで 光る）
	p.rect(cx - 6, cy - 7, 2, 1, "#ffffff").rect(cx - 2, cy - 7, 2, 1, "#ffffff");
	// 笠
	p.poly(
		[
			[cx - 14, cy - 8],
			[cx + 14, cy - 8],
			[cx + 1, cy - 18],
		],
		"#d8b46a",
	);
	p.line(cx - 14, cy - 8, cx + 14, cy - 8, "#a8844a");
	p.line(cx - 6, cy - 12, cx + 8, cy - 12, "#c09a52");
	// 刀
	switch (pose) {
		case "stand":
		case "run1":
		case "run2":
			sword(cx - 7, cy + 2, cx - 17, cy + 7);
			break;
		case "raise":
			sword(cx - 3, cy - 6, cx - 3, cy - 26);
			break;
		case "slash":
			sword(cx - 8, cy, cx - 24, cy - 1);
			break;
		case "jump":
			sword(cx - 7, cy - 2, cx - 18, cy - 9);
			break;
		case "stab":
			sword(cx - 1, cy + 4, cx - 1, cy + 14);
			break;
	}
	p.outline("#14122a");
	return sprite(white ? p.silhouette("#ffffff") : p, KCX, KBASE + 1);
};

const kenCache = new Map<string, Sprite>();
const kenshiSprite = (pose: KenPose, white: boolean): Sprite => {
	const k = `${pose}:${white}`;
	let s = kenCache.get(k);
	if (!s) {
		s = makeKenshi(pose, white);
		kenCache.set(k, s);
	}
	return s;
};

// ───────────────── なぞの 剣士 ─────────────────

type KenState =
	| "idle"
	| "walk"
	| "iai"
	| "wave"
	| "leap"
	| "call"
	| "rest"
	| "leave";

export class Kenshi extends BossBase<KenState> {
	private combo = 0;
	private thrust = false;
	private crew: Entity[] = [];

	constructor(
		cx: number,
		bottom: number,
		hp: number,
		readonly mid: boolean,
	) {
		super(cx, bottom, 16, 20, hp);
		this.points = mid ? 3000 : 8000;
	}

	/** いあいの 予告の 長さ */
	private get wind(): number {
		return this.fury ? 14 : 22;
	}

	private callCrew(w: World): void {
		const alive = this.crew.filter((e) => !e.dead);
		this.crew = alive;
		const L = w.level;
		for (const side of [-1, 1]) {
			if (this.crew.length >= 3) break;
			const x = clamp(w.camX + W2 + side * 120, T * 1.5, L.pw - T * 1.5);
			let bottom = this.bottom;
			// 足もとの 地面を さがす
			for (let ty = Math.floor((this.bottom - 1) / T) - 1; ty < L.h; ty++)
				if (
					L.standableAt(x, ty * T + 1) &&
					!L.solid(Math.floor(x / T), ty - 1)
				) {
					bottom = ty * T;
					break;
				}
			const e = ENEMY_OF.j(x, bottom);
			w.add(e);
			w.poof(x, bottom - 8);
			this.crew.push(e);
		}
		se.roar();
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		switch (this.state) {
			case "sleep":
				if (this.mid ? this.st > 20 : true) {
					if (this.mid || Math.abs(p.cx - this.cx) < 170 || this.st > 90) {
						this.go("roar");
						w.shake(20, 2);
						sfx.slash();
					}
				}
				break;
			case "roar":
				this.face(w);
				if (this.st === 20 && this.mid) this.callCrew(w);
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle": {
				this.vx *= 0.7;
				this.face(w);
				if (this.st > (this.angry ? 16 : 30)) {
					const order: KenState[] = this.mid
						? ["walk", "wave", "leap", "call"]
						: ["walk", "wave", "leap", "walk", "wave"];
					const crewLeft = this.crew.some((e) => !e.dead);
					const m = this.pick(
						w,
						order,
						(s) => s === "wave" || (s === "call" && !crewLeft),
						this.mid && !crewLeft ? "call" : "wave",
					);
					this.combo = 0;
					this.go(m === "call" && crewLeft ? "wave" : m);
				}
				break;
			}
			case "walk":
				this.face(w);
				this.vx = this.dir * 1.4;
				if (Math.abs(p.cx - this.cx) < 46 || this.st > 60) this.go("iai");
				break;
			case "iai": {
				const k = this.wind;
				if (this.st < k) {
					this.vx = 0;
					if (this.st === 1) {
						this.face(w);
						sfx.glint();
					}
				} else if (this.st === k) {
					this.vx = this.dir * (this.fury ? 4.4 : 3.8);
					sfx.slash();
					this.shoot(w, new Slash(this, 12, 30));
				} else {
					this.vx *= 0.86;
					if (this.st > k + 22) {
						if (this.fury && ++this.combo < 3) {
							this.st = this.wind - 6;
							this.face(w);
							sfx.glint();
						} else this.go("rest");
					}
				}
				break;
			}
			case "wave": {
				this.vx = 0;
				const k = this.fury ? 16 : 26;
				if (this.st === 1) {
					this.face(w);
					sfx.glint();
				}
				if (this.st === k) {
					sfx.whoosh();
					this.shoot(
						w,
						new Crescent(
							this.cx + this.dir * 12,
							this.bottom - 8,
							this.dir * 3,
						),
					);
				}
				if (this.fury && this.st === k + 14)
					this.shoot(
						w,
						new Crescent(
							this.cx + this.dir * 12,
							this.bottom - 34,
							this.dir * 3.4,
						),
					);
				if (this.st > k + 36) this.go("idle");
				break;
			}
			case "leap":
				if (this.st === 1) {
					this.face(w);
					this.thrust = false;
					this.vx = 0;
				}
				if (this.st === 12) {
					this.vy = -6.4;
					this.vx = clamp((p.cx - this.cx) / 38, -3.2, 3.2);
					sfx.whoosh();
				}
				if (this.st > 14 && !this.thrust && this.vy > -0.5) {
					this.thrust = true;
					this.vx = 0;
					this.vy = 6.5;
					sfx.slash();
				}
				break;
			case "call":
				this.vx = 0;
				if (this.st === 18) this.callCrew(w);
				if (this.st > 44) this.go("idle");
				break;
			case "rest":
				this.vx *= 0.8;
				if (this.st > (this.fury ? 24 : 40)) this.go("idle");
				break;
			case "dying":
				if (this.mid) {
					// たおれずに 空へ とびさる（部下も いっしょに 消える）
					if (this.st === 1) {
						this.harmful = false;
						this.enemy = false;
						this.vy = -7.5;
						this.vx = -this.dir * 1.5;
						for (const e of this.crew)
							if (!e.dead) {
								e.dead = true;
								w.poof(e.cx, e.cy);
							}
						sfx.whoosh();
					}
					this.x += this.vx;
					this.y += this.vy;
					this.vy += 0.12;
					if (this.st > 70) {
						this.dead = true;
						w.bossDefeated(this);
					}
					return;
				}
				this.vx = 0;
				this.dyingTick(w);
				return;
		}
		this.vy = Math.min(this.vy + 0.3, 7);
		const wasGround = this.onGround;
		const r = w.moveBody(this);
		if (r.wallX && this.state === "iai") this.vx = 0;
		if (this.state === "leap" && this.onGround && !wasGround && this.st > 14) {
			w.shake(10, 2);
			se.stomp();
			w.dust(this.cx - 8, this.bottom);
			w.dust(this.cx + 8, this.bottom);
			if (this.fury)
				for (const d of [-1, 1])
					this.shoot(
						w,
						new Crescent(this.cx + d * 10, this.bottom - 8, d * 2.4),
					);
			this.go("rest");
		}
		this.fallOut(w);
	}

	private pose(): KenPose {
		switch (this.state) {
			case "walk":
				return Math.floor(this.t / 6) % 2 ? "run1" : "run2";
			case "iai":
				return this.st < this.wind ? "stand" : "slash";
			case "wave":
			case "call":
			case "roar":
				return "raise";
			case "leap":
				return this.thrust ? "stab" : this.onGround ? "stand" : "jump";
			case "dying":
				return "jump";
			default:
				return "stand";
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		const s = kenshiSprite(this.pose(), this.flashing);
		let dx = 0;
		if (this.state === "iai" && this.st < this.wind) dx = this.jitter(true);
		drawSprite(c, s, this.cx + dx, this.bottom + 1, this.dir > 0);
		// いあいの 予告：刀が きらっと 光る
		if (
			(this.state === "iai" && this.st < this.wind && this.st % 8 < 4) ||
			(this.state === "wave" &&
				this.st < (this.fury ? 16 : 26) &&
				this.st % 8 < 4)
		) {
			c.fillStyle = "#ffffff";
			const gx = this.cx - this.dir * -10;
			const gy = this.state === "wave" ? this.y - 18 : this.bottom - 6;
			c.fillRect(Math.round(gx) - 3, Math.round(gy), 7, 1);
			c.fillRect(Math.round(gx), Math.round(gy) - 3, 1, 7);
		}
	}
}

const W2 = 160;

// ───────────────── カゲポム ─────────────────

const shadowCache = new Map<string, Sprite>();
/** ポムの 絵を 影の 色に ぬりかえる（ふちと 目は 赤く 光る） */
const shadowSprite = (pose: PomPose, ab: Ability, white: boolean): Sprite => {
	const key = `${pose}:${ab}:${white}`;
	let s = shadowCache.get(key);
	if (s) return s;
	const src = pomSprite(pose, ab, 0);
	const cv = document.createElement("canvas");
	cv.width = src.img.width;
	cv.height = src.img.height;
	const c = cv.getContext("2d");
	if (c) {
		c.drawImage(src.img, 0, 0);
		const img = c.getImageData(0, 0, cv.width, cv.height);
		const d = img.data;
		for (let i = 0; i < d.length; i += 4) {
			if (d[i + 3] === 0) continue;
			if (white) {
				d[i] = d[i + 1] = d[i + 2] = 255;
				continue;
			}
			const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
			if (l < 0.24) {
				d[i] = 255;
				d[i + 1] = 60;
				d[i + 2] = 100;
			} else {
				const k = (l - 0.24) / 0.76;
				d[i] = 26 + 70 * k;
				d[i + 1] = 14 + 40 * k;
				d[i + 2] = 48 + 110 * k;
			}
		}
		c.putImageData(img, 0, 0);
	}
	s = { img: cv, ax: src.ax, ay: src.ay };
	shadowCache.set(key, s);
	return s;
};

type KageState = "idle" | "dash" | "spit" | "stomp" | "mirror" | "dizzy";

export class Kage extends BossBase<KageState> {
	private look: Ability = "none";
	private trail: { x: number; y: number; pose: PomPose; dir: number }[] = [];
	private dived = false;
	private bounced = false;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 13, 13, hp);
		this.points = 10000;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		switch (this.state) {
			case "sleep":
				this.look = p.ability;
				this.sleepTick(w);
				break;
			case "roar":
				this.face(w);
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.vx *= 0.75;
				this.face(w);
				if (this.st > (this.angry ? 14 : 28)) {
					const m = this.pick(
						w,
						["dash", "spit", "stomp", "mirror", "spit", "dash"] as KageState[],
						(s) => s === "spit" || s === "stomp",
						"spit",
					);
					this.bounced = false;
					this.dived = false;
					this.go(m);
				}
				break;
			case "dash": {
				const k = this.fury ? 16 : 26;
				if (this.st < k) {
					this.vx = 0;
					if (this.st === 1) {
						this.face(w);
						se.roar();
					}
				} else this.vx = this.dir * (this.fury ? 4.2 : 3.5);
				break;
			}
			case "spit": {
				this.vx = 0;
				const k = this.fury ? 30 : 40;
				if (this.st === 1) {
					this.face(w);
					sfx.suck();
				}
				// すいよせる（ポムが 同じ 高さで 前に いるとき）
				if (
					this.st < k &&
					Math.abs(p.cy - this.cy) < 24 &&
					Math.sign(p.cx - this.cx) === this.dir &&
					Math.abs(p.cx - this.cx) < 120
				)
					p.x -= this.dir * 0.55;
				if (this.st === k) {
					se.spit();
					const vys = this.fury ? [-1.1, 0, 1.1] : [0];
					for (const vy of vys)
						this.shoot(
							w,
							new DarkStar(this.cx + this.dir * 8, this.cy, this.dir * 3.2, vy),
						);
				}
				if (this.st > k + 26) this.go("idle");
				break;
			}
			case "stomp":
				if (this.st === 1) {
					this.vx = 0;
					this.face(w);
				}
				if (this.st === 10) {
					this.vy = -7;
					this.vx = clamp((p.cx - this.cx) / 40, -3, 3);
					se.jump();
				}
				if (this.st > 12 && !this.dived && this.vy > 0) {
					this.dived = true;
					this.vx = 0;
					this.vy = 7;
				}
				break;
			case "mirror": {
				const warn = 30;
				if (this.st === 1) {
					this.vx = 0;
					this.look = p.ability;
					sfx.mirror();
				}
				if (this.st > warn) {
					const L = w.level;
					const tx = L.pw - p.cx;
					this.vx = clamp((tx - this.cx) * 0.2, -2.6, 2.6);
					this.dir = -p.dir;
					if (p.vy < -3 && this.onGround) this.vy = p.vy;
				}
				if (this.st > warn + (this.fury ? 220 : 160)) this.go("idle");
				break;
			}
			case "dizzy":
				this.vx *= 0.85;
				if (this.st > (this.fury ? 36 : 54)) this.go("idle");
				break;
			case "dying":
				this.vx = 0;
				this.dyingTick(w);
				return;
		}
		this.vy = Math.min(this.vy + 0.28, 7.5);
		const wasGround = this.onGround;
		const r = w.moveBody(this);
		if (this.state === "dash" && r.wallX && this.st > 10) {
			w.shake(12, 3);
			se.stomp();
			if (this.fury && !this.bounced) {
				// おこると はねかえって もう いちど
				this.bounced = true;
				this.dir = -this.dir;
				this.st = 8;
			} else {
				this.vx = -this.dir * 1.4;
				this.vy = -2.4;
				this.go("dizzy");
			}
		}
		if (this.state === "stomp" && this.onGround && !wasGround && this.st > 12) {
			w.shake(14, 3);
			se.stomp();
			for (const d of [-1, 1])
				this.shoot(
					w,
					new DarkStar(this.cx + d * 8, this.bottom - 6, d * 2.4, 0, true),
				);
			this.go("dizzy");
			this.st = 20;
		}
		// のこぞう（おこると いつも、ダッシュと かがみの ときも）
		if (
			this.t % 3 === 0 &&
			(this.angry || this.state === "dash" || this.state === "mirror")
		) {
			this.trail.push({
				x: this.cx,
				y: this.bottom,
				pose: this.pose(),
				dir: this.dir,
			});
			if (this.trail.length > 5) this.trail.shift();
		} else if (this.t % 3 === 0 && this.trail.length) this.trail.shift();
		this.fallOut(w);
	}

	private pose(): PomPose {
		switch (this.state) {
			case "dash":
				return this.st < (this.fury ? 16 : 26)
					? "charge"
					: Math.floor(this.t / 4) % 2
						? "run1"
						: "run2";
			case "spit":
				return this.st < (this.fury ? 30 : 40) ? "inhale" : "spit";
			case "stomp":
				return this.dived ? "dive" : this.onGround ? "charge" : "jump";
			case "mirror":
				return this.st < 30
					? "stand"
					: this.onGround
						? Math.abs(this.vx) > 0.3
							? Math.floor(this.t / 6) % 2
								? "walk1"
								: "walk2"
							: "stand"
						: "jump";
			case "dizzy":
			case "dying":
				return "hurt";
			case "roar":
				return "spit";
			default:
				return "stand";
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		for (let i = 0; i < this.trail.length; i++) {
			const g = this.trail[i];
			c.globalAlpha = 0.12 + i * 0.05;
			drawSprite(
				c,
				shadowSprite(g.pose, this.look, false),
				g.x,
				g.y,
				g.dir < 0,
			);
		}
		c.globalAlpha = 1;
		let dx = 0;
		if (this.state === "dash" && this.st < (this.fury ? 16 : 26))
			dx = this.jitter(true);
		if (this.state === "roar" || this.state === "dying") dx = this.jitter(true);
		// かがみの 予告：むらさきに 光る
		if (this.state === "mirror" && this.st < 30 && this.st % 6 < 3) {
			c.fillStyle = "#b07aff55";
			c.beginPath();
			c.arc(this.cx, this.cy, 14, 0, Math.PI * 2);
			c.fill();
		}
		const s = shadowSprite(this.pose(), this.look, this.flashing);
		drawSprite(c, s, this.cx + dx, this.bottom, this.dir < 0);
	}
}

// ───────────────── 大きな 敵（中ボス） ─────────────────

interface BigDef {
	sprite: EnemyKind;
	/** よびだす なかまの 文字（level.ts の 敵） */
	ch: string;
	ability: Ability;
}

const BIG: Record<Exclude<MidKind, "kenshi">, BigDef> = {
	tonten: { sprite: "tonten", ch: "w", ability: "hammer" },
	crab: { sprite: "crab", ch: "k", ability: "none" },
	yuki: { sprite: "yuki", ch: "i", ability: "ice" },
	ember: { sprite: "ember", ch: "f", ability: "fire" },
	pony: { sprite: "pony", ch: "e", ability: "unicorn" },
};

type BigState = "idle" | "hop" | "charge" | "call" | "dizzy";

class BigFoe extends BossBase<BigState> {
	private hops = 0;
	private crew: Entity[] = [];

	constructor(
		readonly kind: Exclude<MidKind, "kenshi">,
		cx: number,
		bottom: number,
		hp: number,
	) {
		super(cx, bottom, 24, 22, hp);
		this.points = 3000;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		switch (this.state) {
			case "sleep":
				if (this.st > 20) this.wake(w);
				break;
			case "roar":
				this.face(w);
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.vx *= 0.7;
				this.face(w);
				if (this.st > (this.angry ? 22 : 38)) {
					this.crew = this.crew.filter((e) => !e.dead);
					const m = this.pick(
						w,
						["hop", "charge", "call"] as BigState[],
						(s) => s === "call",
						"call",
					);
					this.hops = this.angry ? 3 : 2;
					this.go(m === "call" && this.crew.length >= 3 ? "hop" : m);
				}
				break;
			case "hop":
				if (this.st === 14) {
					this.face(w);
					this.vy = -5.6;
					this.vx = clamp((p.cx - this.cx) / 50, -2.2, 2.2);
				}
				if (this.st < 14) this.vx = 0;
				break;
			case "charge":
				if (this.st === 1) {
					this.face(w);
					se.roar();
				}
				this.vx =
					this.st < (this.fury ? 22 : 32)
						? 0
						: this.dir * (this.fury ? 3.4 : 2.8);
				break;
			case "call":
				this.vx = 0;
				if (this.st === 20) {
					for (const d of [-1, 1]) {
						const x = clamp(this.cx + d * 60, T * 1.5, w.level.pw - T * 1.5);
						const e = ENEMY_OF[BIG[this.kind].ch](x, this.bottom - T * 3);
						e.vy = -2;
						w.add(e);
						w.poof(x, this.bottom - T * 3);
						this.crew.push(e);
					}
					se.roar();
				}
				if (this.st > 50) this.go("idle");
				break;
			case "dizzy":
				this.vx *= 0.88;
				if (this.st > 60) this.go("idle");
				break;
			case "dying":
				this.vx = 0;
				this.dyingTick(w);
				return;
		}
		this.vy = Math.min(this.vy + 0.3, 7);
		const wasGround = this.onGround;
		const r = w.moveBody(this);
		if (this.state === "hop" && this.onGround && !wasGround && this.st > 14) {
			w.shake(10, 2);
			se.stomp();
			w.dust(this.cx - 10, this.bottom);
			w.dust(this.cx + 10, this.bottom);
			this.vx = 0;
			if (--this.hops > 0) this.st = 6;
			else this.go("idle");
		}
		if (this.state === "charge" && r.wallX && this.st > 20) {
			w.shake(14, 3);
			se.stomp();
			this.vx = -this.dir * 1.2;
			this.vy = -2;
			this.go("dizzy");
		}
		this.fallOut(w);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.flashing) return;
		const d = BIG[this.kind];
		const s = enemySprite(d.sprite, Math.floor(this.t / 10) % 2);
		let sy = 1;
		if (
			(this.state === "hop" && this.st < 14 && this.onGround) ||
			(this.state === "charge" && this.st < (this.fury ? 22 : 32))
		)
			sy = 0.85;
		const dx =
			this.state === "charge" || this.state === "roar" || this.state === "dying"
				? this.jitter(this.state !== "charge" || this.st < 32)
				: 0;
		c.save();
		c.translate(Math.round(this.cx + dx), Math.round(this.bottom + 1));
		c.scale(this.dir < 0 ? -2 : 2, 2 * sy);
		c.drawImage(s.img, -s.ax, -s.ay);
		c.restore();
		if (this.state === "dizzy") {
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

// ───────────────── 部屋 ─────────────────

const row = (inner: string): string => `X${inner}X`;
const rep = (s: string, n: number): string[] => Array<string>(n).fill(s);
const dots = (n: number): string => ".".repeat(n);

/** 剣士の 道場（本気の たたかい）と カゲポムの 部屋。どちらも 14行・まんなかの 床は 立てる */
export const RIVAL_ROOM: Record<"kenshi" | "kage", RoomDef> = {
	kenshi: {
		sky: "ruins",
		theme: "ruins",
		boss: true,
		rows: [
			"X".repeat(26),
			...rep(row(dots(24)), 7),
			row("...====..........====..."),
			...rep(row(dots(24)), 2),
			row("..P.................K..."),
			row("#".repeat(24)),
			"X".repeat(26),
		],
	},
	kage: {
		sky: "ruins",
		theme: "ruins",
		boss: true,
		rows: [
			"X".repeat(26),
			...rep(row(dots(24)), 6),
			row("..........====.........."),
			...rep(row(dots(24)), 3),
			row("..P.................K..."),
			row("#".repeat(24)),
			"X".repeat(26),
		],
	},
};

/** 剣士の 道場への 道：部下が まちぶせ */
export const RIVAL_GATE: RoomDef = {
	sky: "ruins",
	theme: "ruins",
	rows: [
		...rep(dots(48), 6),
		"...........o.o.o...............o.o.o............",
		"..........=====...............=====.............",
		...rep(dots(48), 2),
		"..P.....j.....b.....x.......j.....b...a.....D...",
		...rep("#".repeat(48), 3),
	],
};

/** ボスラッシュの はじまりの 部屋：すきな コピーを 1つ えらぶ（* に ならぶ） */
export const RUSH_GIFTS: Ability[] = [
	"sword",
	"axe",
	"hammer",
	"fire",
	"ice",
	"dragon",
	"witch",
	"unicorn",
];

export const RUSH_LOBBY: RoomDef = {
	sky: "ruins",
	theme: "ruins",
	gifts: RUSH_GIFTS,
	rows: [
		"X".repeat(30),
		...rep(row(dots(28)), 7),
		row("....*..*..*..*..*..*..*..*.."),
		row(dots(28)),
		row("..P...................a..D.."),
		row("#".repeat(28)),
		"X".repeat(30),
	],
};
