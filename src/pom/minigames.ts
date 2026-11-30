// ミニゲーム：エリアごとに 1つ（エリア地図の ふだから あそぶ）。
//
// どれも 文字は ほとんど 出さない（数字・アイコン・ボタンの 絵だけ）。流れは 共通で、
// 「3・2・1」の よーい（約1.5秒）→ あそぶ（30〜45秒）→ おわりの 旗（1秒 とまる）→ done。
// 1ステップ＝1/60秒 固定で 進めるので、リズムも フレームの 数で はかる（音の 時計には たよらない）。
// 結果の カード・ハイスコアの 保存・ポーズは 呼ぶ がわ（main.ts）が する。
//
// - わたげ（草原）：←→ で 走り、A で 上へ いきを ふいて たんぽぽの わたげを 落とさない。
//   高いほど 風が つよく 遠くへ 行く（左はしの » が 風の つよさ）。とり に ぶつかると 落ちる。
//   点＝とんだ きょり（10px で 1）＋ スター 10。
// - つり（海辺）：A を おして ため、はなして なげる（水面の ▼ が 落ちる ところ）。
//   うきが ぐっと しずんで「！」が 出たら A。早すぎると にげる。あとは A を おす／はなすで
//   黄色い 針を 緑の わくに いれつづける（上の 赤まで あげると 糸が きれる）。
//   遠く・深いほど 大きい 魚（10・30・60、金は 120）。ながぐつ・うに は 0点。
// - そり（雪山）：↑↓ で 3本の みちを かえ、A で ジャンプ。岩・ユキマルは とびこせる、ゆきだるまは よける。
//   ジャンプ台で 大ジャンプ。スター 10・大スター 50。3回 ぶつかると おわり。
// - かざん（火山）：←→ で うごき、B を おしっぱなしで すいこむ（そのあいだは のろい）。
//   ふってくる スター・りんご・金の 星を すう。ひのいし は すっても あたっても いたい。
//   つづけて すうと 倍（5こ ごとに ×2・×3・×4）、地面で 消えると もとに もどる。
// - たいこ（いせき）：上の みちの 玉は A、下の 玉は B。わくに かさなった ときに おす。
//   ぴったり（±4）100・おしい（±9）50 ＋ れんぞくの ぶん。それより 早く おすと その 玉は はずれ
//   （れんだ よけ）。音は 当てた 玉が 鳴らす（はずすと 曲が 欠ける）。
//
// メダル（銅・銀・金）の 点は 各 クラスの bars。ためしに 動かした ロボットで 合わせた：
// 金は 上手な ロボットでも 半分くらいしか とれない ところに おいている。

import { jingle, noise, noteHz, tone } from "../shared/audio";
import type { Input } from "../shared/input";
import { drawSprite, type Sprite } from "../shared/pixel";
import {
	drawBackground,
	enemySprite,
	items,
	type PomPose,
	pomSprite,
	tileImg,
} from "./art";
import { H, T, W } from "./consts";
import { type FishKind, mgArt, mgIcon } from "./minigameArt";
import { text } from "./text";

export type GameKind = "watage" | "tsuri" | "sori" | "kazan" | "taiko";

/** エリアの ならび（草原・海辺・雪山・火山・いせき） */
export const GAME_ORDER: GameKind[] = [
	"watage",
	"tsuri",
	"sori",
	"kazan",
	"taiko",
];

export interface Minigame {
	/** once per fixed 60 Hz step */
	update(input: Input): void;
	/** low-res pixel layer, 320×180 */
	drawLow(c: CanvasRenderingContext2D): void;
	/** high-res layer in the same logical 320×180 coordinates */
	drawHud(c: CanvasRenderingContext2D): void;
	/** true when the round is over and the result can be shown */
	readonly done: boolean;
	readonly score: number;
	/** 0 none, 1 bronze, 2 silver, 3 gold */
	readonly medal: 0 | 1 | 2 | 3;
}

// ───────── 小道具 ─────────

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const irnd = (n: number): number => Math.floor(Math.random() * n);
const clamp = (v: number, a: number, b: number): number =>
	Math.max(a, Math.min(b, v));
const pick = <V>(a: readonly V[]): V => a[irnd(a.length)];
/** 0〜1 の かんたんな 乱数（i で きまる。かざりの 位置に） */
const hash = (i: number): number => {
	const x = Math.sin(i * 91.345) * 47453.5453;
	return x - Math.floor(x);
};
const shuffle = (s: string): string => {
	const a = [...s];
	for (let i = a.length - 1; i > 0; i--) {
		const j = irnd(i + 1);
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a.join("");
};

// ───────── 効果音（その場で 合成） ─────────

const sfx = {
	count: () => tone({ freq: 660, dur: 0.08, vol: 0.08 }),
	go: () => jingle(["c6", "g6"], 0.06, { vol: 0.09, hold: 4 }),
	finish: () => jingle(["g5", "c6", "e6", "g6"], 0.07, { vol: 0.09, hold: 6 }),
	tick: () => tone({ freq: 1600, dur: 0.03, vol: 0.05 }),
	star: () => {
		tone({ freq: 1320, dur: 0.06, vol: 0.06 });
		tone({ freq: 1760, dur: 0.12, vol: 0.06, at: 0.05 });
	},
	bigStar: () =>
		jingle(["e6", "g6", "c7"], 0.05, { type: "triangle", vol: 0.2 }),
	blow: () => noise({ dur: 0.16, freq: 1300, to: 600, vol: 0.16 }),
	lift: () =>
		tone({ freq: 500, to: 900, dur: 0.1, type: "triangle", vol: 0.14 }),
	bonk: () => tone({ freq: 420, to: 160, dur: 0.14, vol: 0.1 }),
	hurt: () =>
		tone({ freq: 520, to: 130, dur: 0.3, type: "sawtooth", vol: 0.14 }),
	whoosh: () => noise({ dur: 0.18, freq: 1400, to: 3000, q: 1, vol: 0.12 }),
	plop: () => {
		tone({ freq: 700, to: 260, dur: 0.1, type: "sine", vol: 0.18 });
		noise({ dur: 0.12, freq: 1400, to: 500, q: 0.8, vol: 0.1 });
	},
	nibble: () => tone({ freq: 900, to: 700, dur: 0.04, type: "sine", vol: 0.1 }),
	bite: () => {
		noise({ dur: 0.22, freq: 1000, to: 300, q: 0.8, vol: 0.22 });
		tone({ freq: 1200, dur: 0.06, vol: 0.06 });
	},
	hook: () => jingle(["c6", "e6"], 0.04, { vol: 0.08 }),
	reel: () => tone({ freq: 1900, dur: 0.02, vol: 0.025 }),
	snap: () => {
		noise({ dur: 0.12, freq: 3200, q: 2, vol: 0.16 });
		tone({ freq: 900, to: 200, dur: 0.22, vol: 0.06 });
	},
	splash: () => noise({ dur: 0.25, freq: 1200, to: 300, q: 0.8, vol: 0.18 }),
	catch: () =>
		jingle(["e5", "g5", "c6", "e6"], 0.06, {
			type: "triangle",
			vol: 0.22,
			hold: 4,
		}),
	dud: () => jingle(["e4", "c4"], 0.1, { type: "triangle", vol: 0.2 }),
	jump: () => tone({ freq: 380, to: 760, dur: 0.1, vol: 0.1 }),
	land: () => noise({ dur: 0.07, freq: 500, vol: 0.1 }),
	boing: () =>
		tone({ freq: 220, to: 880, dur: 0.18, type: "triangle", vol: 0.24 }),
	lane: () => noise({ dur: 0.06, freq: 2600, to: 1600, q: 1.5, vol: 0.06 }),
	crash: () => {
		noise({ dur: 0.28, freq: 700, to: 150, q: 0.7, vol: 0.3 });
		tone({ freq: 400, to: 110, dur: 0.25, type: "sawtooth", vol: 0.1 });
	},
	rumble: () => noise({ dur: 0.6, freq: 150, to: 90, q: 0.7, vol: 0.26 }),
	erupt: () => {
		noise({ dur: 0.4, freq: 320, to: 80, q: 0.6, vol: 0.32 });
		tone({ freq: 90, to: 50, dur: 0.3, type: "sine", vol: 0.3 });
	},
	inhale: () => noise({ dur: 0.28, freq: 500, to: 2400, q: 2, vol: 0.12 }),
	gulp: () => tone({ freq: 240, to: 110, dur: 0.12, vol: 0.14 }),
	boom: () => noise({ dur: 0.3, freq: 300, to: 90, q: 0.6, vol: 0.3 }),
	combo: (n: number) =>
		tone({
			freq: 660 * 2 ** (Math.min(n, 14) / 12),
			dur: 0.07,
			vol: 0.05,
			at: 0.04,
		}),
	vanish: () =>
		tone({ freq: 500, to: 220, dur: 0.12, type: "triangle", vol: 0.1 }),
	hat: () => noise({ dur: 0.03, freq: 7000, q: 1.5, vol: 0.03 }),
	tap: () => noise({ dur: 0.04, freq: 2000, q: 2, vol: 0.05 }),
};

// ───────── つぶ（低解像度）と 点の 数字（高解像度） ─────────

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	max: number;
	color: string;
	g: number;
	size: number;
}

class Sparks {
	list: Particle[] = [];

	add(
		x: number,
		y: number,
		vx: number,
		vy: number,
		color: string,
		life = 20,
		g = 0,
		size = 1,
	): void {
		this.list.push({ x, y, vx, vy, life, max: life, color, g, size });
	}

	burst(
		x: number,
		y: number,
		n: number,
		color: string,
		sp = 1.5,
		g = 0.05,
		life = 22,
		size = 1,
	): void {
		for (let i = 0; i < n; i++) {
			const a = Math.random() * Math.PI * 2;
			const s = sp * (0.4 + Math.random() * 0.6);
			this.add(
				x,
				y,
				Math.cos(a) * s,
				Math.sin(a) * s - sp * 0.3,
				color,
				life,
				g,
				size,
			);
		}
	}

	step(): void {
		for (const p of this.list) {
			p.x += p.vx;
			p.y += p.vy;
			p.vy += p.g;
			p.vx *= 0.97;
			p.life--;
		}
		this.list = this.list.filter((p) => p.life > 0);
	}

	draw(c: CanvasRenderingContext2D, ox = 0): void {
		for (const p of this.list) {
			c.globalAlpha = Math.min(1, p.life / (p.max * 0.4));
			c.fillStyle = p.color;
			c.fillRect(Math.round(p.x - ox), Math.round(p.y), p.size, p.size);
		}
		c.globalAlpha = 1;
	}
}

interface Pop {
	x: number;
	y: number;
	s: string;
	t: number;
	color: string;
}

class Pops {
	list: Pop[] = [];
	add(x: number, y: number, s: string, color = "#ffe14d"): void {
		this.list.push({ x, y, s, t: 0, color });
	}
	step(): void {
		for (const p of this.list) p.t++;
		this.list = this.list.filter((p) => p.t < 40);
	}
	draw(c: CanvasRenderingContext2D): void {
		for (const p of this.list) {
			c.globalAlpha = p.t < 28 ? 1 : (40 - p.t) / 12;
			text(c, p.s, p.x, p.y - Math.min(12, p.t * 0.7) - 6, {
				size: 9,
				align: "center",
				color: p.color,
			});
		}
		c.globalAlpha = 1;
	}
}

// ───────── 高解像度の 絵（ボタン・矢印・時計・ハート） ─────────

const disc = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	r: number,
): void => {
	c.beginPath();
	c.arc(x, y, r, 0, Math.PI * 2);
	c.fill();
};

const panel = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r = 4,
): void => {
	c.fillStyle = "#14112acc";
	c.beginPath();
	c.roundRect(x, y, w, h, r);
	c.fill();
};

/** ドット絵を 高解像度の 画面に（にじませない）。(x, y) が 基準点 */
const hiSprite = (
	c: CanvasRenderingContext2D,
	s: Sprite,
	x: number,
	y: number,
	k = 1,
	flip = false,
): void => {
	c.save();
	c.imageSmoothingEnabled = false;
	c.translate(x, y);
	if (flip) c.scale(-1, 1);
	c.drawImage(s.img, -s.ax * k, -s.ay * k, s.img.width * k, s.img.height * k);
	c.restore();
};

/** 画面の ボタンの 絵（A＝赤・B＝青）。down で へこむ */
const button = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	label: "A" | "B",
	down = false,
	r = 7.5,
): void => {
	const col = label === "A" ? ["#ff7a8a", "#d04a60"] : ["#5ab0ff", "#2f7fd8"];
	const yy = y + (down ? 1.2 : 0);
	c.fillStyle = "#14112a";
	disc(c, x, y + 1.4, r + 1.2);
	c.fillStyle = down ? col[1] : col[0];
	disc(c, x, yy, r);
	c.fillStyle = "rgba(255,255,255,0.35)";
	disc(c, x - r * 0.35, yy - r * 0.38, r * 0.3);
	text(c, label, x, yy - r * 0.72, { size: r * 1.35, align: "center" });
};

const ANGLE = {
	right: 0,
	down: Math.PI / 2,
	left: Math.PI,
	up: -Math.PI / 2,
} as const;

const arrow = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	dir: keyof typeof ANGLE,
	s = 5.5,
	color = "#ffffff",
): void => {
	c.save();
	c.translate(x, y);
	c.rotate(ANGLE[dir]);
	c.beginPath();
	c.moveTo(s, 0);
	c.lineTo(-s * 0.7, -s * 0.85);
	c.lineTo(-s * 0.7, s * 0.85);
	c.closePath();
	c.lineJoin = "round";
	c.lineWidth = 2.5;
	c.strokeStyle = "#14112a";
	c.stroke();
	c.fillStyle = color;
	c.fill();
	c.restore();
};

/** 時計（のこりの わりあい frac を 青い 扇で） */
const clock = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	frac: number,
): void => {
	c.fillStyle = "#14112a";
	disc(c, x, y, 6.6);
	c.fillStyle = "#ffffff";
	disc(c, x, y, 5.4);
	if (frac > 0) {
		c.fillStyle = frac < 0.15 ? "#ff6f6f" : "#5ab0ff";
		c.beginPath();
		c.moveTo(x, y);
		c.arc(x, y, 5.4, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
		c.closePath();
		c.fill();
	}
	c.fillStyle = "#14112a";
	c.fillRect(x - 1.5, y - 8.4, 3, 2);
};

const heart = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	on: boolean,
): void => {
	c.beginPath();
	c.moveTo(x, y + 4);
	c.bezierCurveTo(x - 6.5, y - 0.5, x - 3.6, y - 6, x, y - 2.6);
	c.bezierCurveTo(x + 3.6, y - 6, x + 6.5, y - 0.5, x, y + 4);
	c.closePath();
	c.lineJoin = "round";
	c.lineWidth = 2;
	c.strokeStyle = "#14112a";
	c.stroke();
	c.fillStyle = on ? "#ff6f8e" : "#3a3366";
	c.fill();
};

const timerHud = (
	c: CanvasRenderingContext2D,
	time: number,
	total: number,
): void => {
	panel(c, 4, 4, 46, 18);
	clock(c, 14, 13.5, time / total);
	const s = Math.ceil(time / 60);
	text(c, String(s), 45, 7.5, {
		size: 11,
		align: "right",
		color: s <= 5 ? "#ff8a8a" : "#ffffff",
	});
};

const scoreHud = (
	c: CanvasRenderingContext2D,
	score: number,
	icon: Sprite,
	k = 1,
): void => {
	panel(c, W - 78, 4, 74, 18);
	hiSprite(c, icon, W - 67, 13, k);
	text(c, String(score), W - 9, 7.5, {
		size: 11,
		align: "right",
		color: "#ffe14d",
	});
};

const heartsHud = (
	c: CanvasRenderingContext2D,
	hp: number,
	max: number,
): void => {
	panel(c, 54, 4, 8 + max * 13, 18);
	for (let i = 0; i < max; i++) heart(c, 64 + i * 13, 13.5, i < hp);
};

/** おわりの 旗（チェック）。(0, 0) が まんなか */
const finishFlag = (c: CanvasRenderingContext2D, t: number): void => {
	c.fillStyle = "#14112a";
	c.fillRect(-22, -26, 5, 56);
	c.fillStyle = "#e0e4ee";
	c.fillRect(-21, -24, 2, 52);
	c.fillStyle = "#ffe14d";
	disc(c, -19.5, -27, 3.6);
	for (let i = 0; i < 7; i++) {
		const wy = Math.sin(t * 0.25 - i * 0.9) * 1.8;
		c.fillStyle = "#14112a";
		c.fillRect(-18 + i * 6, -25 + wy, 7, 26);
		for (let j = 0; j < 4; j++) {
			c.fillStyle = (i + j) % 2 ? "#14112a" : "#ffffff";
			c.fillRect(-17 + i * 6, -24 + j * 6 + wy, 6, 6);
		}
	}
};

/** 低解像度の 1ドット線 */
const pline = (
	c: CanvasRenderingContext2D,
	ax: number,
	ay: number,
	bx: number,
	by: number,
	color: string,
): void => {
	let x0 = Math.round(ax);
	let y0 = Math.round(ay);
	const x1 = Math.round(bx);
	const y1 = Math.round(by);
	const dx = Math.abs(x1 - x0);
	const dy = -Math.abs(y1 - y0);
	const sx = x0 < x1 ? 1 : -1;
	const sy = y0 < y1 ? 1 : -1;
	let err = dx + dy;
	c.fillStyle = color;
	for (let n = 0; n < 2000; n++) {
		c.fillRect(x0, y0, 1, 1);
		if (x0 === x1 && y0 === y1) break;
		const e2 = 2 * err;
		if (e2 >= dy) {
			err += dy;
			x0 += sx;
		}
		if (e2 <= dx) {
			err += dx;
			y0 += sy;
		}
	}
};

/** 地面の マス（草と 土）を camX に あわせて ならべる */
const groundRow = (
	c: CanvasRenderingContext2D,
	camX: number,
	y: number,
	theme: "meadow" | "volcano" | "ruins",
): void => {
	const off = ((Math.floor(camX) % T) + T) % T;
	for (let x = -off; x < W; x += T) {
		const v = (((Math.floor((x + camX) / T) % 4) + 4) % 4) as number;
		c.drawImage(tileImg("grass", v, theme), x, y);
		c.drawImage(tileImg("dirt", v, theme), x, y + T);
	}
};

// ───────── 共通の 流れ ─────────

const FINISH = 60;
/** あそびはじめて しばらく 説明を 出しておく（ステップ） */
const CUE_PLAY = 150;

abstract class Round implements Minigame {
	done = false;
	score = 0;
	/** make() からの ステップ数 */
	protected t = 0;
	protected phase: "ready" | "play" | "finish" = "ready";
	/** いまの 場面に なってからの ステップ数 */
	protected pt = 0;
	/** よーいの 長さ（3つに わけて 3・2・1） */
	protected readyLen = 90;
	/** のこり時間（ステップ） */
	protected time = 0;
	protected total = 1;
	protected sparks = new Sparks();
	protected pops = new Pops();
	protected shake = 0;
	/** 説明の パネルの まんなかの y と はば */
	protected cueY = 124;
	protected cueW = 160;
	/** 銅・銀・金 に いる 点 */
	protected abstract readonly bars: readonly [number, number, number];

	get medal(): 0 | 1 | 2 | 3 {
		const [b, s, g] = this.bars;
		return this.score >= g ? 3 : this.score >= s ? 2 : this.score >= b ? 1 : 0;
	}

	update(input: Input): void {
		if (this.done) return;
		this.t++;
		this.pt++;
		if (this.phase === "ready") {
			if ((this.pt - 1) % (this.readyLen / 3) === 0) sfx.count();
			this.idle();
			if (this.pt >= this.readyLen) {
				this.phase = "play";
				this.pt = 0;
				sfx.go();
			}
			return;
		}
		if (this.phase === "finish") {
			if (this.pt >= FINISH) this.done = true;
			return;
		}
		this.sparks.step();
		this.pops.step();
		if (this.shake > 0) this.shake--;
		this.step(input);
	}

	/** 時間を 1つ へらす（のこり 5秒から 1秒ごとに こつん）。0 に なったら true */
	protected tick(): boolean {
		if (this.time > 0) {
			this.time--;
			if (this.time > 0 && this.time <= 300 && this.time % 60 === 0) sfx.tick();
		}
		return this.time <= 0;
	}

	protected end(): void {
		if (this.phase !== "play") return;
		this.phase = "finish";
		this.pt = 0;
		sfx.finish();
	}

	protected shakeXY(): [number, number] {
		if (this.shake <= 0) return [0, 0];
		const a = Math.min(3, this.shake * 0.4);
		// t で きめる（ポーズ中に 描きつづけても ゆれない）
		return [
			Math.round((hash(this.t) * 2 - 1) * a),
			Math.round((hash(this.t + 99) * 2 - 1) * a * 0.6),
		];
	}

	/** よーいの あいだ（動かさない かざりだけ） */
	protected idle(): void {}
	protected abstract step(input: Input): void;
	abstract drawLow(c: CanvasRenderingContext2D): void;
	protected abstract hud(c: CanvasRenderingContext2D): void;
	/** あそびかたの 絵（まんなか x, y） */
	protected abstract cue(
		c: CanvasRenderingContext2D,
		x: number,
		y: number,
	): void;

	drawHud(c: CanvasRenderingContext2D): void {
		c.save();
		this.hud(c);
		this.pops.draw(c);
		this.drawCue(c);
		this.overlay(c);
		c.restore();
	}

	private drawCue(c: CanvasRenderingContext2D): void {
		let a = 0;
		if (this.phase === "ready") a = Math.min(1, this.pt / 8);
		else if (this.phase === "play" && this.pt < CUE_PLAY)
			a = Math.min(1, (CUE_PLAY - this.pt) / 30);
		if (a <= 0) return;
		c.save();
		c.globalAlpha = a;
		panel(c, W / 2 - this.cueW / 2, this.cueY - 15, this.cueW, 30, 6);
		this.cue(c, W / 2, this.cueY);
		c.restore();
	}

	private overlay(c: CanvasRenderingContext2D): void {
		if (this.phase === "ready") {
			const beat = this.readyLen / 3;
			const f = Math.max(0, this.pt - 1);
			const n = 3 - Math.floor(f / beat);
			const k = (f % beat) / beat;
			const size = 40 + Math.max(0, 1 - k * 5) * 18;
			c.save();
			c.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1;
			text(c, String(n), W / 2, 48 - size / 2, {
				size,
				align: "center",
				color: "#ffe14d",
				ol: "#4a2f70",
			});
			c.restore();
		} else if (this.phase === "play" && this.pt < 30) {
			// スタート：星が はじける
			const k = this.pt / 30;
			c.save();
			c.globalAlpha = 1 - k;
			c.strokeStyle = "#ffe14d";
			c.lineWidth = 3;
			c.beginPath();
			c.arc(W / 2, 48, 12 + k * 70, 0, Math.PI * 2);
			c.stroke();
			hiSprite(c, items().goal[0], W / 2, 48, 1.6 + k * 1.6);
			c.restore();
		} else if (this.phase === "finish") {
			const k = Math.min(1, this.pt / 10);
			c.save();
			c.fillStyle = `rgba(10,8,20,${0.35 * k})`;
			c.fillRect(0, 0, W, H);
			c.translate(W / 2, 70);
			c.scale(0.5 + k * 0.5, 0.5 + k * 0.5);
			finishFlag(c, this.pt);
			c.restore();
		}
	}
}

// ═════════ わたげ（草原） ═════════

const WG = { ground: 148, top: 22, time: 45 * 60, life: 44 } as const;

interface Puff {
	x: number;
	y: number;
	vy: number;
	life: number;
}
interface Flyer {
	x: number;
	y: number;
	by: number;
	vx: number;
	vy: number;
	t: number;
	hit: boolean;
}
interface Pt {
	x: number;
	y: number;
}
interface Draft {
	x: number;
	w: number;
	up: boolean;
}

class Watage extends Round {
	protected readonly bars = [220, 400, 560] as const;
	protected cueW = 156;
	protected cueY = 104;
	/** わたげ */
	private fx = 150;
	private fy = 70;
	private fvx = 0.5;
	private fvy = 0;
	private onGround = false;
	private tumble = 0;
	/** ポム */
	private px = 120;
	private pvx = 0;
	private face: 1 | -1 = 1;
	private blowT = 0;
	private cool = 0;
	private walkT = 0;
	private camX = 22;
	private readonly startX = 150;
	private got = 0;
	private puffs: Puff[] = [];
	private birds: Flyer[] = [];
	private bits: Pt[] = [];
	private drafts: Draft[] = [];
	private spawnX = 420;
	private birdT = 320;

	constructor() {
		super();
		this.time = WG.time;
		this.total = WG.time;
	}

	/** 高さ y での 風（右向き、px/ステップ）。高いほど つよい */
	private wind(y: number): number {
		const alt = clamp((WG.ground - 6 - y) / (WG.ground - 6 - WG.top), 0, 1);
		return 0.25 + alt * 1.75;
	}

	protected idle(): void {
		this.fy = 70 + Math.sin(this.t * 0.05) * 3;
	}

	protected step(input: Input): void {
		const k = 1 - this.time / this.total;
		if (this.tick()) {
			this.end();
			return;
		}
		// ポム：はしって、A で 上へ ふく
		const dir = (input.down("right") ? 1 : 0) - (input.down("left") ? 1 : 0);
		if (dir) {
			this.pvx = clamp(this.pvx + dir * 0.4, -3, 3);
			this.face = dir > 0 ? 1 : -1;
		} else this.pvx *= 0.75;
		this.px = clamp(this.px + this.pvx, this.camX + 10, this.camX + W - 10);
		if (Math.abs(this.pvx) > 0.3) this.walkT++;
		if (this.cool > 0) this.cool--;
		if (this.blowT > 0) this.blowT--;
		if (input.pressed("a") && this.cool === 0 && this.puffs.length < 3) {
			this.puffs.push({
				x: this.px + this.face * 2,
				y: WG.ground - 16,
				vy: -4.2,
				life: WG.life,
			});
			this.cool = 12;
			this.blowT = 10;
			sfx.blow();
		}
		this.stepPuffs();
		this.stepFluff();
		this.stepBirds(k);
		this.spawnAhead(k);
		// スター
		this.bits = this.bits.filter((b) => {
			if (Math.hypot(b.x - this.fx, b.y - this.fy) >= 11) return true;
			this.got++;
			sfx.star();
			this.sparks.burst(b.x, b.y, 8, "#ffe14d", 1.4, 0.03);
			this.pops.add(b.x - this.camX, b.y - 6, "+10");
			return false;
		});
		this.camX += (this.fx - 128 - this.camX) * 0.1;
		this.score =
			Math.max(0, Math.floor((this.fx - this.startX) / 10)) + this.got * 10;
	}

	private stepPuffs(): void {
		for (const p of this.puffs) {
			if (p.life > 0 && Math.hypot(this.fx - p.x, this.fy - p.y) < 12) {
				// 上に おしあげる。わたげの 左を ふくと 前へも おす
				const pow = 0.65 + 0.35 * (p.life / WG.life);
				this.fvy = Math.max(-2.6, Math.min(this.fvy, 0) - 1.6 * pow);
				this.fvx = clamp(this.fvx + (this.fx - p.x) * 0.05, -0.4, 3.2);
				p.life = 0;
				this.sparks.burst(p.x, p.y, 6, "#ffffff", 1.2, 0.02);
				sfx.lift();
				continue;
			}
			for (const b of this.birds)
				if (!b.hit && p.life > 0 && Math.hypot(b.x - p.x, b.y - p.y) < 13) {
					b.hit = true;
					b.vy = -1.6;
					p.life = 0;
					sfx.bonk();
					this.sparks.burst(b.x, b.y, 6, "#4fa3ff", 1.2, 0.05);
				}
			p.y += p.vy;
			p.vy *= 0.96;
			p.x += this.wind(p.y) * 0.5;
			p.life--;
		}
		this.puffs = this.puffs.filter((p) => p.life > 0 && p.y > -10);
	}

	private stepFluff(): void {
		let ay = 0;
		for (const d of this.drafts)
			if (this.fx > d.x && this.fx < d.x + d.w) ay += d.up ? -0.06 : 0.055;
		this.fvx += (this.wind(this.fy) - this.fvx) * 0.025;
		this.fvy += 0.02 + ay;
		this.fvy = clamp(this.fvy, -2.6, ay > 0 ? 1.2 : 0.6);
		this.fvy *= 0.992;
		this.fx += this.fvx;
		this.fy += this.fvy;
		if (this.fy < WG.top) {
			this.fy = WG.top;
			if (this.fvy < 0) this.fvy = 0;
		}
		const floor = WG.ground - 6;
		if (this.fy >= floor) {
			if (!this.onGround) sfx.land();
			this.fy = floor;
			this.fvy = 0;
			this.fvx *= 0.9;
			this.onGround = true;
		} else this.onGround = false;
		if (this.tumble > 0) this.tumble--;
		// 風の すじ
		if (this.t % 6 === 0 && !this.onGround)
			this.sparks.add(
				this.fx - 6,
				this.fy + rnd(-3, 3),
				-0.4,
				0,
				"#ffffff",
				14,
			);
	}

	private stepBirds(k: number): void {
		if (--this.birdT <= 0) {
			this.birdT = Math.floor(rnd(230, 300) - 140 * k);
			const y = rnd(WG.top + 8, 100);
			this.birds.push({
				x: this.camX + W + 24,
				y,
				by: y,
				vx: -rnd(0.5, 0.9) - 0.5 * k,
				vy: 0,
				t: irnd(60),
				hit: false,
			});
		}
		for (const b of this.birds) {
			b.t++;
			if (b.hit) {
				b.x += 1.4;
				b.y += b.vy;
				b.vy -= 0.04;
				continue;
			}
			b.x += b.vx;
			b.y = b.by + Math.sin(b.t * 0.08) * 8;
			if (this.tumble === 0 && Math.hypot(b.x - this.fx, b.y - this.fy) < 11) {
				this.tumble = 50;
				this.fvy = 1.6;
				this.fvx = -0.2;
				sfx.bonk();
				this.sparks.burst(this.fx, this.fy, 10, "#ffffff", 1.6, 0.04);
			}
		}
		this.birds = this.birds.filter((b) => b.x > this.camX - 40 && b.y > -30);
	}

	/** 画面の 右の 先に スター・下りかぜ・上りかぜ を ならべておく */
	private spawnAhead(k: number): void {
		while (this.spawnX < this.camX + W + 80) {
			const r = Math.random();
			const down = 0.16 + 0.2 * k;
			if (r < 0.5) {
				const n = 3 + irnd(3);
				const y0 = rnd(WG.top + 12, 112);
				const bend = Math.random() < 0.5 ? -12 : 12;
				for (let i = 0; i < n; i++)
					this.bits.push({
						x: this.spawnX + i * 16,
						y: y0 + Math.sin((i / (n - 1)) * Math.PI) * bend,
					});
				this.spawnX += n * 16 + rnd(50, 100);
			} else if (r < 0.5 + down) {
				const w = rnd(44, 64) + 24 * k;
				this.drafts.push({ x: this.spawnX, w, up: false });
				this.spawnX += w + rnd(70, 130);
			} else if (r < 0.66 + down) {
				const w = rnd(36, 52);
				this.drafts.push({ x: this.spawnX, w, up: true });
				this.spawnX += w + rnd(60, 120);
			} else this.spawnX += rnd(60, 120);
		}
		const back = this.camX - 80;
		this.bits = this.bits.filter((b) => b.x > back);
		this.drafts = this.drafts.filter((d) => d.x + d.w > back);
	}

	drawLow(c: CanvasRenderingContext2D): void {
		const cam = Math.round(this.camX);
		const t = this.t;
		drawBackground(c, "day", cam, 40, t);
		// 風の すじ（高いほど はやい）
		c.fillStyle = "rgba(255,255,255,0.5)";
		for (let i = 0; i < 26; i++) {
			const y = WG.top + hash(i) * (WG.ground - 24 - WG.top);
			const w = this.wind(y);
			const x =
				((((hash(i + 40) * 700 + t * w * 1.6 - cam) % 360) + 360) % 360) - 20;
			c.fillRect(Math.round(x), Math.round(y), 3 + Math.round(w * 4), 1);
		}
		// 左はしの 風の つよさ（» の 数）
		for (const [y, n] of [
			[36, 3],
			[78, 2],
			[120, 1],
		] as const) {
			for (let i = 0; i < n; i++) {
				const x = 3 + i * 4 + (Math.floor(t / 8) % 2);
				c.fillStyle = "#ffffff";
				for (let j = 0; j < 3; j++) {
					c.fillRect(x + j, y - 2 + j, 1, 1);
					c.fillRect(x + j, y + 2 - j, 1, 1);
				}
			}
		}
		// 上り・下りかぜ
		for (const d of this.drafts) {
			const x = Math.round(d.x - cam);
			const w = Math.round(d.w);
			if (x > W || x + w < 0) continue;
			const span = WG.ground - WG.top;
			c.fillStyle = d.up ? "rgba(190,255,200,0.18)" : "rgba(50,60,120,0.16)";
			c.fillRect(x, WG.top - 12, w, span + 12);
			c.fillStyle = d.up ? "#e0ffe0" : "#7a80b0";
			for (let i = 0; i < 10; i++) {
				const sx = x + Math.floor(hash(i + d.x) * w);
				const off =
					(((t * (d.up ? -1.4 : 1.6) + hash(i * 3 + d.x) * span) % span) +
						span) %
					span;
				c.fillRect(sx, Math.round(WG.top + off), 1, 5);
			}
			// ▲▼
			const ax = x + Math.floor(w / 2);
			for (let j = 0; j < 3; j++) {
				const yy = d.up ? WG.top - 8 + j : WG.top - 6 - j;
				c.fillRect(ax - j, yy, j * 2 + 1, 1);
			}
		}
		// スター
		const it = items();
		for (const b of this.bits)
			drawSprite(
				c,
				it.starBit,
				b.x - cam,
				b.y + Math.round(Math.sin((t + b.x) * 0.1) * 1.5),
			);
		// とり
		for (const b of this.birds)
			drawSprite(
				c,
				enemySprite("bird", Math.floor(b.t / 7) % 2),
				b.x - cam,
				b.y + 8,
				!b.hit,
			);
		groundRow(c, cam, WG.ground, "meadow");
		// わたげの かげ
		const alt = clamp((WG.ground - this.fy) / (WG.ground - WG.top), 0, 1);
		const sw = Math.round(10 - alt * 6);
		c.fillStyle = "rgba(20,50,20,0.35)";
		c.fillRect(Math.round(this.fx - cam - sw / 2), WG.ground + 1, sw, 2);
		// ふいた いき
		for (const p of this.puffs) {
			c.globalAlpha = Math.min(1, p.life / 12);
			drawSprite(c, it.puff, p.x - cam, p.y);
		}
		c.globalAlpha = 1;
		// ポム
		const pose: PomPose =
			this.blowT > 0
				? "spit"
				: Math.abs(this.pvx) > 0.3
					? Math.abs(this.pvx) > 2.2
						? Math.floor(this.walkT / 5) % 2
							? "run1"
							: "run2"
						: Math.floor(this.walkT / 7) % 2
							? "walk1"
							: "walk2"
					: "stand";
		drawSprite(
			c,
			pomSprite(pose, "none"),
			this.px - cam,
			WG.ground,
			this.face < 0,
		);
		// わたげ
		if (!(this.tumble > 0 && t % 4 < 2))
			drawSprite(
				c,
				mgArt().fluff[Math.floor(t / 18) % 2],
				this.fx - cam,
				this.fy,
			);
		this.sparks.draw(c, cam);
	}

	protected hud(c: CanvasRenderingContext2D): void {
		timerHud(c, this.time, this.total);
		scoreHud(c, this.score, mgArt().fluff[0], 0.9);
	}

	protected cue(c: CanvasRenderingContext2D, x: number, y: number): void {
		arrow(c, x - 66, y, "left");
		arrow(c, x - 52, y, "right");
		hiSprite(c, pomSprite("spit", "none"), x - 28, y + 9, 0.8);
		button(c, x - 2, y, "A", Math.floor(this.t / 10) % 2 === 0);
		arrow(c, x + 18, y - 2, "up", 5);
		hiSprite(c, items().puff, x + 18, y + 7, 0.6);
		hiSprite(c, mgArt().fluff[0], x + 44, y - 2);
		arrow(c, x + 64, y, "right", 4.5, "#c8f0ff");
	}
}

// ═════════ つり（海辺） ═════════

const TS = {
	water: 76,
	bed: 168,
	time: 45 * 60,
	dock: 62,
	dockW: 60,
	pomX: 34,
	tipX: 72,
	tipY: 36,
} as const;

type Catch = FishKind | "boot" | "urchin";

interface CatchDef {
	pts: number;
	speed: number;
	y0: number;
	y1: number;
	x0: number;
	x1: number;
	/** 「！」の あいだ（ステップ） */
	win: number;
	/** 緑の わくの 半分の 高さ（0〜1） */
	zh: number;
	/** わくの うごく はやさ */
	zsp: number;
	/** わくに いれつづけて つれるまでの ステップ */
	need: number;
	/** 針に 気づく たしからしさ（ステップごと） */
	lure: number;
	/** 口までの 長さ */
	r: number;
}

const CATCH: Record<Catch, CatchDef> = {
	small: {
		pts: 10,
		speed: 0.45,
		y0: 88,
		y1: 120,
		x0: 78,
		x1: 215,
		win: 22,
		zh: 0.19,
		zsp: 0.006,
		need: 80,
		lure: 0.03,
		r: 5,
	},
	mid: {
		pts: 30,
		speed: 0.4,
		y0: 100,
		y1: 142,
		x0: 120,
		x1: 292,
		win: 18,
		zh: 0.15,
		zsp: 0.009,
		need: 115,
		lure: 0.02,
		r: 7,
	},
	big: {
		pts: 60,
		speed: 0.32,
		y0: 124,
		y1: 156,
		x0: 185,
		x1: 312,
		win: 14,
		zh: 0.12,
		zsp: 0.012,
		need: 150,
		lure: 0.014,
		r: 10,
	},
	gold: {
		pts: 120,
		speed: 0.8,
		y0: 96,
		y1: 150,
		x0: 150,
		x1: 312,
		win: 11,
		zh: 0.1,
		zsp: 0.016,
		need: 165,
		lure: 0.012,
		r: 6,
	},
	boot: {
		pts: 0,
		speed: 0,
		y0: TS.bed - 6,
		y1: TS.bed - 6,
		x0: 96,
		x1: 300,
		win: 40,
		zh: 0.3,
		zsp: 0.004,
		need: 45,
		lure: 0,
		r: 6,
	},
	urchin: {
		pts: 0,
		speed: 0.06,
		y0: TS.bed - 7,
		y1: TS.bed - 7,
		x0: 96,
		x1: 300,
		win: 40,
		zh: 0.24,
		zsp: 0.007,
		need: 55,
		lure: 0,
		r: 6,
	},
};

/** いつも 海に いる 数（金の 魚は ときどき） */
const STOCK: [Catch, number][] = [
	["small", 3],
	["mid", 2],
	["big", 2],
	["boot", 1],
	["urchin", 1],
];

interface Fish {
	kind: Catch;
	x: number;
	y: number;
	by: number;
	dir: 1 | -1;
	t: number;
	st: "swim" | "seek" | "nibble" | "hooked" | "flee";
}

type TsMode = "aim" | "cast" | "wait" | "back" | "reel" | "land" | "lost";

class Tsuri extends Round {
	protected readonly bars = [60, 140, 260] as const;
	protected cueW = 220;
	protected cueY = 128;
	private fish: Fish[] = [];
	private mode: TsMode = "aim";
	private mt = 0;
	private charging = false;
	private chargeT = 0;
	private power = 0;
	private castX = 0;
	/** うき */
	private bx: number = TS.tipX;
	private by: number = TS.tipY;
	/** はり */
	private hx = 0;
	private hy = 0;
	private target: Fish | null = null;
	private nibLeft = 0;
	private nibT = 0;
	private dip = 0;
	private biteT = 0;
	// まきあげ
	private needle = 0.5;
	private nv = 0;
	private zc = 0.5;
	private zt = 0.5;
	private zT = 0;
	private prog = 0.3;
	private strain = 0;
	private holding = false;
	private fx0 = 0;
	private fy0 = 0;
	private landKind: Catch = "small";
	private landX = 0;
	private landY = 0;
	private stun = 0;
	private happy = 0;

	constructor() {
		super();
		this.time = TS.time;
		this.total = TS.time;
		for (const [k, n] of STOCK)
			for (let i = 0; i < n; i++) this.fish.push(this.spawn(k, true));
	}

	private spawn(kind: Catch, first: boolean): Fish {
		const d = CATCH[kind];
		const y = rnd(d.y0, d.y1);
		return {
			kind,
			x: rnd(d.x0, d.x1),
			y,
			by: y,
			dir: Math.random() < 0.5 ? 1 : -1,
			t: first ? 60 : 0,
			st: "swim",
		};
	}

	private go(m: TsMode): void {
		this.mode = m;
		this.mt = 0;
	}

	/** さおの 先（ひくと しなる） */
	private tip(): { x: number; y: number } {
		const bend = this.mode === "reel" ? this.needle * 7 : 0;
		return { x: TS.tipX - bend * 0.6, y: TS.tipY + bend };
	}

	protected step(input: Input): void {
		this.tick();
		if (this.time <= 0 && this.mode !== "reel" && this.mode !== "land") {
			this.end();
			return;
		}
		this.mt++;
		for (const f of this.fish) this.swim(f);
		this.fish = this.fish.filter(
			(f) => f.st !== "flee" || (f.x > -30 && f.x < W + 30),
		);
		this.restock();
		if (this.stun > 0) this.stun--;
		if (this.happy > 0) this.happy--;
		if (this.dip > 0) this.dip--;
		switch (this.mode) {
			case "aim":
				this.aim(input);
				break;
			case "cast": {
				const u = Math.min(1, this.mt / 28);
				const tip = this.tip();
				this.bx = tip.x + (this.castX - tip.x) * u;
				this.by = tip.y + (TS.water - tip.y) * u - Math.sin(u * Math.PI) * 36;
				if (u >= 1) {
					this.hx = this.castX;
					this.hy = TS.water + 4;
					this.bx = this.castX;
					this.by = TS.water;
					sfx.plop();
					this.sparks.burst(this.bx, TS.water, 8, "#c8f0ff", 1.2, 0.08);
					this.go("wait");
				}
				break;
			}
			case "wait":
				this.wait(input);
				break;
			case "back": {
				const u = Math.min(1, this.mt / 22);
				const tip = this.tip();
				this.bx = this.hx + (tip.x - this.hx) * u;
				this.by =
					TS.water + (tip.y - TS.water) * u - Math.sin(u * Math.PI) * 10;
				if (this.mt % 4 === 0) sfx.reel();
				if (u >= 1) this.go("aim");
				break;
			}
			case "reel":
				this.reel(input);
				break;
			case "land":
				if (this.mt >= 36) this.landed();
				break;
			case "lost":
				if (this.mt >= 36) this.go("aim");
				break;
		}
	}

	private swim(f: Fish): void {
		const d = CATCH[f.kind];
		f.t++;
		if (f.st === "flee") {
			f.x += f.dir * 2.2;
			f.y = Math.min(TS.bed - 6, f.y + 0.2);
			return;
		}
		if (f.st !== "swim" || d.speed === 0) return;
		f.x += f.dir * d.speed;
		if (f.x < d.x0) f.dir = 1;
		else if (f.x > d.x1) f.dir = -1;
		else if (Math.random() < 0.004) f.dir = f.dir === 1 ? -1 : 1;
		if (d.lure > 0) f.y = f.by + Math.sin(f.t * 0.03) * 3;
	}

	private restock(): void {
		for (const [k, n] of STOCK) {
			let have = 0;
			for (const f of this.fish) if (f.kind === k && f.st !== "flee") have++;
			if (have < n && Math.random() < 0.008)
				this.fish.push(this.spawn(k, false));
		}
		if (
			this.total - this.time > 600 &&
			!this.fish.some((f) => f.kind === "gold") &&
			Math.random() < 0.002
		)
			this.fish.push(this.spawn("gold", false));
	}

	private aim(input: Input): void {
		if (this.stun > 0) return;
		const tip = this.tip();
		this.bx = tip.x;
		this.by = tip.y;
		if (!this.charging) {
			if (input.pressed("a")) {
				this.charging = true;
				this.chargeT = 0;
			}
			return;
		}
		this.chargeT++;
		const u = (this.chargeT / 75) % 2;
		this.power = u < 1 ? u : 2 - u;
		if (!input.down("a")) {
			this.charging = false;
			this.castX = 80 + this.power * 230;
			sfx.whoosh();
			this.go("cast");
		}
	}

	private wait(input: Input): void {
		const f = this.target;
		if (!f && this.hy < TS.bed - 8) this.hy += 0.5;
		this.bx = this.hx;
		this.by = TS.water;
		if (input.pressed("a")) {
			if (f && this.biteT > 0) {
				this.hook(f);
				return;
			}
			// はやすぎ・なにも いない：ひきあげる（魚は にげる）
			if (f) this.flee(f);
			this.go("back");
			return;
		}
		if (!f) {
			this.lure();
			return;
		}
		const d = CATCH[f.kind];
		const tx = this.hx - f.dir * d.r;
		if (f.st === "seek") {
			const dx = tx - f.x;
			const dy = this.hy - f.y;
			const dist = Math.hypot(dx, dy);
			const sp = Math.max(0.45, d.speed * 1.6);
			if (dist <= sp) {
				f.x = tx;
				f.y = this.hy;
				f.st = "nibble";
				this.nibLeft = f.kind === "gold" ? irnd(2) : 1 + irnd(3);
				this.nibT = 20 + irnd(25);
			} else {
				f.x += (dx / dist) * sp;
				f.y += (dy / dist) * sp;
			}
			return;
		}
		// つついている（ながぐつ・うには その場の まま）
		if (d.lure > 0) f.x = tx + (this.dip > 0 ? f.dir : 0);
		if (this.biteT > 0) {
			if (--this.biteT === 0) {
				// えさだけ とられた
				this.flee(f);
				sfx.dud();
				this.go("back");
			}
			return;
		}
		if (--this.nibT <= 0) {
			if (this.nibLeft > 0) {
				this.nibLeft--;
				this.dip = 7;
				this.nibT = 22 + irnd(36);
				sfx.nibble();
			} else {
				this.biteT = d.win;
				this.dip = d.win;
				sfx.bite();
				this.sparks.burst(this.hx, TS.water, 10, "#ffffff", 1.6, 0.1);
			}
		}
	}

	private lure(): void {
		if (this.mt < 20) return;
		for (const f of this.fish) {
			if (f.st !== "swim" || f.t < 40) continue;
			const d = CATCH[f.kind];
			if (d.lure === 0) {
				// ながぐつ・うに：底に ついた 針の そばだと ひっかかる
				if (
					this.hy >= TS.bed - 10 &&
					Math.abs(f.x - this.hx) < 16 &&
					Math.random() < 0.025
				) {
					this.target = f;
					f.st = "nibble";
					f.dir = this.hx >= f.x ? 1 : -1;
					this.nibLeft = 0;
					this.nibT = 30;
					return;
				}
				continue;
			}
			if (
				Math.abs(f.x - this.hx) < 52 &&
				Math.abs(f.y - this.hy) < 46 &&
				Math.random() < d.lure
			) {
				this.target = f;
				f.st = "seek";
				f.dir = this.hx >= f.x ? 1 : -1;
				return;
			}
		}
	}

	private flee(f: Fish): void {
		f.st = "flee";
		f.t = Math.max(f.t, 40);
		f.dir = f.x < this.hx ? -1 : 1;
		if (CATCH[f.kind].lure === 0) f.st = "swim";
		this.target = null;
		this.biteT = 0;
	}

	private hook(f: Fish): void {
		f.st = "hooked";
		this.needle = 0.5;
		this.nv = 0;
		this.zc = 0.5;
		this.zt = 0.5;
		this.zT = 40;
		this.prog = 0.3;
		this.strain = 0;
		this.fx0 = f.x;
		this.fy0 = f.y;
		this.biteT = 0;
		this.dip = 0;
		sfx.hook();
		this.go("reel");
	}

	private reel(input: Input): void {
		const f = this.target;
		if (!f) {
			this.go("aim");
			return;
		}
		const d = CATCH[f.kind];
		if (--this.zT <= 0) {
			this.zt = rnd(d.zh, 1 - d.zh);
			this.zT = 24 + irnd(60);
		}
		this.zc += clamp(this.zt - this.zc, -d.zsp, d.zsp);
		this.holding = input.down("a");
		this.nv = clamp(this.nv + (this.holding ? 0.0014 : -0.0011), -0.022, 0.022);
		this.needle += this.nv;
		if (this.needle <= 0) {
			this.needle = 0;
			this.nv = Math.max(0, this.nv);
		}
		if (this.needle >= 1) {
			this.needle = 1;
			this.nv = Math.min(0, this.nv);
			this.strain++;
		} else this.strain = Math.max(0, this.strain - 2);
		const inZone = Math.abs(this.needle - this.zc) <= d.zh;
		this.prog = clamp(this.prog + (inZone ? 1 / d.need : -1 / 170), 0, 1);
		if (inZone && this.holding && this.mt % 5 === 0) sfx.reel();
		// 魚は ポムの ほうへ よってくる
		const u = clamp((this.prog - 0.3) / 0.7, 0, 1);
		f.x =
			this.fx0 +
			(TS.dockW + 16 - this.fx0) * u +
			Math.sin(this.mt * 0.3) * (2 + d.r * 0.2);
		f.y =
			this.fy0 + (TS.water + 10 - this.fy0) * u + Math.cos(this.mt * 0.23) * 2;
		f.dir = Math.sin(this.mt * 0.12) > 0 ? 1 : -1;
		f.t++;
		if (this.mt % 16 === 0)
			this.sparks.burst(f.x, TS.water, 3, "#c8f0ff", 1, 0.1);
		if (this.strain > 36) this.lose(f, true);
		else if (this.prog <= 0) this.lose(f, false);
		else if (this.prog >= 1) {
			this.fish = this.fish.filter((g) => g !== f);
			this.target = null;
			this.landKind = f.kind;
			this.landX = f.x;
			this.landY = f.y;
			sfx.splash();
			this.sparks.burst(f.x, TS.water, 14, "#ffffff", 2, 0.1);
			this.go("land");
		}
	}

	private lose(f: Fish, snap: boolean): void {
		f.st = "flee";
		f.t = Math.max(f.t, 40);
		f.dir = 1;
		if (CATCH[f.kind].lure === 0) f.st = "swim";
		f.y = Math.max(f.y, TS.water + 8);
		this.target = null;
		if (snap) sfx.snap();
		else sfx.dud();
		this.go("lost");
	}

	private landed(): void {
		const d = CATCH[this.landKind];
		this.score += d.pts;
		this.pops.add(
			TS.pomX,
			TS.dock - 30,
			d.pts > 0 ? `+${d.pts}` : "0",
			d.pts >= 120 ? "#fff6a0" : d.pts > 0 ? "#ffe14d" : "#c3c8d6",
		);
		if (this.landKind === "urchin") {
			this.stun = 50;
			sfx.hurt();
		} else if (d.pts > 0) {
			this.happy = 40;
			sfx.catch();
		} else sfx.dud();
		this.go("aim");
	}

	private fishSprite(kind: Catch, frame: number, sil: boolean): Sprite {
		const a = mgArt();
		if (kind === "boot") return sil ? a.bootSil : a.boot;
		if (kind === "urchin") return (sil ? a.urchinSil : a.urchin)[frame];
		return (sil ? a.fish[kind].sil : a.fish[kind].img)[frame];
	}

	drawLow(c: CanvasRenderingContext2D): void {
		const t = this.t;
		// 空
		const sky = [
			"#4aa8f0",
			"#5cb6f4",
			"#70c4f8",
			"#88d2fa",
			"#a2e0fc",
			"#c0eeff",
		];
		const bh = Math.ceil(TS.water / sky.length);
		sky.forEach((col, i) => {
			c.fillStyle = col;
			c.fillRect(0, i * bh, W, bh);
		});
		c.fillStyle = "#fff8d8";
		disc(c, 262, 20, 9);
		const puff = items().puff.img;
		for (let i = 0; i < 3; i++) {
			const x =
				((((i * 130 + 40 - t * 0.08) % (W + 70)) + W + 70) % (W + 70)) - 50;
			c.drawImage(puff, Math.round(x), 8 + i * 9, 28, 24);
			c.drawImage(puff, Math.round(x) + 18, 13 + i * 9, 22, 18);
		}
		// 島
		for (let x = 170; x < 270; x++) {
			const h = Math.round(
				10 * Math.sqrt(Math.max(0, 1 - ((x - 220) / 50) ** 2)),
			);
			if (h <= 0) continue;
			c.fillStyle = "#6aa898";
			c.fillRect(x, TS.water - h, 1, h);
			c.fillStyle = "#9ad4c0";
			c.fillRect(x, TS.water - h, 1, 1);
		}
		// 海
		const sea = [
			"#58aee6",
			"#4a9ee0",
			"#3a8ad0",
			"#2f78c0",
			"#2766a8",
			"#205890",
		];
		const wh = Math.ceil((H - TS.water) / sea.length);
		sea.forEach((col, i) => {
			c.fillStyle = col;
			c.fillRect(0, TS.water + i * wh, W, wh);
		});
		c.fillStyle = "rgba(255,255,255,0.05)";
		for (let i = 0; i < 5; i++) {
			const x0 = ((i * 70 + t * 0.15) % (W + 80)) - 40;
			for (let y = TS.water; y < TS.bed; y += 2)
				c.fillRect(Math.round(x0 + (y - TS.water) * 0.35), y, 10, 2);
		}
		// 海の 底
		c.fillStyle = "#c8b47a";
		c.fillRect(0, TS.bed, W, H - TS.bed);
		c.fillStyle = "#e0cc90";
		c.fillRect(0, TS.bed, W, 1);
		c.fillStyle = "#a8945a";
		for (let i = 0; i < 40; i++)
			c.fillRect(
				Math.floor(hash(i) * W),
				TS.bed + 2 + Math.floor(hash(i + 9) * 10),
				1,
				1,
			);
		for (let i = 0; i < 7; i++) {
			const x = 80 + i * 37 + Math.floor(hash(i + 3) * 12);
			const len = 8 + Math.floor(hash(i + 5) * 12);
			for (let j = 0; j < len; j++) {
				const sx = Math.round(
					Math.sin(t * 0.04 + j * 0.4 + i) * (j / len) * 2.5,
				);
				c.fillStyle = j % 3 ? "#3a9a5a" : "#5ac07a";
				c.fillRect(x + sx, TS.bed - j, 2, 1);
			}
		}
		// 魚の かげ
		for (const f of this.fish) {
			const d = CATCH[f.kind];
			const fr = Math.floor(f.t / (f.st === "hooked" ? 4 : 10)) % 2;
			const depth = clamp((f.y - TS.water) / (TS.bed - TS.water), 0, 1);
			c.globalAlpha = Math.min(1, f.t / 40) * (0.8 - depth * 0.3);
			drawSprite(c, this.fishSprite(f.kind, fr, true), f.x, f.y, f.dir < 0);
			c.globalAlpha = 1;
			if (f.kind === "gold" && (t + Math.floor(f.by)) % 46 < 5) {
				c.fillStyle = "#fff6c0";
				c.fillRect(
					Math.round(f.x + (hash(t) - 0.5) * d.r * 2),
					Math.round(f.y - 2),
					1,
					1,
				);
			}
		}
		// さんばしの くい
		for (const x of [6, 28, 50]) {
			c.fillStyle = "#5a3a20";
			c.fillRect(x, TS.dock, 4, TS.bed - TS.dock);
			c.fillStyle = "#7a5230";
			c.fillRect(x, TS.dock, 1, TS.bed - TS.dock);
		}
		// 水面
		for (let x = 0; x < W; x++) {
			const w = Math.sin(x * 0.21 + t * 0.07) + Math.sin(x * 0.07 - t * 0.04);
			c.fillStyle = w > 1.1 ? "#ffffff" : "#c8f0ff";
			c.fillRect(x, TS.water - (w > 0.9 ? 1 : 0), 1, 1);
		}
		// さんばし
		c.fillStyle = "#3a2410";
		c.fillRect(0, TS.dock, TS.dockW + 1, 6);
		c.fillStyle = "#b0703a";
		c.fillRect(0, TS.dock, TS.dockW, 5);
		c.fillStyle = "#e0a868";
		c.fillRect(0, TS.dock, TS.dockW, 1);
		c.fillStyle = "#8a5228";
		for (let x = 9; x < TS.dockW; x += 10) c.fillRect(x, TS.dock + 1, 1, 4);
		this.drawLine(c);
		// ポム
		const pose: PomPose =
			this.stun > 0
				? "hurt"
				: this.happy > 0
					? this.happy > 20
						? "jump"
						: "stand"
					: this.mode === "reel"
						? this.holding
							? "attack"
							: "stand"
						: this.mode === "lost"
							? "fall"
							: this.charging
								? "attack"
								: this.mode === "cast" && this.mt < 10
									? "spit"
									: "stand";
		const hop =
			this.happy > 20
				? Math.round(Math.sin(((40 - this.happy) / 20) * Math.PI) * 6)
				: 0;
		drawSprite(c, pomSprite(pose, "none"), TS.pomX, TS.dock - hop);
		// さお
		const tip = this.tip();
		pline(c, TS.pomX + 5, TS.dock - 8 - hop, tip.x, tip.y, "#7a4a2a");
		pline(c, TS.pomX + 6, TS.dock - 8 - hop, tip.x + 1, tip.y, "#a86a3a");
		// つれた もの
		if (this.mode === "land") {
			const u = Math.min(1, this.mt / 36);
			const x = this.landX + (TS.pomX - this.landX) * u;
			const y =
				this.landY +
				(TS.dock - 22 - this.landY) * u -
				Math.sin(u * Math.PI) * 50;
			drawSprite(
				c,
				this.fishSprite(this.landKind, Math.floor(this.mt / 4) % 2, false),
				x,
				y,
				true,
			);
		}
		this.sparks.draw(c);
	}

	private drawLine(c: CanvasRenderingContext2D): void {
		const tip = this.tip();
		const line = "#eef4ff";
		if (this.mode === "reel" && this.target) {
			pline(c, tip.x, tip.y, this.target.x, this.target.y, line);
			return;
		}
		if (this.mode === "aim" || this.mode === "lost") {
			if (this.mode === "lost")
				pline(c, tip.x, tip.y, tip.x + 3, tip.y + 12, line);
			else if (!this.stun) {
				pline(c, tip.x, tip.y, tip.x, tip.y + 6, line);
				drawSprite(c, mgArt().bobber, tip.x, tip.y + 10);
			}
			return;
		}
		if (this.mode === "land") return;
		// たるんだ 糸
		const sag = this.mode === "wait" ? 16 : 6;
		c.fillStyle = line;
		let px = tip.x;
		let py = tip.y;
		for (let i = 1; i <= 24; i++) {
			const u = i / 24;
			const x = tip.x + (this.bx - tip.x) * u;
			const y = tip.y + (this.by - tip.y) * u + Math.sin(u * Math.PI) * sag;
			pline(c, px, py, x, y, line);
			px = x;
			py = y;
		}
		const bob =
			this.dip > 0
				? this.biteT > 0
					? 5
					: 2
				: Math.round(Math.sin(this.t * 0.08) * 0.6);
		const shakeX = this.biteT > 0 ? (this.t % 4 < 2 ? -1 : 1) : 0;
		if (this.mode === "wait") {
			c.fillStyle = "rgba(255,255,255,0.35)";
			c.fillRect(
				Math.round(this.hx),
				TS.water + 2,
				1,
				Math.round(this.hy - TS.water - 2),
			);
			c.fillStyle = "#c3c8d6";
			c.fillRect(Math.round(this.hx), Math.round(this.hy), 1, 2);
			c.fillRect(Math.round(this.hx) + 1, Math.round(this.hy) + 2, 2, 1);
			c.fillRect(Math.round(this.hx) + 3, Math.round(this.hy), 1, 2);
		}
		drawSprite(
			c,
			mgArt().bobber,
			this.bx + shakeX,
			this.by + (this.mode === "wait" ? bob : 0),
		);
	}

	protected hud(c: CanvasRenderingContext2D): void {
		timerHud(c, this.time, this.total);
		scoreHud(c, this.score, mgArt().fish.small.img[0]);
		if (this.mode === "aim" && !this.stun && this.phase === "play") {
			if (this.charging) {
				// ちから と 落ちる ところ
				panel(c, TS.pomX - 26, TS.dock - 38, 60, 12, 3);
				c.fillStyle = "#0a1a30";
				c.fillRect(TS.pomX - 22, TS.dock - 34, 52, 4);
				c.fillStyle = this.power > 0.85 ? "#ffe14d" : "#8ff0cf";
				c.fillRect(TS.pomX - 22, TS.dock - 34, 52 * this.power, 4);
				const x = 80 + this.power * 230;
				arrow(
					c,
					x,
					TS.water - 9 + Math.sin(this.t * 0.3),
					"down",
					4.5,
					"#ffe14d",
				);
			} else if (this.pt > 30)
				button(
					c,
					TS.pomX,
					TS.dock - 32,
					"A",
					Math.floor(this.t / 16) % 2 === 0,
				);
		}
		if (this.mode === "wait" && this.biteT > 0) {
			const sx = this.t % 4 < 2 ? -1 : 1;
			text(c, "!", this.bx + sx, TS.water - 34, {
				size: 20,
				align: "center",
				color: "#ff5a5a",
			});
			button(c, this.bx + 16, TS.water - 22, "A", this.t % 8 < 4);
		}
		if (this.mode === "reel") this.gauge(c);
	}

	private gauge(c: CanvasRenderingContext2D): void {
		const f = this.target;
		if (!f) return;
		const d = CATCH[f.kind];
		const gx = W - 26;
		const gy = 32;
		const gw = 12;
		const gh = 108;
		panel(c, gx - 14, gy - 6, 36, gh + 34, 5);
		c.fillStyle = "#0a1a30";
		c.fillRect(gx, gy, gw, gh);
		const inZone = Math.abs(this.needle - this.zc) <= d.zh;
		c.fillStyle = inZone ? "#8af07a" : "#4ab04a";
		c.fillRect(gx + 1, gy + gh * (1 - this.zc - d.zh), gw - 2, gh * d.zh * 2);
		c.fillStyle = this.strain > 0 && this.t % 6 < 3 ? "#ff5a5a" : "#a83a3a";
		c.fillRect(gx, gy, gw, 4);
		const ny = gy + gh * (1 - this.needle);
		c.fillStyle = "#ffe14d";
		c.fillRect(gx - 1, ny - 1, gw + 2, 2);
		arrow(c, gx - 6, ny, "right", 4, "#ffe14d");
		// つれるまで
		c.fillStyle = "#0a1a30";
		c.fillRect(gx + gw + 3, gy, 4, gh);
		c.fillStyle = "#ffe14d";
		c.fillRect(gx + gw + 3, gy + gh * (1 - this.prog), 4, gh * this.prog);
		button(c, gx + 6, gy + gh + 15, "A", this.holding, 7);
	}

	protected cue(c: CanvasRenderingContext2D, x: number, y: number): void {
		const a = mgArt();
		const blink = Math.floor(this.t / 12) % 2 === 0;
		// 1) おして ためて、はなして なげる
		button(c, x - 92, y, "A", this.t % 70 < 50);
		c.fillStyle = "#0a1a30";
		c.fillRect(x - 80, y - 3, 26, 6);
		c.fillStyle = "#8ff0cf";
		c.fillRect(x - 79, y - 2, Math.min(24, ((this.t % 70) / 50) * 24), 4);
		// 2) ！で A
		hiSprite(c, a.bobber, x - 30, y + 4);
		text(c, "!", x - 30, y - 15, {
			size: 12,
			align: "center",
			color: "#ff5a5a",
		});
		arrow(c, x - 17, y, "right", 4);
		button(c, x - 4, y, "A", blink);
		// 3) おす／はなすで 針を 緑に
		const k = Math.sin(this.t * 0.06);
		c.fillStyle = "#0a1a30";
		c.fillRect(x + 30, y - 12, 9, 24);
		c.fillStyle = "#4ab04a";
		c.fillRect(x + 31, y - 6 + k * 4, 7, 10);
		c.fillStyle = "#ffe14d";
		c.fillRect(x + 28, y - 1.5 + k * 4, 13, 2);
		arrow(c, x + 50, y - 6, "up", 4);
		arrow(c, x + 50, y + 6, "down", 4);
		button(c, x + 66, y, "A", k > 0);
		hiSprite(c, a.fish.mid.img[0], x + 92, y, 0.8, true);
	}
}

// ═════════ そり（雪山） ═════════

const SR = {
	lanes: [114, 137, 160],
	x: 72,
	time: 45 * 60,
	top: 98,
	g: 0.15,
	jump: 3.3,
	ramp: 4.4,
} as const;

type SrKind = "rock" | "snowman" | "yuki" | "ramp" | "bit" | "star";

interface SrObj {
	kind: SrKind;
	x: number;
	lane: number;
	z: number;
	used: boolean;
	t: number;
}

/**
 * 1列の ならび（3本の みち）。. なし・b スター・r 岩・R 岩と 上に スター・s ゆきだるま・
 * o ユキマル（はやく 来る。とびこせる）・p ジャンプ台と 空の スター・P それに 大スター。
 * どの 列も かならず 1本は とおれる（とびこせる ものは とおれる あつかい）。
 */
const SR_ROWS: string[][] = [
	["b..", "r.b", "s.b", ".p.", "bb.", "R..", "s..", "b.r"],
	["ssb", "rrb", "o.b", "s.p", "rbs", "R.s", ".P.", "sbs"],
	["srs", "rRr", "sos", "so.", "ss.", "RsR", "o.o", "sPs", "osb"],
];

class Sori extends Round {
	protected readonly bars = [450, 800, 1150] as const;
	protected cueW = 150;
	protected cueY = 92;
	private lane = 1;
	private ly: number = SR.lanes[1];
	private z = 0;
	private vz = 0;
	private hp = 3;
	private inv = 0;
	private slow = 0;
	private v = 0;
	private dist = 0;
	private nextRow = 60;
	private objs: SrObj[] = [];

	constructor() {
		super();
		this.time = SR.time;
		this.total = SR.time;
	}

	private curLane(): number {
		let best = 0;
		for (let i = 1; i < 3; i++)
			if (Math.abs(this.ly - SR.lanes[i]) < Math.abs(this.ly - SR.lanes[best]))
				best = i;
		return best;
	}

	protected step(input: Input): void {
		const k = 1 - this.time / this.total;
		if (this.tick()) {
			this.end();
			return;
		}
		// みちを かえる・とぶ
		if (input.pressed("up") && this.lane > 0) {
			this.lane--;
			sfx.lane();
		}
		if (input.pressed("down") && this.lane < 2) {
			this.lane++;
			sfx.lane();
		}
		const ty = SR.lanes[this.lane];
		this.ly += clamp(ty - this.ly, -3.2, 3.2);
		if (input.pressed("a") && this.z === 0) {
			this.vz = SR.jump;
			sfx.jump();
		}
		if (this.z > 0 || this.vz > 0) {
			this.z += this.vz;
			this.vz -= SR.g;
			if (this.z <= 0) {
				this.z = 0;
				this.vz = 0;
				sfx.land();
				this.sparks.burst(SR.x, this.ly - 1, 6, "#ffffff", 1, 0.08);
			}
		}
		if (this.inv > 0) this.inv--;
		if (this.slow > 0) this.slow--;
		const base = 2.3 + 2.3 * k;
		this.v = base * (this.slow > 0 ? 0.5 + 0.5 * (1 - this.slow / 50) : 1);
		this.dist += this.v;
		// 雪の しぶき
		if (this.z === 0 && this.t % 2 === 0)
			this.sparks.add(
				SR.x - 12,
				this.ly - 2,
				-1.2 - Math.random() * this.v * 0.4,
				-rnd(0.4, 1.2),
				"#ffffff",
				16,
				0.08,
			);
		// 列を 出す
		if (this.dist >= this.nextRow) {
			this.row(k);
			this.nextRow += 150 - 35 * k;
		}
		for (const o of this.objs) {
			o.t++;
			o.x -= this.v + (o.kind === "yuki" && !o.used ? 1.3 : 0);
		}
		this.objs = this.objs.filter((o) => o.x > -40);
		this.collide();
	}

	private row(k: number): void {
		const lvl =
			k < 0.25
				? 0
				: k < 0.6
					? Math.random() < 0.7
						? 1
						: 0
					: Math.random() < 0.6
						? 2
						: 1;
		const cells = shuffle(pick(SR_ROWS[lvl]));
		const x = W + 24;
		[...cells].forEach((ch, lane) => {
			const add = (kind: SrKind, dx = 0, z = 0) =>
				this.objs.push({ kind, x: x + dx, lane, z, used: false, t: 0 });
			switch (ch) {
				case "b":
					for (let i = 0; i < 3; i++) add("bit", i * 18);
					break;
				case "r":
					add("rock");
					break;
				case "R":
					add("rock");
					for (let i = -1; i <= 1; i++) add("bit", i * 16, 24);
					break;
				case "s":
					add("snowman");
					break;
				case "o":
					add("yuki", 20);
					break;
				case "p":
				case "P": {
					add("ramp");
					// ジャンプ台から とんだ ときの 道すじに スター
					for (let i = 1; i <= 5; i++) {
						const n = (i * 26) / Math.max(1, this.v);
						const z = SR.ramp * n - (SR.g / 2) * n * n;
						add(ch === "P" && i === 3 ? "star" : "bit", i * 26, Math.max(4, z));
					}
					break;
				}
			}
		});
	}

	private collide(): void {
		const lane = this.curLane();
		for (const o of this.objs) {
			if (o.used || o.lane !== lane) continue;
			const dx = Math.abs(o.x - SR.x);
			switch (o.kind) {
				case "bit":
				case "star":
					if (dx < 10 && Math.abs(this.z - o.z) < 13) {
						o.used = true;
						const pts = o.kind === "star" ? 50 : 10;
						this.score += pts;
						if (o.kind === "star") sfx.bigStar();
						else sfx.star();
						this.sparks.burst(
							o.x,
							SR.lanes[lane] - 6 - o.z,
							6,
							"#ffe14d",
							1.3,
							0.03,
						);
						if (o.kind === "star")
							this.pops.add(o.x, SR.lanes[lane] - 14 - o.z, `+${pts}`);
					}
					break;
				case "ramp":
					if (dx < 12 && this.z < 3 && this.vz <= 0) {
						o.used = true;
						this.vz = SR.ramp;
						this.z = 1;
						sfx.boing();
					}
					break;
				case "rock":
					if (dx < 14 && this.z < 9) this.crash(o);
					break;
				case "yuki":
					if (dx < 14 && this.z < 13) this.crash(o);
					break;
				case "snowman":
					if (dx < 15 && this.z < 40) this.crash(o);
					break;
			}
		}
	}

	private crash(o: SrObj): void {
		if (this.inv > 0) return;
		o.used = true;
		this.hp--;
		this.inv = 80;
		this.slow = 50;
		this.shake = 10;
		sfx.crash();
		const y = SR.lanes[o.lane] - 8;
		this.sparks.burst(o.x, y, 14, "#ffffff", 2, 0.08, 26, 2);
		if (o.kind === "rock") this.sparks.burst(o.x, y, 6, "#9aa0b2", 1.5, 0.1);
		if (this.hp <= 0) this.end();
	}

	drawLow(c: CanvasRenderingContext2D): void {
		const [sx, sy] = this.shakeXY();
		c.save();
		c.translate(sx, sy);
		drawBackground(c, "snow", this.dist * 0.5, 64, this.t);
		// 雪の 原
		c.fillStyle = "#eef4ff";
		c.fillRect(-4, SR.top, W + 8, H - SR.top + 4);
		c.fillStyle = "#c8d8f0";
		c.fillRect(-4, SR.top, W + 8, 1);
		for (let i = 0; i < 3; i++) {
			const y = SR.lanes[i];
			c.fillStyle = "#dde8f8";
			c.fillRect(-4, y - 4, W + 8, 5);
			c.fillStyle = "#c8d8f0";
			const off = Math.floor(this.dist) % 46;
			for (let x = -off; x < W; x += 46) c.fillRect(x + i * 13, y - 2, 9, 1);
		}
		// でこぼこ
		c.fillStyle = "#d4e2f6";
		for (let i = 0; i < 24; i++) {
			const x = ((((hash(i) * 400 - this.dist) % 340) + 340) % 340) - 10;
			c.fillRect(
				Math.round(x),
				SR.top + 3 + Math.floor(hash(i + 7) * 76),
				3,
				1,
			);
		}
		// 奥の 木
		const pine = mgArt().pine;
		const po = this.dist * 0.9;
		for (let i = Math.floor(po / 38) - 1; i < Math.floor(po / 38) + 10; i++) {
			if (hash(i) < 0.3) continue;
			drawSprite(
				c,
				pine,
				Math.round(i * 38 - po + hash(i + 3) * 10),
				SR.top + 3,
			);
		}
		// 奥の みちから じゅんに
		const pl = this.curLane();
		for (let L = 0; L < 3; L++) {
			for (const o of this.objs) if (o.lane === L) this.drawObj(c, o);
			if (L === pl) this.drawPlayer(c);
		}
		this.sparks.draw(c);
		// はやさの すじ
		if (this.v > 3.4) {
			c.fillStyle = "rgba(255,255,255,0.6)";
			for (let i = 0; i < 6; i++) {
				const x =
					((((hash(i + 20) * 600 - this.dist * 2) % 360) + 360) % 360) - 20;
				c.fillRect(
					Math.round(x),
					SR.top + 6 + Math.floor(hash(i + 30) * 70),
					14,
					1,
				);
			}
		}
		c.restore();
	}

	private drawObj(c: CanvasRenderingContext2D, o: SrObj): void {
		const it = items();
		const a = mgArt();
		const ly = SR.lanes[o.lane];
		const shadow = (w: number) => {
			c.fillStyle = "rgba(60,80,130,0.25)";
			c.fillRect(Math.round(o.x - w / 2), ly - 1, w, 2);
		};
		switch (o.kind) {
			case "bit":
			case "star":
				if (o.used) return;
				if (o.z > 0) shadow(6);
				drawSprite(
					c,
					o.kind === "star" ? it.bigShot : it.starBit,
					o.x,
					ly - 7 - o.z + Math.round(Math.sin((this.t + o.x) * 0.12)),
				);
				break;
			case "rock":
				shadow(14);
				drawSprite(c, it.rock, o.x, ly - 6);
				break;
			case "snowman":
				if (o.used) return;
				shadow(14);
				drawSprite(c, a.snowman, o.x, ly + 1);
				break;
			case "yuki":
				if (o.used) return;
				shadow(12);
				drawSprite(
					c,
					enemySprite("yuki", Math.floor(o.t / 5) % 2),
					o.x,
					ly + 1,
					true,
				);
				break;
			case "ramp":
				drawSprite(c, a.ramp, o.x, ly + 2);
				break;
		}
	}

	private drawPlayer(c: CanvasRenderingContext2D): void {
		const y = Math.round(this.ly);
		const w = Math.max(8, 20 - Math.round(this.z / 4));
		c.fillStyle = "rgba(60,80,130,0.3)";
		c.fillRect(SR.x - w / 2, y - 1, w, 2);
		if (this.inv > 0 && this.inv < 70 && this.t % 4 < 2) return;
		const by = y - Math.round(this.z);
		drawSprite(c, mgArt().sled, SR.x, by + 1);
		const pose: PomPose =
			this.inv > 60
				? "hurt"
				: this.z > 0
					? this.vz > 0
						? "jump"
						: "fall"
					: "duck";
		drawSprite(c, pomSprite(pose, "none"), SR.x - 1, by - 5);
	}

	protected hud(c: CanvasRenderingContext2D): void {
		timerHud(c, this.time, this.total);
		heartsHud(c, this.hp, 3);
		scoreHud(c, this.score, items().starBit);
	}

	protected cue(c: CanvasRenderingContext2D, x: number, y: number): void {
		arrow(c, x - 62, y - 6, "up", 5);
		arrow(c, x - 62, y + 6, "down", 5);
		c.fillStyle = "#c8d8f0";
		for (let i = 0; i < 3; i++) c.fillRect(x - 52, y - 7 + i * 8, 30, 1.5);
		const li = [0, 1, 2, 1][Math.floor(this.t / 20) % 4];
		hiSprite(c, mgArt().sled, x - 36, y - 6 + li * 8, 0.55);
		button(c, x + 4, y, "A", Math.floor(this.t / 12) % 2 === 0);
		hiSprite(c, items().rock, x + 42, y + 5, 0.8);
		c.strokeStyle = "#ffffff";
		c.lineWidth = 1.5;
		c.beginPath();
		c.arc(x + 42, y + 8, 14, Math.PI * 1.12, Math.PI * 1.88);
		c.stroke();
		arrow(c, x + 55, y + 3, "down", 3.5);
		hiSprite(c, mgArt().snowman, x + 66, y + 13, 0.5);
	}
}

// ═════════ かざん（火山） ═════════

const KZ = {
	ground: 158,
	cx: 160,
	cy: 70,
	time: 45 * 60,
	g: 0.05,
	fall: 2.2,
} as const;

type KzKind = "bit" | "apple" | "gold" | "rock";
const KZ_PTS: Record<KzKind, number> = {
	bit: 10,
	apple: 20,
	gold: 50,
	rock: 0,
};
const KZ_R: Record<KzKind, number> = { bit: 5, apple: 6, gold: 7, rock: 6 };

interface KObj {
	kind: KzKind;
	x: number;
	y: number;
	vx: number;
	vy: number;
	st: "wait" | "air" | "ground" | "pull";
	delay: number;
	t: number;
	bounce: number;
	life: number;
	dead: boolean;
}

interface Burst {
	x: number;
	y: number;
	t: number;
	harm: boolean;
}

class Kazan extends Round {
	protected readonly bars = [300, 750, 1400] as const;
	protected cueW = 196;
	protected cueY = 116;
	private px = 160;
	private pvx = 0;
	private face: 1 | -1 = 1;
	private inhaling = false;
	private snd = 0;
	private gulp = 0;
	private hp = 3;
	private inv = 0;
	private hurtT = 0;
	private combo = 0;
	private walkT = 0;
	private objs: KObj[] = [];
	private bursts: Burst[] = [];
	private erupt = 70;
	private warn = 0;

	constructor() {
		super();
		this.time = KZ.time;
		this.total = KZ.time;
	}

	private mult(): number {
		return 1 + Math.min(3, Math.floor(this.combo / 5));
	}

	protected step(input: Input): void {
		const k = 1 - this.time / this.total;
		if (this.tick()) {
			this.end();
			return;
		}
		if (--this.erupt <= 0) {
			this.burst(k);
			this.erupt = Math.floor(rnd(100, 125) - 55 * k);
		}
		this.warn = this.erupt <= 40 ? 40 - this.erupt : 0;
		if (this.erupt === 40) sfx.rumble();
		if (this.inv > 0) this.inv--;
		if (this.hurtT > 0) this.hurtT--;
		if (this.gulp > 0) this.gulp--;
		this.inhaling = input.down("b") && this.hurtT === 0;
		const dir = (input.down("right") ? 1 : 0) - (input.down("left") ? 1 : 0);
		const max = this.inhaling ? 0.6 : 2.3;
		if (dir) {
			this.pvx += dir * 0.4;
			if (!this.inhaling) this.face = dir > 0 ? 1 : -1;
		} else this.pvx *= 0.7;
		this.pvx = clamp(this.pvx, -max, max);
		this.px = clamp(this.px + this.pvx, 10, W - 10);
		if (Math.abs(this.pvx) > 0.3) this.walkT++;
		if (this.inhaling) {
			if (--this.snd <= 0) {
				sfx.inhale();
				this.snd = 16;
			}
		} else this.snd = 0;
		for (const o of this.objs) this.move(o);
		this.objs = this.objs.filter((o) => !o.dead);
		for (const b of this.bursts) {
			b.t++;
			if (b.harm && b.t < 10 && Math.abs(this.px - b.x) < 15) this.hurt();
		}
		this.bursts = this.bursts.filter((b) => b.t < 30);
	}

	private burst(k: number): void {
		const n = 1 + irnd(2 + Math.floor(k * 2.6));
		const rockP = 0.24 + 0.3 * k;
		for (let i = 0; i < n; i++) {
			const r = Math.random();
			const kind: KzKind =
				r < rockP
					? "rock"
					: r < rockP + 0.06
						? "gold"
						: r < rockP + 0.32
							? "apple"
							: "bit";
			this.objs.push({
				kind,
				x: KZ.cx + rnd(-6, 6),
				y: KZ.cy,
				vx: rnd(-1, 1),
				vy: -rnd(2.4, 3.3),
				st: "wait",
				delay: i * 7,
				t: 0,
				bounce: 0,
				life: 0,
				dead: false,
			});
		}
		this.shake = 8;
		sfx.erupt();
	}

	private move(o: KObj): void {
		if (o.st === "wait") {
			if (--o.delay <= 0) {
				o.st = "air";
				this.sparks.burst(o.x, o.y, 5, "#ffb03a", 1.2);
			}
			return;
		}
		o.t++;
		const mx = this.px + this.face * 7;
		const my = KZ.ground - 9;
		if (o.st === "pull") {
			if (!this.inhaling) {
				o.st = "air";
				o.vx *= 0.3;
				o.vy = 0;
				return;
			}
			const dx = mx - o.x;
			const dy = my - o.y;
			const d = Math.hypot(dx, dy);
			if (d < 7) {
				this.swallow(o);
				return;
			}
			const sp = Math.min(6, 1.4 + o.t * 0.25, d);
			o.x += (dx / d) * sp;
			o.y += (dy / d) * sp;
			return;
		}
		if (this.inhaling && this.inCone(o, mx, my)) {
			o.st = "pull";
			o.t = 0;
			return;
		}
		if (o.st === "ground") {
			if (--o.life <= 0) {
				o.dead = true;
				if (this.combo > 0) sfx.vanish();
				this.combo = 0;
				this.sparks.burst(o.x, o.y, 6, "#c3c8d6", 1, 0.02);
			}
			return;
		}
		o.vy = Math.min(o.vy + KZ.g, KZ.fall);
		o.x += o.vx;
		o.y += o.vy;
		if (o.x < 8) {
			o.x = 8;
			o.vx = Math.abs(o.vx) * 0.7;
		} else if (o.x > W - 8) {
			o.x = W - 8;
			o.vx = -Math.abs(o.vx) * 0.7;
		}
		const r = KZ_R[o.kind];
		if (o.kind === "rock" && o.t % 3 === 0)
			this.sparks.add(
				o.x + rnd(-2, 2),
				o.y - 3,
				rnd(-0.2, 0.2),
				-0.3,
				pick(["#ff8a3a", "#ffd060", "#e8402a"]),
				14,
			);
		// ポムに あたる（すって いない とき）
		if (
			o.vy > 0 &&
			Math.abs(o.x - this.px) < 8 + r * 0.5 &&
			o.y + r > KZ.ground - 16 &&
			o.y - r < KZ.ground
		) {
			if (o.kind === "rock") {
				if (this.inv === 0) {
					o.dead = true;
					this.explode(o.x, o.y, false);
					this.hurt();
					return;
				}
			} else {
				o.vy = -1.8;
				o.vx = o.x < this.px ? -1.2 : 1.2;
				sfx.bonk();
			}
		}
		if (o.y >= KZ.ground - r) {
			o.y = KZ.ground - r;
			if (o.kind === "rock") {
				o.dead = true;
				this.explode(o.x, KZ.ground - 4, true);
				return;
			}
			if (o.bounce < 1) {
				o.bounce++;
				o.vy = -1.3;
				o.vx *= 0.6;
			} else {
				o.st = "ground";
				o.life = 75;
				o.vx = 0;
				o.vy = 0;
			}
		}
	}

	private inCone(o: KObj, mx: number, my: number): boolean {
		const dx = (o.x - mx) * this.face;
		if (dx < -6 || dx > 62) return false;
		return Math.abs(o.y - my) < 7 + Math.max(0, dx) * 0.5;
	}

	private swallow(o: KObj): void {
		o.dead = true;
		if (o.kind === "rock") {
			this.explode(this.px + this.face * 6, KZ.ground - 10, false);
			this.hurt();
			return;
		}
		this.combo++;
		const pts = KZ_PTS[o.kind] * this.mult();
		this.score += pts;
		this.gulp = 10;
		this.pops.add(
			this.px,
			KZ.ground - 30,
			`+${pts}`,
			o.kind === "gold" ? "#ffe14d" : "#ffffff",
		);
		sfx.gulp();
		sfx.combo(this.combo);
		if (o.kind === "gold") sfx.bigStar();
		this.sparks.burst(
			this.px + this.face * 6,
			KZ.ground - 10,
			6,
			"#ffe14d",
			1.2,
			0.03,
		);
	}

	private explode(x: number, y: number, harm: boolean): void {
		this.bursts.push({ x, y, t: 0, harm });
		this.sparks.burst(x, y, 12, "#ff8a3a", 1.8, 0.08, 24);
		this.shake = Math.max(this.shake, 5);
		sfx.boom();
	}

	private hurt(): void {
		if (this.inv > 0) return;
		this.hp--;
		this.inv = 80;
		this.hurtT = 28;
		this.combo = 0;
		this.shake = 10;
		sfx.hurt();
		if (this.hp <= 0) this.end();
	}

	drawLow(c: CanvasRenderingContext2D): void {
		const [sx, sy] = this.shakeXY();
		const t = this.t;
		c.save();
		c.translate(sx, sy);
		drawBackground(c, "volcano", 0, 0, t);
		const a = mgArt();
		// 火山の けむり
		for (let i = 0; i < 6; i++) {
			const k = ((t * 0.5 + i * 30) % 180) / 180;
			c.fillStyle = `rgba(90,70,80,${0.45 * (1 - k)})`;
			disc(
				c,
				KZ.cx + Math.sin(k * 5 + i) * 6 + k * 18,
				KZ.cy - 6 - k * 60,
				3 + k * 10,
			);
		}
		const quake =
			this.warn > 0
				? Math.round(Math.sin(t * 1.7) * Math.min(1, this.warn / 20))
				: 0;
		c.drawImage(a.volcano, KZ.cx - 100 + quake, KZ.cy - 4);
		if (this.warn > 0) {
			const g = (0.3 + 0.5 * Math.sin(t * 0.6) ** 2) * (this.warn / 40);
			c.fillStyle = `rgba(255,210,90,${g})`;
			c.fillRect(KZ.cx - 18 + quake, KZ.cy - 6, 36, 5);
			if (t % 3 === 0)
				c.fillRect(
					KZ.cx - 10 + Math.floor(hash(t) * 20) + quake,
					KZ.cy - 9 - Math.floor(hash(t + 1) * 6),
					2,
					2,
				);
		}
		groundRow(c, 0, KZ.ground, "volcano");
		const it = items();
		// ふってくる もの
		for (const o of this.objs) {
			if (o.st === "wait") continue;
			if (o.st === "ground" && o.life < 25 && t % 4 < 2) continue;
			if (o.y < -4 && o.st === "air") {
				// 画面の 上に いる：おちてくる ところに しるし
				const rock = o.kind === "rock";
				if (rock && t % 6 < 2) continue;
				c.fillStyle = rock ? "#ff5a3a" : "#ffe14d";
				const x = Math.round(o.x);
				c.fillRect(x - 2, 2, 5, 1);
				c.fillRect(x - 1, 3, 3, 1);
				c.fillRect(x, 4, 1, 1);
				continue;
			}
			switch (o.kind) {
				case "bit":
					drawSprite(c, it.starBit, o.x, o.y);
					break;
				case "apple":
					drawSprite(c, it.apple, o.x, o.y + 7);
					break;
				case "gold":
					drawSprite(c, it.shot, o.x, o.y);
					if (t % 10 < 5) {
						c.fillStyle = "#ffffff";
						c.fillRect(Math.round(o.x) + 5, Math.round(o.y) - 6, 1, 1);
					}
					break;
				case "rock":
					drawSprite(c, a.fireRock[Math.floor(t / 4) % 2], o.x, o.y);
					break;
			}
		}
		// すいこみの 風
		const mx = this.px + this.face * 7;
		const my = KZ.ground - 9;
		if (this.inhaling) {
			c.fillStyle = "rgba(255,255,255,0.75)";
			for (let i = 0; i < 7; i++) {
				const u = (t * 0.07 + i / 7) % 1;
				const d = 58 * (1 - u);
				const off =
					(hash(i + Math.floor(t * 0.07 + i / 7) * 7) * 2 - 1) *
					(6 + d * 0.45) *
					0.8;
				const x = mx + this.face * d;
				c.fillRect(
					Math.round(this.face > 0 ? x : x - 4),
					Math.round(my + off * (d / 58)),
					4,
					1,
				);
			}
		}
		// ポム
		if (!(this.inv > 0 && this.hurtT === 0 && t % 4 < 2)) {
			const pose: PomPose =
				this.hurtT > 0
					? "hurt"
					: this.inhaling
						? "inhale"
						: this.gulp > 0
							? "swallow"
							: Math.abs(this.pvx) > 0.3
								? Math.floor(this.walkT / 6) % 2
									? "walk1"
									: "walk2"
								: "stand";
			drawSprite(c, pomSprite(pose, "none"), this.px, KZ.ground, this.face < 0);
		}
		// ばくはつ
		for (const b of this.bursts) {
			const f = it.flame[Math.min(2, Math.floor(b.t / 10))];
			c.globalAlpha = Math.max(0, 1 - b.t / 30);
			for (let j = 0; j < 5; j++) {
				const ang = Math.PI * (0.1 + j * 0.2);
				const rr = 3 + b.t * 0.7;
				drawSprite(
					c,
					f,
					b.x + Math.cos(ang) * rr,
					b.y - Math.sin(ang) * rr * 0.8,
				);
			}
			c.globalAlpha = 1;
		}
		this.sparks.draw(c);
		c.restore();
	}

	protected hud(c: CanvasRenderingContext2D): void {
		timerHud(c, this.time, this.total);
		heartsHud(c, this.hp, 3);
		scoreHud(c, this.score, items().starBit);
		if (this.combo >= 2) {
			const m = this.mult();
			panel(c, W / 2 - 28, 4, 56, 18);
			text(c, String(this.combo), W / 2 - 6, 6, {
				size: 12,
				align: "right",
				color: "#ffffff",
			});
			text(c, `×${m}`, W / 2 + 2, 7.5, {
				size: 10,
				color: ["#ffffff", "#ffffff", "#8ff0cf", "#ffe14d", "#ff9ec4"][m],
			});
		}
	}

	protected cue(c: CanvasRenderingContext2D, x: number, y: number): void {
		const a = mgArt();
		arrow(c, x - 86, y, "left");
		arrow(c, x - 72, y, "right");
		button(c, x - 46, y, "B", true);
		// すいこむ 風
		c.fillStyle = "#ffffff";
		for (let i = 0; i < 3; i++) {
			const u = ((this.t * 0.05 + i / 3) % 1) * 14;
			c.fillRect(x - 6 + 14 - u, y - 5 + i * 5, 4, 1);
		}
		hiSprite(c, pomSprite("inhale", "none"), x - 22, y + 9, 0.8);
		hiSprite(c, items().starBit, x + 22, y);
		hiSprite(c, items().apple, x + 36, y + 7);
		// ○
		c.strokeStyle = "#8af07a";
		c.lineWidth = 2;
		c.beginPath();
		c.arc(x + 29, y + 11, 3, 0, Math.PI * 2);
		c.stroke();
		hiSprite(c, a.fireRock[Math.floor(this.t / 8) % 2], x + 66, y);
		// ×
		c.strokeStyle = "#ff5a5a";
		c.beginPath();
		c.moveTo(x + 60, y - 6);
		c.lineTo(x + 72, y + 6);
		c.moveTo(x + 72, y - 6);
		c.lineTo(x + 60, y + 6);
		c.stroke();
	}
}

// ═════════ たいこ（いせき） ═════════

const TK = {
	/** 1拍の ステップ（112.5 BPM） */
	beat: 32,
	jx: 76,
	ya: 92,
	yb: 130,
	speed: 2.4,
	perfect: 4,
	good: 9,
	/** これより 早く おすと その 玉は はずれ（れんだ よけ） */
	early: 16,
	pomX: 26,
} as const;

type Lane = "a" | "b";

interface TNote {
	f: number;
	lane: Lane;
	pitch: string;
	/** 0 まだ・1 ぴったり・2 おしい・3 はずれ */
	res: 0 | 1 | 2 | 3;
}

/** 小節ごとの ベースの 音（0 小節目は 前奏） */
const TK_ROOT = [
	"c3",
	"c3",
	"a2",
	"f2",
	"g2",
	"c3",
	"a2",
	"f2",
	"g2",
	"f2",
	"g2",
	"e2",
	"a2",
	"g2",
	"c3",
];

/** [小節, 8分の 位置 0〜7, みち, 音] — 上の みち（A）が 旋律、下（B）が たいこ */
const TK_CHART: [number, number, Lane | "ab", string][] = [
	[1, 0, "a", "e5"],
	[1, 4, "a", "g5"],
	[2, 0, "a", "a5"],
	[2, 4, "a", "e5"],
	[3, 0, "a", "f5"],
	[3, 4, "b", ""],
	[4, 0, "a", "g5"],
	[4, 4, "b", ""],
	[4, 6, "b", ""],
	[5, 0, "a", "c6"],
	[5, 2, "a", "g5"],
	[5, 4, "b", ""],
	[6, 0, "a", "a5"],
	[6, 2, "a", "c6"],
	[6, 4, "b", ""],
	[6, 6, "b", ""],
	[7, 0, "a", "a5"],
	[7, 2, "b", ""],
	[7, 4, "a", "c6"],
	[8, 0, "a", "b5"],
	[8, 2, "a", "d6"],
	[8, 4, "b", ""],
	[9, 0, "b", ""],
	[9, 1, "a", "a5"],
	[9, 2, "a", "c6"],
	[9, 4, "b", ""],
	[10, 0, "b", ""],
	[10, 1, "a", "b5"],
	[10, 2, "a", "d6"],
	[10, 4, "b", ""],
	[11, 0, "a", "e6"],
	[11, 1, "a", "d6"],
	[11, 2, "a", "b5"],
	[11, 4, "b", ""],
	[12, 0, "a", "c6"],
	[12, 2, "b", ""],
	[12, 3, "a", "a5"],
	[12, 4, "b", ""],
	[13, 0, "a", "b5"],
	[13, 1, "a", "d6"],
	[13, 2, "a", "g6"],
	[13, 4, "b", ""],
	[14, 0, "ab", "c6"],
];

const noteSound = (n: TNote, perfect: boolean): void => {
	if (n.lane === "a") {
		const hz = noteHz(n.pitch);
		tone({ freq: hz, dur: 0.3, type: "triangle", vol: perfect ? 0.28 : 0.2 });
		tone({ freq: hz * 2, dur: 0.1, vol: 0.03 });
	} else {
		tone({ freq: 150, to: 60, dur: 0.22, type: "sine", vol: 0.5 });
		noise({ dur: 0.08, freq: 400, to: 150, q: 0.8, vol: perfect ? 0.2 : 0.14 });
	}
};

interface Judge {
	lane: Lane;
	res: 1 | 2 | 3;
	t: number;
}

class Taiko extends Round {
	protected readonly bars = [2400, 4000, 5500] as const;
	protected readyLen = 96;
	protected cueW = 176;
	protected cueY = 162;
	private notes: TNote[] = [];
	/** 曲の ステップ（あそびはじめが 0） */
	private sf = -96;
	private combo = 0;
	private flash: Record<Lane, number> = { a: 0, b: 0 };
	private hitT = 0;
	private hitLane: Lane = "a";
	private judges: Judge[] = [];
	private readonly last: number;

	constructor() {
		super();
		for (const [bar, pos, lane, pitch] of TK_CHART) {
			const f = 1 + (bar * 8 + pos) * (TK.beat / 2);
			for (const l of lane === "ab" ? (["a", "b"] as const) : [lane])
				this.notes.push({ f, lane: l, pitch, res: 0 });
		}
		this.last = this.notes[this.notes.length - 1].f;
	}

	protected idle(): void {
		this.sf = this.pt - this.readyLen;
	}

	protected step(input: Input): void {
		const f = this.pt;
		this.sf = f;
		// 前奏と ベース（拍の 頭）
		if ((f - 1) % TK.beat === 0) {
			const beat = (f - 1) / TK.beat;
			const bar = Math.floor(beat / 4);
			if (
				bar < TK_ROOT.length &&
				(bar < TK_ROOT.length - 1 || beat % 4 === 0)
			) {
				const hz = noteHz(TK_ROOT[bar]) * (beat % 2 ? 2 : 1);
				tone({ freq: hz, dur: 0.24, type: "triangle", vol: 0.16 });
			}
		}
		if ((f - 1) % TK.beat === TK.beat / 2 && f < this.last) sfx.hat();
		for (const lane of ["a", "b"] as const)
			if (input.pressed(lane)) this.hit(lane, f);
		for (const n of this.notes)
			if (n.res === 0 && f - n.f > TK.good) {
				n.res = 3;
				this.combo = 0;
				this.judges.push({ lane: n.lane, res: 3, t: 0 });
			}
		for (const l of ["a", "b"] as const) if (this.flash[l] > 0) this.flash[l]--;
		if (this.hitT > 0) this.hitT--;
		for (const j of this.judges) j.t++;
		this.judges = this.judges.filter((j) => j.t < 24);
		if (f > this.last + 50) this.end();
	}

	private hit(lane: Lane, f: number): void {
		this.flash[lane] = 8;
		this.hitLane = lane;
		this.hitT = 8;
		let best: TNote | null = null;
		for (const n of this.notes) {
			if (n.f - f > TK.good) break;
			if (n.lane !== lane || n.res !== 0 || Math.abs(n.f - f) > TK.good)
				continue;
			if (!best || Math.abs(n.f - f) < Math.abs(best.f - f)) best = n;
		}
		if (!best) {
			// 早すぎ：その みちの すぐ先の 玉は はずれに する
			const early = this.notes.find(
				(n) =>
					n.lane === lane &&
					n.res === 0 &&
					n.f - f > TK.good &&
					n.f - f <= TK.early,
			);
			if (early) {
				early.res = 3;
				this.combo = 0;
				this.judges.push({ lane, res: 3, t: 0 });
			}
			sfx.tap();
			return;
		}
		const perfect = Math.abs(best.f - f) <= TK.perfect;
		best.res = perfect ? 1 : 2;
		this.combo++;
		this.score += (perfect ? 100 : 50) + 2 * Math.min(this.combo, 30);
		noteSound(best, perfect);
		this.judges.push({ lane, res: best.res, t: 0 });
		const y = lane === "a" ? TK.ya : TK.yb;
		this.sparks.burst(
			TK.jx,
			y,
			perfect ? 12 : 6,
			perfect ? "#ffe14d" : "#ffffff",
			perfect ? 2 : 1.4,
			0.04,
		);
		if (this.combo % 10 === 0) sfx.bigStar();
	}

	drawLow(c: CanvasRenderingContext2D): void {
		const f = this.sf;
		const t = this.t;
		drawBackground(c, "ruins", t * 0.15, 30, t);
		groundRow(c, 0, 164, "ruins");
		// 石の みち（玉と いっしょに 流れる）
		const scroll = ((Math.floor(f * TK.speed) % T) + T) % T;
		for (const y of [TK.ya, TK.yb]) {
			c.fillStyle = "#101824";
			c.fillRect(TK.jx - 14, y - 10, W, 20);
			c.save();
			c.beginPath();
			c.rect(TK.jx - 13, y - 9, W, 18);
			c.clip();
			for (let x = TK.jx - 13 - scroll, i = 0; x < W; x += T, i++)
				c.drawImage(tileImg("stone", i % 4, "ruins"), x, y - 8);
			c.restore();
			c.fillStyle = "rgba(10,14,30,0.35)";
			c.fillRect(TK.jx - 13, y - 9, W, 18);
		}
		// 拍で ふくらむ わく
		const pulse = (((f - 1) % TK.beat) + TK.beat) % TK.beat < 4;
		const a = mgArt();
		for (const lane of ["a", "b"] as const) {
			const y = lane === "a" ? TK.ya : TK.yb;
			if (this.flash[lane] > 0) {
				c.fillStyle = `rgba(255,255,255,${this.flash[lane] / 16})`;
				disc(c, TK.jx, y, 10);
			}
			drawSprite(c, lane === "a" ? a.ringA : a.ringB, TK.jx, y);
			if (pulse) {
				c.fillStyle = "rgba(255,255,255,0.25)";
				disc(c, TK.jx, y, 7);
			}
		}
		// 玉（おそい ものから 描いて 近い ものを 上に）
		for (let i = this.notes.length - 1; i >= 0; i--) {
			const n = this.notes[i];
			if (n.res === 1 || n.res === 2) continue;
			const x = TK.jx + (n.f - f) * TK.speed;
			if (x > W + 12 || x < -12) continue;
			c.globalAlpha = n.res === 3 ? 0.35 : 1;
			drawSprite(
				c,
				n.lane === "a" ? a.noteA : a.noteB,
				x,
				n.lane === "a" ? TK.ya : TK.yb,
			);
		}
		c.globalAlpha = 1;
		// ポム（台の 上で 拍に のる）
		c.drawImage(tileImg("stone", 1, "ruins"), TK.pomX - 8, 120);
		c.drawImage(tileImg("stone", 2, "ruins"), TK.pomX - 8, 136);
		c.drawImage(tileImg("stone", 3, "ruins"), TK.pomX - 8, 152);
		const pose: PomPose =
			this.hitT > 0
				? this.hitLane === "a"
					? "attack"
					: "spit"
				: pulse && this.phase === "play"
					? "land"
					: "stand";
		drawSprite(c, pomSprite(pose, "none"), TK.pomX, 120);
		this.sparks.draw(c);
	}

	protected hud(c: CanvasRenderingContext2D): void {
		// 曲の すすみ
		panel(c, 4, 4, 92, 18);
		hiSprite(c, mgArt().noteA, 14, 13, 0.6);
		c.fillStyle = "#0a1a30";
		c.fillRect(24, 11, 64, 5);
		c.fillStyle = "#8ff0cf";
		c.fillRect(24, 11, 64 * clamp(this.sf / (this.last + 50), 0, 1), 5);
		scoreHud(c, this.score, items().starBit);
		// どっちの ボタンか
		button(c, TK.jx - 26, TK.ya, "A", this.flash.a > 0, 7);
		button(c, TK.jx - 26, TK.yb, "B", this.flash.b > 0, 7);
		// はんてい
		for (const j of this.judges) {
			const y = (j.lane === "a" ? TK.ya : TK.yb) - 20 - j.t * 0.5;
			c.save();
			c.globalAlpha = j.t < 16 ? 1 : (24 - j.t) / 8;
			if (j.res === 1) hiSprite(c, items().starBit, TK.jx, y, 1.5);
			else if (j.res === 2) {
				c.strokeStyle = "#ffffff";
				c.lineWidth = 2;
				c.beginPath();
				c.arc(TK.jx, y, 4.5, 0, Math.PI * 2);
				c.stroke();
			} else
				text(c, "×", TK.jx, y - 6, {
					size: 11,
					align: "center",
					color: "#a8b0c8",
				});
			c.restore();
		}
		// れんぞく
		if (this.combo >= 3) {
			const big = this.combo % 10 === 0;
			text(c, String(this.combo), W / 2 + 40, 34, {
				size: big ? 22 : 18,
				align: "center",
				color: this.combo >= 20 ? "#ffe14d" : "#ffffff",
				ol: "#2a2050",
			});
			text(c, "♪", W / 2 + 64, 40, {
				size: 10,
				align: "center",
				color: "#8ff0cf",
			});
		}
	}

	protected cue(c: CanvasRenderingContext2D, x: number, y: number): void {
		const a = mgArt();
		const k = (this.t % 40) / 40;
		hiSprite(c, a.noteA, x - 40 - k * 16, y);
		hiSprite(c, a.ringA, x - 66, y, 0.8);
		button(c, x - 80, y, "A", k > 0.85);
		hiSprite(c, a.noteB, x + 72 - k * 16, y);
		hiSprite(c, a.ringB, x + 46, y, 0.8);
		button(c, x + 32, y, "B", k > 0.85);
	}
}

// ───────── BGM（オリジナルの 短い ループ。MML の 書きかたは music.ts と 同じ） ─────────

interface Track {
	inst: string;
	v: number;
	bars: string[];
}

const song = (tempo: number, drum: string, tracks: Track[]): string => {
	const decl = [
		"#inst=retro_game",
		`#drum=${drum}`,
		"#volume=30",
		"#mode=simple",
		...tracks.map((t, i) => `#t${i}inst=${t.inst}`),
	].join("");
	const body = tracks
		.map((t, i) => `@${i}t${tempo}v${t.v}${t.bars.join(" ")};`)
		.join("");
	return `${decl};${body}#end;`;
};

/** ルートと オクターブ上を 8分で 行き来する ベース（1小節） */
const bass = (a: string, b = a): string => {
	const half = (n: string) => {
		const [, note, oct] = /^([a-g][+-]?)(\d)$/.exec(n) ?? ["", "c", "2"];
		const lo = `o${oct}${note}8`;
		const hi = `o${Number(oct) + 1}${note}8`;
		return `${lo}${hi}${lo}${hi}`;
	};
	return half(a) + half(b);
};

/** ボサの ベース（付点4分＋8分 ×2） */
const bossa = (r: string, f: string): string => `${r}4.${f}8${r}4.${f}8`;

const MG_BGM = {
	/** そよかぜ ふわり — ヘ長調・144BPM。F | Dm | B♭ | C | F | Dm | Gm C | F */
	field: song(144, "8beat", [
		{
			inst: "Lead 1 (square)",
			v: 90,
			bars: [
				"o5c8f8a8f8g4a4",
				"o5d8f8a8f8o6c4o5a4",
				"o5b-8a8g8f8d4f4",
				"o5e8g8o6c8o5g8e4r4",
				"o5c8f8a8o6c8o5a4f4",
				"o5d8f8a8o6d8c8o5a8f4",
				"o5g8b-8o6d8o5b-8e8g8o6c4",
				"o5a4o6c4o5f2",
			],
		},
		{
			inst: "Clavinet",
			v: 56,
			bars: [
				"o4r8a8r8a8r8a8r8a8",
				"o4r8f8r8f8r8a8r8a8",
				"o4r8f8r8f8r8d8r8d8",
				"o4r8e8r8e8r8g8r8g8",
				"o4r8a8r8a8r8a8r8a8",
				"o4r8f8r8f8r8a8r8a8",
				"o4r8g8r8g8r8e8r8e8",
				"o4r8a8r8a8r8f8r8f8",
			],
		},
		{
			inst: "Synth Bass 1",
			v: 84,
			bars: [
				bass("f2"),
				bass("d2"),
				bass("b-1"),
				bass("c2"),
				bass("f2"),
				bass("d2"),
				bass("g1", "c2"),
				bass("f2"),
			],
		},
	]),
	/** なみま まちぼうけ — ハ長調・116BPM・ボサ。C | Am | Dm | G | C | Am | Dm G | C */
	sea: song(116, "bossa", [
		{
			inst: "Steel Drums",
			v: 84,
			bars: [
				"o5e4.g8e4c4",
				"o5c8e8a8g8e2",
				"o5f4.a8f4d4",
				"o5d8g8b8a8g2",
				"o5e4.g8o6c4o5g4",
				"o5a8o6c8e8d8c2",
				"o5f8a8o6d8c8o5b8a8g4",
				"o5e4g4o6c2",
			],
		},
		{
			inst: "Vibraphone",
			v: 52,
			bars: [
				"o4e2g2",
				"o4c2e2",
				"o4d2f2",
				"o3b2o4d2",
				"o4e2g2",
				"o4c2e2",
				"o4f2d2",
				"o4e1",
			],
		},
		{
			inst: "Fretless Bass",
			v: 82,
			bars: [
				bossa("o2c", "o2g"),
				bossa("o1a", "o2e"),
				bossa("o2d", "o2a"),
				bossa("o1g", "o2d"),
				bossa("o2c", "o2g"),
				bossa("o1a", "o2e"),
				"o2d4.a8o1g4.o2d8",
				bossa("o2c", "o2g"),
			],
		},
	]),
	/** ぎんせかい すべりだい — ニ長調・168BPM。D | Bm | G | A | D | Bm | G A | D */
	snow: song(168, "8beat", [
		{
			inst: "Lead 1 (square)",
			v: 88,
			bars: [
				"o5f+8a8o6d8o5a8f+8a8b8a8",
				"o5f+8b8o6d8o5b8f+4d4",
				"o5g8b8o6d8o5b8o6d8e8d8o5b8",
				"o5a4e4c+4e4",
				"o6d8c+8o5b8a8f+8a8o6d8f+8",
				"o6f+4e8d8c+8o5b8f+4",
				"o5g8b8o6d8o5b8a8o6c+8e8c+8",
				"o6d4o5a4o6d2",
			],
		},
		{
			inst: "Pizzicato Strings",
			v: 60,
			bars: [
				"o4f+4a4f+4a4",
				"o4f+4b4f+4b4",
				"o4g4b4g4b4",
				"o4e4a4e4a4",
				"o4f+4a4f+4a4",
				"o4d4f+4d4f+4",
				"o4g4b4a4o5c+4",
				"o4f+4a4o5d2",
			],
		},
		{
			inst: "Synth Bass 1",
			v: 84,
			bars: [
				bass("d2"),
				bass("b1"),
				bass("g1"),
				bass("a1"),
				bass("d2"),
				bass("b1"),
				bass("g1", "a1"),
				bass("d2"),
			],
		},
	]),
	/** ふんか だいさわぎ — イ短調・176BPM。Am | F | G | E | Am | F | Dm E | E */
	lava: song(176, "16beat", [
		{
			inst: "Lead 2 (sawtooth)",
			v: 86,
			bars: [
				"o5a8o6c8e8c8o5a8e8a8b8",
				"o6c8o5a8f8a8o6c8d8c8o5a8",
				"o5b8g8d8g8b8o6d8c8o5b8",
				"o5g+4b4e4g+4",
				"o6e8d8c8o5b8a8o6c8e8a8",
				"o6a4g8f8e8d8c4",
				"o6d8c8o5a8f8g+8b8o6d8e8",
				"o6e4o5b4g+4e4",
			],
		},
		{
			inst: "Overdriven Guitar",
			v: 54,
			bars: [
				"o3a2a2",
				"o3f2f2",
				"o3g2g2",
				"o3e2e2",
				"o3a2a2",
				"o3f2f2",
				"o3d2e2",
				"o3e1",
			],
		},
		{
			inst: "Synth Bass 2",
			v: 88,
			bars: [
				bass("a1"),
				bass("f2"),
				bass("g2"),
				bass("e2"),
				bass("a1"),
				bass("f2"),
				bass("d2", "e2"),
				bass("e2"),
			],
		},
	]),
};

// ───────── まとめ ─────────

export const MINIGAMES: Record<
	GameKind,
	{
		make(): Minigame;
		/** small icon (≈16×16) for the area map node */
		icon(): Sprite;
		/** MML to play while the game runs, or null */
		bgm: string | null;
	}
> = {
	watage: {
		make: () => new Watage(),
		icon: () => mgIcon("watage"),
		bgm: MG_BGM.field,
	},
	tsuri: {
		make: () => new Tsuri(),
		icon: () => mgIcon("tsuri"),
		bgm: MG_BGM.sea,
	},
	sori: {
		make: () => new Sori(),
		icon: () => mgIcon("sori"),
		bgm: MG_BGM.snow,
	},
	kazan: {
		make: () => new Kazan(),
		icon: () => mgIcon("kazan"),
		bgm: MG_BGM.lava,
	},
	// リズムは 当てた 玉が 曲に なるので BGM なし（フレームで 拍を 刻む）
	taiko: {
		make: () => new Taiko(),
		icon: () => mgIcon("taiko"),
		bgm: null,
	},
};
