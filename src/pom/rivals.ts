// エリアの ボスとは べつの 強敵たち。
//
// なぞの 剣士（kenshi）：笠を かぶり 赤い えりまきを なびかせる 旅の 剣士。
//   各エリアの ステージの とちゅうで、画面の はしから とびこんで くる 中ボス。その エリアの 敵を 部下に つれている
//   （エリア1 ドングリン・2 ハサミン・3 ユキマル・4 ヒノコ・5 ナイトン）。
//   体力が なくなると たおれずに 部下ごと 空へ とびさる（りんごを おいていく）。
//   会うたびに わざが 1つ ふえる。エリア5の 地図の おくの 道場で、本気の ボスとして まちかまえている。
//   ・いあい（1回目〜）：刀を かまえて 光ったら（予告）ふみこんで 切る。4回目から 2れんぞく、おこると +1。
//   ・つきかげ（1回目〜）：刀を ふりあげて（予告）地面を はしる 三日月。すいこめる（のみこむと 剣）。4回目から 上にも。
//   ・ひらり（2回目〜）：とびあがり、真上から つきおろす。着地の あとに すき。
//   ・かまえ（3回目〜）：青く 光る あいだ、前からの 攻撃を はじいて すぐ 切りかえす。うしろか 上から ねらう。
//   ・いっせん（4回目〜）：きえて、ポムの 高さに 赤い 線（予告）→ 画面の はしから はしまで 切る。とぶか しゃがむ。
//   ・よびだし：部下を 2人 よぶ（中ボスの ときだけ。部下は すいこめる）。
//   ・刀の 雨（道場で おこったら）：床の しるしの 場所へ 刀が 落ちる。しるしの ない すきまに 立つ。
//   剣士も 黒い 光を おっている。中ボスで 体力が なくなると、画面の 上を よこぎる 黒い 光に 気づき（!）、
//   それを おって とびさる。道場で まけると ひざを つき、うなずいて、黒幕の いる 右上を 刀で さして さっていく。
//   黒幕との たたかいで 黒幕が おこると かけつけ、いっせんで 結晶を ぜんぶ くだいて くれる（KenshiAlly）。
// カゲポム（kage）：ポムの 影から 生まれた にせもの。ボスラッシュの さいごと、黒幕の 手前で まつ。
//   エリア4・5では 遠くの 足場から ポムを 見て、わらって 黒い 光に なって きえる（Peek）。
//   黒幕の 手前では、黒い 光が ポムの 影に とびこみ、影が はがれて カゲポムに なる（とりつかれて むらさきに 光る）。
//   すがたは ポムの 色を ぬいた 影。ポムが いま もっている コピーの 形を まねる。
//   ・かげダッシュ：ぎゅっと ちぢんで（予告）かべまで はしる。かべで 目を まわす。
//   ・すいこみ：口を あけて ポムを すいよせ（予告）、影の 星を はく（かべで 止まると すいこめる）。
//   ・ふみつけ：たかく とんで 真上から おちる。着地で 影の 星が 左右へ はしる。
//   ・かがみ：むらさきに 光ったら（予告）しばらく ポムと 左右 反対に うごき、ポムが とぶと いっしょに とぶ。
// 中ボス（エリアごとの 専用の 中ボス）は midbosses.ts。
// 中ボスの たたかいでは 画面が とまり（world.ts の lock）、たおすまで 先へ すすめない。

import { noise, tone } from "../shared/audio";
import { drawSprite, Pix, type Sprite, sprite } from "../shared/pixel";
import { type PomPose, pomSprite } from "./art";
import { BossBase, type BossKind, spawnBoss } from "./bosses";
import { type Ability, MAX_FALL, T, W } from "./consts";
import { ENEMY_OF, Entity } from "./entities";
import { drawWisp, Nox, Robo, Roc, Wisp } from "./giants";
import type { RoomDef } from "./level";
import { type MidBossKind, midBossDrop, spawnMidBoss } from "./midbosses";
import { se } from "./sound";
import type { World } from "./world";

export type AnyBossKind = BossKind | "kenshi" | "kage" | "robo" | "roc" | "nox";
export type MidKind = "kenshi" | MidBossKind;

const ROAR_T = 60;

const clamp = (v: number, a: number, b: number): number =>
	Math.max(a, Math.min(b, v));

const sfx = {
	glint: () =>
		tone({ freq: 2400, to: 3600, dur: 0.12, type: "sine", vol: 0.1 }),
	slash: () => noise({ dur: 0.18, freq: 2800, to: 900, q: 1.2, vol: 0.18 }),
	whoosh: () => noise({ dur: 0.3, freq: 700, to: 2200, q: 1, vol: 0.12 }),
	suck: () => noise({ dur: 0.5, freq: 1600, to: 400, q: 1.2, vol: 0.1 }),
	giggle: () => {
		for (let i = 0; i < 3; i++)
			tone({
				freq: 900 + i * 120,
				to: 700 + i * 120,
				dur: 0.07,
				type: "triangle",
				vol: 0.06,
				at: i * 0.09,
			});
	},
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
	if (kind === "kenshi") return new Kenshi(cx, bottom, hp, 5, false);
	if (kind === "kage") return new Kage(cx, bottom, hp, possessed);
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
		? new Kenshi(cx, bottom, 10 + area * 3, area, true)
		: spawnMidBoss(kind, cx, bottom, 12 + area * 3);

/** 中ボスの 戦利品（たおした あとに 出す コピー。なければ none） */
export const midDrop = (b: Entity): Ability => midBossDrop(b);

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

export type KenPose =
	| "stand"
	| "run1"
	| "run2"
	| "raise"
	| "slash"
	| "jump"
	| "stab"
	| "guard"
	| "kneel"
	| "point";

const KW = 48;
const KH = 40;
const KCX = 24;
const KBASE = 37;

const makeKenshi = (pose: KenPose, white: boolean): Sprite => {
	const p = new Pix(KW, KH);
	const cx = KCX;
	const cy = KBASE - (pose === "kneel" ? 5 : 9);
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
		case "guard":
			sword(cx - 6, cy - 4, cx - 20, cy - 9);
			break;
		case "stab":
			sword(cx - 1, cy + 4, cx - 1, cy + 14);
			break;
		case "kneel":
			// 刀を 地面に たてて ひざを つく
			sword(cx - 10, cy - 4, cx - 10, KBASE);
			break;
		case "point":
			// 刀で ななめ 上を さす
			sword(cx - 6, cy - 6, cx - 20, cy - 20);
			break;
	}
	p.outline("#14122a");
	return sprite(white ? p.silhouette("#ffffff") : p, KCX, KBASE + 1);
};

const kenCache = new Map<string, Sprite>();
export const kenshiSprite = (pose: KenPose, white: boolean): Sprite => {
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
	| "guard"
	| "flash"
	| "rain"
	| "call"
	| "rest"
	| "leave";

/** 会うたびの 部下（エリア1〜5・道場） */
const CREW = ["w", "k", "i", "f", "j", "j"];

/** その 列で 下へ さがして はじめの 立てる 床（px） */
const floorBelow = (w: World, x: number, fromY: number): number => {
	const L = w.level;
	for (let ty = Math.max(0, Math.floor(fromY / T)); ty < L.h; ty++)
		if (L.standableAt(x, ty * T + 1)) return ty * T;
	return L.ph;
};

/** いっせんの 線（予告の 線は 剣士が 描く。これは 切った しゅんかんの 当たり） */
class Streak extends Entity {
	constructor(x0: number, x1: number, cy: number) {
		super();
		this.x = x0;
		this.w = x1 - x0;
		this.y = cy - 6;
		this.h = 12;
		this.harmful = true;
		this.layer = 2;
	}

	update(): void {
		this.t++;
		this.harmful = this.t < 6;
		if (this.t > 16) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		const k = this.t / 16;
		c.fillStyle = `rgba(255,255,255,${1 - k})`;
		c.fillRect(this.x, Math.round(this.cy) - 1, this.w, 3);
		c.fillStyle = `rgba(255,90,110,${0.7 - k * 0.7})`;
		c.fillRect(this.x, Math.round(this.cy) - 3, this.w, 1);
		c.fillRect(this.x, Math.round(this.cy) + 3, this.w, 1);
	}
}

/** 空から 落ちる 刀の 雨（道場の 本気の とき） */
class FallBlade extends Entity {
	constructor(
		cx: number,
		top: number,
		private readonly floor: number,
		private readonly wait: number,
	) {
		super();
		this.w = 6;
		this.h = 16;
		this.x = cx - 3;
		this.y = top;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		if (this.t < this.wait) return;
		this.harmful = true;
		this.y += 6;
		if (this.bottom >= this.floor) {
			this.dead = true;
			w.sparkle(this.cx, this.floor - 4, 2);
			// 床に 三日月の かけらを のこす（すいこめる）
			if (Math.random() < 0.5) w.add(new Crescent(this.cx, this.floor - 8, 0));
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		const x = Math.round(this.cx);
		if (this.t < this.wait) {
			if (this.t % 8 < 5) {
				c.fillStyle = "#ff4a5a";
				c.fillRect(x - 4, this.floor - 2, 9, 2);
				c.fillRect(x, this.floor - 7, 1, 4);
			}
			return;
		}
		c.fillStyle = "#e8eef8";
		c.fillRect(x - 1, Math.round(this.y), 3, 12);
		c.fillStyle = "#5a3a22";
		c.fillRect(x - 1, Math.round(this.y) - 4, 3, 4);
		c.fillStyle = "#d8b046";
		c.fillRect(x - 3, Math.round(this.y), 7, 1);
	}
}

export class Kenshi extends BossBase<KenState> {
	private combo = 0;
	private thrust = false;
	private crew: Entity[] = [];
	private ex0 = 0;
	private ey0 = 0;
	private ex1 = 0;
	private ey1 = 0;
	private lineY = 0;
	private lineX0 = 0;
	private lineX1 = 0;
	private rained = false;
	/** にげる 黒い 光（中ボスの おわりに おう） */
	private chase: Wisp | null = null;
	/** 光を おって とびあがった フレーム */
	private gone = 0;

	/**
	 * rank：会った 回数（0〜4＝エリア1〜5の 中ボス、5＝道場）。会うたびに わざが 1つ ふえる
	 * 0 いあい・つきかげ　1 ＋ひらり　2 ＋かまえ（はねかえし）　3 ＋いっせん　4 いあい・つきかげが 2れんぞく
	 * 5（道場）ぜんぶ ＋ おこると 刀の 雨
	 */
	constructor(
		cx: number,
		bottom: number,
		hp: number,
		readonly rank: number,
		readonly mid: boolean,
	) {
		super(cx, bottom, 16, 20, hp);
		this.points = mid ? 3000 : 8000;
	}

	/** いあいの 予告の 長さ */
	private get wind(): number {
		return this.fury ? 14 : 22;
	}

	private get combos(): number {
		return (this.rank >= 4 ? 2 : 1) + (this.fury ? 1 : 0);
	}

	private callCrew(w: World, n: number): void {
		this.crew = this.crew.filter((e) => !e.dead);
		const ch = CREW[Math.min(this.rank, CREW.length - 1)];
		for (let i = 0; i < n && this.crew.length < 3; i++) {
			const side = i % 2 ? -1 : 1;
			const x = clamp(
				(w.arena.x0 + w.arena.x1) / 2 + side * 124,
				T * 1.5,
				w.level.pw - T * 1.5,
			);
			const e = ENEMY_OF[ch](x, floorBelow(w, x, this.y - T));
			e.vy = -3;
			w.add(e);
			w.poof(e.cx, e.cy);
			this.crew.push(e);
		}
		se.roar();
	}

	private moves(): KenState[] {
		const m: KenState[] = ["walk", "wave"];
		if (this.rank >= 1) m.push("leap");
		if (this.rank >= 2) m.push("guard");
		m.push("walk");
		if (this.rank >= 3) m.push("flash");
		if (this.mid) m.push("call");
		if (!this.mid && this.angry && !this.rained) m.push("rain");
		return m;
	}

	hurt(w: World, dmg: number, fromX: number): boolean {
		// かまえ：前からの 攻撃を はじいて すぐに 切りかえす
		if (this.state === "guard" && this.st > 6) {
			if (Math.sign(fromX - this.cx) === this.dir || fromX === this.cx) {
				sfx.glint();
				w.sparkle(this.cx + this.dir * 8, this.cy, 3);
				this.go("iai");
				this.st = this.wind - 2;
				this.face(w);
				return false;
			}
		}
		return super.hurt(w, dmg, fromX);
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		switch (this.state) {
			case "sleep":
				if (this.mid) {
					// 画面の はしから とびこむ（とびこむ あいだは 当たらない）
					if (this.st === 1) {
						this.ex1 = this.x;
						this.ey1 = this.y;
						const a = w.arena;
						const side = this.cx > (a.x0 + a.x1) / 2 ? 1 : -1;
						this.ex0 = side > 0 ? a.x1 + 8 : a.x0 - this.w - 8;
						this.ey0 = this.y - 30;
						this.dir = -side;
						this.hide(true);
					}
					const k = Math.min(1, this.st / 36);
					this.x = this.ex0 + (this.ex1 - this.ex0) * k;
					this.y =
						this.ey0 + (this.ey1 - this.ey0) * k - Math.sin(Math.PI * k) * 40;
					if (k >= 1) {
						this.hide(false);
						this.go("roar");
						w.shake(12, 2);
						sfx.slash();
					}
					return;
				}
				if (Math.abs(p.cx - this.cx) < 150 || this.st > 120) {
					this.go("roar");
					w.shake(20, 2);
					sfx.slash();
				}
				break;
			case "roar":
				this.face(w);
				if (this.st === 16 && this.mid) this.callCrew(w, 2);
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle": {
				this.vx *= 0.7;
				this.face(w);
				if (this.st > (this.angry ? 16 : 30)) {
					this.crew = this.crew.filter((e) => !e.dead);
					const crewLeft = this.crew.length > 0;
					const m = this.pick(
						w,
						this.moves(),
						(s) => s === "wave" || s === "rain" || (s === "call" && !crewLeft),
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
						if (++this.combo < this.combos) {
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
				// 4回目 いじょう：上にも もう1つ
				if (this.rank >= 4 && this.st === k + 14)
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
			case "guard":
				this.vx = 0;
				this.face(w);
				if (this.st === 1) sfx.glint();
				if (this.st > (this.fury ? 60 : 80)) this.go("idle");
				break;
			case "flash": {
				// いっせん：きえて、ポムの 高さに 赤い 線（予告）→ 画面の はしから はしまで 切る
				const warn = this.fury ? 28 : 40;
				if (this.st === 1) {
					this.vx = 0;
					this.hide(true);
					w.poof(this.cx, this.cy);
					sfx.whoosh();
					this.lineX0 = w.camX + 8;
					this.lineX1 = w.camX + W - 8;
				}
				if (this.st < warn - 10) this.lineY = p.cy;
				if (this.st === warn) {
					const toRight = p.cx < w.camX + W / 2;
					this.dir = toRight ? -1 : 1;
					this.x = toRight ? this.lineX1 - this.w - 8 : this.lineX0 + 8;
					this.y = floorBelow(w, this.cx, this.lineY - 8) - this.h;
					this.vy = 0;
					this.hide(false);
					this.shoot(w, new Streak(this.lineX0, this.lineX1, this.lineY));
					sfx.slash();
					w.shake(8, 2);
				}
				if (this.st > warn + 30) this.go("rest");
				if (this.st < warn) return;
				break;
			}
			case "rain": {
				// 刀の 雨：床の しるしの 場所へ 刀が 落ちる（すきまに 立つ）
				this.vx = 0;
				if (this.st === 1) {
					this.rained = true;
					sfx.glint();
					const gapAt = Math.floor(Math.random() * 6);
					for (let i = 0; i < 7; i++) {
						if (i === gapAt) continue;
						const x = w.camX + 24 + i * ((W - 48) / 6);
						this.shoot(
							w,
							new FallBlade(x, w.camY - 20, floorBelow(w, x, w.camY + 20), 50),
						);
					}
					this.callCrew(w, 2);
				}
				if (this.st > 90) this.go("idle");
				break;
			}
			case "call":
				this.vx = 0;
				if (this.st === 18) this.callCrew(w, 2);
				if (this.st > 44) this.go("idle");
				break;
			case "rest":
				this.vx *= 0.8;
				if (this.st > (this.fury ? 24 : 40)) {
					// 道場：一度 おこったら もう一度 刀の 雨も
					if (
						!this.mid &&
						this.angry &&
						this.rained &&
						this.hp < this.maxHp / 4
					)
						this.rained = false;
					this.go("idle");
				}
				break;
			case "dying":
				if (this.st === 1) {
					this.harmful = false;
					this.enemy = false;
					this.vx = 0;
					for (const e of this.crew)
						if (!e.dead) {
							e.dead = true;
							w.poof(e.cx, e.cy);
						}
				}
				if (this.mid ? this.chaseTick(w) : this.farewellTick(w)) return;
				break;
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

	/**
	 * 中ボスの おわり：黒い 光が 画面の 上を よこぎる → 気づいて（!）→ おって とびさる。
	 * 空へ とんだら true（ふつうの 落下は しない）
	 */
	private chaseTick(w: World): boolean {
		const s = this.st;
		if (s === 12) {
			this.chase = new Wisp(w.camX - 12, w.camY + 46, "pass");
			w.add(this.chase);
		}
		if (s === 22) sfx.glint();
		if (!this.gone) {
			// 光を 目で おい、頭の 上を とおりすぎたら とびあがって おう
			if (s >= 22 && this.chase) this.dir = this.chase.cx < this.cx ? -1 : 1;
			const passed = !!this.chase && this.chase.cx > this.cx + 24;
			if (s < 40 || (!passed && s < 100)) return false;
			this.gone = s;
			this.dir = 1;
			this.vy = -7.5;
			this.vx = 2.6;
			sfx.whoosh();
			w.dust(this.cx, this.bottom);
		}
		this.x += this.vx;
		this.y += this.vy;
		this.vy += 0.12;
		if (s > this.gone + 60) {
			this.dead = true;
			w.bossDefeated(this);
		}
		return true;
	}

	/** 道場で まけた：ひざを つく → 立って うなずく → 右上（黒幕の ほう）を 刀で さす → とびさる */
	private farewellTick(w: World): boolean {
		const s = this.st;
		if (s === 60) this.face(w);
		if (s === 104) {
			this.dir = 1;
			sfx.glint();
		}
		if (s < 150) return false;
		if (s === 150) {
			this.vy = -8;
			this.vx = 2.4;
			sfx.whoosh();
			w.dust(this.cx, this.bottom);
		}
		this.x += this.vx;
		this.y += this.vy;
		this.vy += 0.12;
		if (s > 210) {
			this.dead = true;
			w.bossDefeated(this);
		}
		return true;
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
			case "rain":
				return "raise";
			case "guard":
				return "guard";
			case "flash":
				return "slash";
			case "leap":
				return this.thrust ? "stab" : this.onGround ? "stand" : "jump";
			case "sleep":
				return this.mid ? "jump" : "stand";
			case "dying":
				if (this.mid) return this.gone ? "jump" : "stand";
				return this.st < 60
					? "kneel"
					: this.st < 104
						? "stand"
						: this.st < 150
							? "point"
							: "jump";
			default:
				return "stand";
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.state === "dying") {
			const s = this.st;
			// うなずく
			const nod = !this.mid && ((s >= 72 && s < 78) || (s >= 86 && s < 92));
			drawSprite(
				c,
				kenshiSprite(this.pose(), false),
				this.cx,
				this.bottom + 1 + (nod ? 1 : 0),
				this.dir > 0,
			);
			// 気づいた！
			if (this.mid && s >= 22 && !this.gone) bang(c, this.cx, this.bottom - 44);
			// 刀の さきが きらっと 光る
			if (!this.mid && s >= 110 && s < 146 && s % 8 < 4) {
				const gx = Math.round(this.cx + this.dir * 20);
				const gy = Math.round(this.bottom - 29);
				c.fillStyle = "#ffffff";
				c.fillRect(gx - 3, gy, 7, 1);
				c.fillRect(gx, gy - 3, 1, 7);
			}
			return;
		}
		// いっせんの 予告の 線
		if (this.state === "flash" && this.hidden && this.st % 6 < 4) {
			c.fillStyle = "#ff4a5a";
			c.fillRect(
				this.lineX0,
				Math.round(this.lineY),
				this.lineX1 - this.lineX0,
				1,
			);
		}
		if (this.hidden) return;
		// かまえ：青く 光る
		if (this.state === "guard" && this.st % 6 < 4) {
			c.strokeStyle = "#8ad8ff";
			c.lineWidth = 1;
			c.beginPath();
			c.arc(this.cx + this.dir * 4, this.cy, 15, 0, Math.PI * 2);
			c.stroke();
		}
		const s = kenshiSprite(this.pose(), this.flashing);
		let dx = 0;
		if (this.state === "iai" && this.st < this.wind) dx = this.jitter(true);
		drawSprite(c, s, this.cx + dx, this.bottom + 1, this.dir > 0);
		// いあい・つきかげの 予告：刀が きらっと 光る
		if (
			(this.state === "iai" && this.st < this.wind && this.st % 8 < 4) ||
			(this.state === "wave" &&
				this.st < (this.fury ? 16 : 26) &&
				this.st % 8 < 4)
		) {
			c.fillStyle = "#ffffff";
			const gx = this.cx + this.dir * 10;
			const gy = this.state === "wave" ? this.y - 18 : this.bottom - 6;
			c.fillRect(Math.round(gx) - 3, Math.round(gy), 7, 1);
			c.fillRect(Math.round(gx), Math.round(gy) - 3, 1, 7);
		}
	}
}

// ───────────────── カゲポム ─────────────────

const shadowCache = new Map<string, Sprite>();
/** ポムの 絵を 影の 色に ぬりかえる（ふちと 目は 赤く 光る） */
export const shadowSprite = (
	pose: PomPose,
	ab: Ability,
	white: boolean,
): Sprite => {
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
	/** 生まれる ところ（黒い 光の 位置・影が はがれた 場所・立つ 場所） */
	private wx = 0;
	private wy = 0;
	private peelX = 0;
	private homeX = 0;

	constructor(
		cx: number,
		bottom: number,
		hp: number,
		/** 黒い 光が ポムの 影から うみだす（黒幕の 手前） */
		readonly born = false,
	) {
		super(cx, bottom, 13, 13, hp);
		this.points = 10000;
		if (born) this.hide(true);
	}

	/** 黒い 光が 空から おりて ポムの 影に とびこみ、影が はがれて 立つ */
	private birth(w: World): void {
		const s = this.st;
		const p = w.player;
		if (s === 1) {
			this.homeX = this.x;
			this.wx = w.camX + W / 2;
			this.wy = w.camY - 10;
		}
		if (s < 60) {
			const k = Math.min(1, s / 56);
			this.wx += (p.cx - this.wx) * 0.08;
			this.wy = w.camY - 10 + (p.bottom - 3 - (w.camY - 10)) * k * k;
			if (s === 20) sfx.giggle();
			return;
		}
		if (s === 60) {
			this.peelX = p.cx;
			this.x = p.cx - this.w / 2;
			this.y = p.bottom - this.h;
			w.flash(6);
			w.sparkle(p.cx, p.bottom - 2, 6);
			sfx.mirror();
		}
		if (s >= 96) {
			// 立つ 場所へ すべっていく
			const k = Math.min(1, (s - 96) / 40);
			this.x =
				this.peelX - this.w / 2 + (this.homeX - this.peelX + this.w / 2) * k;
			this.dir = this.homeX > this.peelX ? 1 : -1;
		}
		if (s > 140) {
			this.x = this.homeX;
			this.hide(false);
			this.go("roar");
			w.shake(30, 2);
			se.roar();
		}
	}

	update(w: World): void {
		this.tick();
		this.st++;
		const p = w.player;
		switch (this.state) {
			case "sleep":
				this.look = p.ability;
				if (this.born) {
					this.birth(w);
					return;
				}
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
		if (this.born && this.state === "sleep") {
			const s = this.st;
			if (s < 60) {
				drawWisp(c, this.wx, this.wy, this.t, 0.9);
				return;
			}
			// 影が 地面から はがれて 立ちあがる
			const k = Math.min(1, (s - 60) / 30);
			const pose: PomPose =
				s < 96 ? "stand" : Math.floor(s / 5) % 2 ? "run1" : "run2";
			c.save();
			c.translate(Math.round(this.cx), Math.round(this.bottom));
			c.scale(1, Math.max(0.1, k));
			drawSprite(c, shadowSprite(pose, this.look, false), 0, 0, this.dir < 0);
			c.restore();
			return;
		}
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

// ───────────────── 物語の 出番 ─────────────────

/** 「!」（気づいた しるし） */
const bang = (c: CanvasRenderingContext2D, x: number, y: number): void => {
	const bx = Math.round(x);
	const by = Math.round(y);
	c.fillStyle = "#14112a";
	c.fillRect(bx - 2, by - 1, 4, 10);
	c.fillStyle = "#ffe14d";
	c.fillRect(bx - 1, by, 2, 5);
	c.fillRect(bx - 1, by + 6, 2, 2);
};

/**
 * カゲポムの 伏線：遠くの 足場に あらわれて ポムを 見つめ、くすっと わらって
 * 影の ように とけ、小さな 黒い 光に なって にげる。さわっても いたくない。
 */
export class Peek extends Entity {
	private dir = -1;
	private melt = 0;

	constructor(cx: number, bottom: number) {
		super();
		this.w = 13;
		this.h = 13;
		this.x = cx - 6.5;
		this.y = bottom - 13;
		this.layer = 0;
	}

	update(w: World): void {
		this.t++;
		const p = w.player;
		this.dir = p.cx < this.cx ? -1 : 1;
		// 近づかれたら すぐ きえる
		if (!this.melt && (this.t > 110 || Math.abs(p.cx - this.cx) < 48))
			this.melt = 1;
		if (this.t === 60) sfx.giggle();
		if (this.melt) {
			this.melt++;
			if (this.melt === 24) {
				w.add(new Wisp(this.cx, this.bottom - 4, "small"));
				this.dead = true;
			}
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		const rise = Math.min(1, this.t / 16);
		const k = this.melt ? Math.max(0.05, 1 - this.melt / 24) : rise;
		const hop = this.t >= 60 && this.t < 72 ? 2 : 0;
		c.save();
		c.globalAlpha = 0.85;
		c.translate(Math.round(this.cx), Math.round(this.bottom - hop));
		c.scale(this.melt ? 1 + (1 - k) * 0.6 : 1, k);
		drawSprite(
			c,
			shadowSprite(hop ? "jump" : "stand", "none", false),
			0,
			0,
			this.dir < 0,
		);
		c.restore();
	}
}

/**
 * 黒幕との たたかいに かけつける 剣士（みかた。当たらない）。
 * 画面の 左から とびこみ → 刀が 光り → 黒幕の 高さを いっせん（結晶が ぜんぶ くだける）→ ポムに うなずいて とびさる。
 */
export class KenshiAlly extends Entity {
	private dir = 1;
	private ex0 = 0;
	private ey0 = 0;
	private ex1 = 0;
	private ey1 = 0;
	private lineY = 0;
	private lineX0 = 0;
	private lineX1 = 0;

	constructor(
		w: World,
		private readonly nox: Nox,
	) {
		super();
		this.w = 16;
		this.h = 20;
		this.layer = 2;
		const x = w.camX + 40;
		this.ex0 = w.camX - 24;
		this.ey0 = w.camY + 20;
		this.ex1 = x - this.w / 2;
		this.ey1 = floorBelow(w, x, w.camY + 20) - this.h;
		this.x = this.ex0;
		this.y = this.ey0;
	}

	update(w: World): void {
		this.t++;
		const s = this.t;
		if (s <= 36) {
			const k = s / 36;
			this.x = this.ex0 + (this.ex1 - this.ex0) * k;
			this.y =
				this.ey0 + (this.ey1 - this.ey0) * k - Math.sin(Math.PI * k) * 30;
			if (s === 1) sfx.whoosh();
			if (s === 36) {
				w.dust(this.cx, this.bottom);
				se.stomp();
			}
			return;
		}
		if (s === 40) {
			this.dir = this.nox.cx < this.cx ? -1 : 1;
			sfx.glint();
		}
		if (s === 60) {
			// いっせん：黒幕の 高さを 画面の はしから はしまで
			this.lineY = this.nox.cy;
			this.lineX0 = w.camX + 6;
			this.lineX1 = w.camX + W - 6;
			const toRight = this.dir > 0;
			this.x = toRight ? this.lineX1 - this.w - 30 : this.lineX0 + 30;
			sfx.slash();
			this.nox.shatter(w);
		}
		if (s === 96) {
			this.dir = w.player.cx < this.cx ? -1 : 1;
		}
		if (s === 136) {
			this.vy = -8;
			this.vx = this.cx > w.camX + W / 2 ? 2.4 : -2.4;
			sfx.whoosh();
			w.dust(this.cx, this.bottom);
		}
		if (s > 136) {
			this.x += this.vx;
			this.y += this.vy;
			this.vy += 0.12;
		}
		if (s > 200) this.dead = true;
	}

	draw(c: CanvasRenderingContext2D): void {
		const s = this.t;
		// いっせんの あと
		if (s >= 60 && s < 76) {
			const k = (s - 60) / 16;
			c.fillStyle = s < 64 ? "#ffffff" : `rgba(255,120,140,${1 - k})`;
			const h = s < 64 ? 3 : 1;
			c.fillRect(
				this.lineX0,
				Math.round(this.lineY - h / 2),
				this.lineX1 - this.lineX0,
				h,
			);
		}
		const pose: KenPose =
			s <= 36
				? "jump"
				: s < 60
					? "stand"
					: s < 96
						? "slash"
						: s < 136
							? "stand"
							: "jump";
		const nod = (s >= 104 && s < 110) || (s >= 118 && s < 124);
		drawSprite(
			c,
			kenshiSprite(pose, false),
			this.cx,
			this.bottom + 1 + (nod ? 1 : 0),
			this.dir > 0,
		);
		// 刀が 光る（予告）
		if (s >= 40 && s < 60 && s % 8 < 4) {
			c.fillStyle = "#ffffff";
			const gx = Math.round(this.cx + this.dir * 10);
			const gy = Math.round(this.bottom - 6);
			c.fillRect(gx - 3, gy, 7, 1);
			c.fillRect(gx, gy - 3, 1, 7);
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

/** 剣士の 道場への 道。屋根の ある 回廊（てつの とびらは スイッチで しばらく ひらく）→ 風の 塔 → 道場 */
const hall = (): string[] => {
	const r: string[][] = [];
	for (let y = 0; y < 14; y++)
		r.push([...(y < 2 ? "X" : y >= 12 ? "#" : ".").repeat(48)]);
	const put = (x: number, y: number, s: string) => {
		for (let i = 0; i < s.length; i++) r[y][x + i] = s[i];
	};
	put(12, 4, "o.o.o");
	put(11, 5, "=====");
	put(36, 4, "o.o.o");
	put(35, 5, "=====");
	put(17, 8, "===");
	// てつの とびら（天井まで）
	for (let y = 2; y <= 11; y++) r[y][30] = "H";
	put(2, 11, "P");
	put(8, 11, "w");
	put(12, 11, "j");
	put(20, 11, "Q");
	put(25, 11, "j");
	put(34, 11, "b");
	put(39, 11, "x");
	put(41, 11, "a");
	put(44, 11, "D");
	return r.map((x) => x.join(""));
};

/** 風の 塔：左右 こうごの 棚を のぼる。ときどき 左へ 強い 風 */
const tower = (): string[] => {
	const w = (inner: string): string => {
		if (inner.length !== 18) throw new Error(`塔の 行の 長さ ${inner.length}`);
		return `X${inner}X`;
	};
	return [
		"X".repeat(20),
		w(".............D...."),
		w("..........XXXXXXXX"),
		w(dots(18)),
		w("..o.o............."),
		w(dots(18)),
		w("XXXXX====........."),
		w(dots(18)),
		w("...........j......"),
		w(".......XXXXXXXXXXX"),
		w(dots(18)),
		w(dots(18)),
		w("....a............."),
		w("XXXXXXXXX===......"),
		w(dots(18)),
		w("..............o..."),
		w(".........j........"),
		w("......XXXXXXXXXXXX"),
		w(dots(18)),
		w("...o.o.o.........."),
		w(dots(18)),
		w("XXXXXXXXXX........"),
		w(dots(18)),
		w(dots(18)),
		w("...........b......"),
		w(".......XXXXXXXXXXX"),
		w(dots(18)),
		w(dots(18)),
		w("..P..............."),
		`X${"#".repeat(18)}X`,
	];
};

export const RIVAL_ROAD: RoomDef[] = [
	{ sky: "ruins", theme: "ruins", rows: hall() },
	{
		sky: "ruins",
		theme: "ruins",
		wind: { zones: [[0, 19, -1]], calm: 200, warn: 70, gust: 110 },
		rows: tower(),
	},
];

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
