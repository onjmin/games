// ボス（エリアの さいごに 1体ずつ）と、その たたかいの 部屋。
//
// どの ボスも 同じ きまり：
// - 近づくか 1.5びょう たつと 起きて ほえる（画面が ゆれる。名前の 文字は 出さない）。
// - わざの 前には かならず 予告（ためる 絵・ふるえ・音）が あり、わざの あとに すきが ある。
// - 体力が 半分を きると おこる（angry）：予告が みじかく、わざが ふえる・はやく なる。
//   わざの 長さは わざを はじめた ときの おこり（fury）で きめる（とちゅうで かわっても こわれない）。
// - のうりょく なしでも かてる：すいこめる もの（はきだすと 星。小さい 星 3・大きい 星 5）を いつも 出す。
//   部屋に すいこめる ものが 1つも ないときは、つぎの わざを「すいこめる ものを 出す わざ」に する。
// - たおれると、出していた あぶない ものは ぜんぶ ポンと 消える。
// - パラソルで 上から ふってきた ボスを うけとめると、ボスに 2 ダメージ（たおれは しない）。
// - ボスは 手ごわい（中ボスは のぞく ものも ある）：
//   ・体や 出した ものに 当たると 2 へる（heavy。中ボスは 1）。
//   ・うごきが はやい（world.ts の hasten：ふだん 1.12ばい・おこると 1.25ばい・本気で 1.4ばい。中ボスも）。
//     はやめても ボスの むてき時間（invT）は へらさない（ポムの 攻撃の 回数は ふえない）。
//   ・体力が 1/4 を きると「本気」：画面が ゆれて 赤く 光り、そのあと ずっと 赤い もやを まとう。
//     わざの とちゅうでも 形は かえない（かくれている わざが こわれないように）。
//
// ポヨタケ（kinoko・そうげん）：バネキノコの 大きな キノコ。かさの 上は バネ（のると たかく はねる）。
//   ・ぽよんジャンプ：ちぢんで ためて（予告）、プレイヤーへ 2回（おこると 3回）はねる。下を くぐれる。
//   ・ほうし：かさを ふるわせて（予告）、ほうしを 3つ（4つ）まく。ふわふわ おちて きて、
//     地面に つくと コタケ（小さな バネキノコ）が 生える。ほうしも コタケも すいこめる。コタケに のると はねる。
//   ・ばねドスン：ふかく ちぢんで（予告）、画面の 上へ とびだす。かげが プレイヤーを おいかけ、
//     止まって 赤く 光ったら（予告）落ちてくる。着地で じひびき（左右に はしる 低い 波。とびこえる）、
//     かさから ほうしが こぼれる。そのあと しばらく うごけない（すき）。おこると 2回 つづけて 落ちる。
// シオマネキング（kani・みさき）：かたほうの はさみだけ 大きな かに。しおの 満ち引きで わざが かわる。
//   ・満ちる すこし 前：大きな はさみを ふって しおを まねく（予告。この あいだは すき）。
//   ・引き潮（陸）：はさみドスン（はさみを ふりあげて 予告 → 目の前を たたき、アサリを 2つ（3つ）はじく）／
//     よこばしり（はさみを あげて カチカチ 予告 → かべまで はしる。とびこえる → かべで 目を まわす すき）／
//     あわ（口を ぶくぶく → ゆっくり ただよう あわを 3つ（4つ））。
//   ・満ち潮（水の 中）：あわの 柱（あわが 水面まで のぼって、水面で プレイヤーへ ただよう。いかだの 上から すいこめる）／
//     つきあげ（プレイヤーの 下へ あるき、足もとから あわが ふきだしたら（予告）水面まで とびあがる。おこると 2回）。
//   水の 中では 水てっぽう（1）か、口に いれてきた ものを はく 星で たたく。
// フブキザル（fubuki・雪山）：ヤツデの うちわを もった 雪ざる。部屋の 左右の はしを とびうつる。
//   ・ゆきだま：雪玉を かかげて（予告）2つ（3つ）なげる。地面で 止まった 雪玉は すいこめる。
//   ・おおかぜ：うちわを たかく かかげて（予告・風の 音）、プレイヤーを むこうへ ふきとばす 風を おこす。
//     しゃがむと ほとんど おされない。柱の かげ（風上 3マス 以内に かべ）なら まったく おされない。
//     風に のって 雪の かたまりが とぶ（立っていると 当たる・しゃがむと 頭の 上を こえる・すいこめる）。
//   ・つららおとし：ちぢんで とびあがり ドスン → 天井に つららが 3本（5本）出て ふるえ（予告）、落ちる。
//     1本は プレイヤーの 真上。落ちた つららは 氷の かけらに なって すいこめる。
//   ・とびうつり：ちぢんで（予告）反対の はしへ 大きく とぶ（うちわの 風の 向きが かわる）。
// ヨウガンウパ（magma・火山）：溶岩だまりに すむ ウーパールーパー。溶岩から 顔を 出して たたかう。
//   ・ひのたま：ほっぺを ふくらませて（予告）、火の玉を 3つ（5つ）ばらまく。地面で しばらく もえて、
//     さめると 黒い 石に なる（すいこめる）。
//   ・アーチジャンプ：ちぢんで（予告）もう 1つの 溶岩だまりへ 大きく とぶ。とちゅうで 溶岩の しずくを
//     おとす（地面で さめて 石に なる）。おこると すぐ とびかえす。
//   ・もぐって とびだし：もぐって、プレイヤーに 近い 溶岩だまりが ぶくぶく（予告）→ まっすぐ とびだす。
//     おこると もう 1つの 溶岩だまりから 火の 柱も 出る（同じ 予告）。
//   ・おか あるき：溶岩から 地面へ とびだして ゆっくり あるき、また 溶岩へ もどる（いちばんの すき）。
//   こおりで 溶岩だまりを かためると、ボスは とじこめられて 目を まわす（すき）。しばらくで とかして 出てくる。
//   かためた 溶岩だまりには とびこまない。
// ゴロンガ（goronga・いせき）：もとの ボスと 同じ（はね・石なげ・とっしん → かべで 目を まわして 天井から 石）。

import { noise, tone } from "../shared/audio";
import { drawSprite, type Sprite } from "../shared/pixel";
import { type BossFace, bossSprite, TILE } from "./art";
import {
	type Bit,
	bitSprite,
	type Face,
	type FubukiPose,
	fubukiSprite,
	type KaniPose,
	type KinokoPose,
	kaniSprite,
	kinokoSprite,
	type MagmaPose,
	magmaSprite,
} from "./bossArt";
import { BOUNCE, FLAP, GRAVITY, MAX_FALL, T } from "./consts";
import { BossRock, Entity } from "./entities";
import type { RoomDef } from "./level";
import { se } from "./sound";
import type { World } from "./world";

export type BossKind = "kinoko" | "kani" | "fubuki" | "magma" | "goronga";

/** ほえる 長さ・たおれる 長さ（フレーム） */
const ROAR_T = 70;
const DIE_T = 110;

const clamp = (v: number, a: number, b: number): number =>
	Math.max(a, Math.min(b, v));

/** ボスだけの 効果音（sound.ts には 足さない） */
const sfx = {
	/** ばねを ためる */
	charge: () =>
		tone({ freq: 160, to: 560, dur: 0.45, type: "triangle", vol: 0.16 }),
	/** 上から 落ちてくる */
	whistle: () =>
		tone({ freq: 1500, to: 360, dur: 0.55, type: "sine", vol: 0.1 }),
	spores: () => noise({ dur: 0.5, freq: 500, to: 1800, q: 1.4, vol: 0.12 }),
	clack: () => {
		noise({ dur: 0.04, freq: 2600, q: 3, vol: 0.16 });
		noise({ dur: 0.04, freq: 2100, q: 3, vol: 0.12, at: 0.07 });
	},
	/** しおを まねく */
	beckon: () => {
		tone({ freq: 660, to: 990, dur: 0.12, type: "triangle", vol: 0.12 });
		tone({
			freq: 990,
			to: 660,
			dur: 0.14,
			type: "triangle",
			vol: 0.12,
			at: 0.16,
		});
	},
	foam: () => {
		for (let i = 0; i < 3; i++)
			tone({
				freq: 500 + i * 140,
				to: 900 + i * 140,
				dur: 0.06,
				type: "sine",
				vol: 0.08,
				at: i * 0.07,
			});
	},
	pop: () => tone({ freq: 900, to: 1500, dur: 0.05, type: "sine", vol: 0.05 }),
	rumble: () => noise({ dur: 0.6, freq: 140, to: 320, q: 0.8, vol: 0.22 }),
	hiss: () => noise({ dur: 0.45, freq: 1800, to: 3200, q: 1, vol: 0.1 }),
	leap: () => noise({ dur: 0.25, freq: 600, to: 1400, q: 1, vol: 0.14 }),
};

/** 横へ おす（マスの かべで 止まる）。プレイヤーを 風で 流す ときに 使う */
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

// ───────────────── ボスの もと ─────────────────

type Common = "sleep" | "roar" | "dying";

export abstract class BossBase<S extends string = string> extends Entity {
	readonly maxHp: number;
	state: S | Common = "sleep";
	/** いまの ようすに なってからの フレーム */
	st = 0;
	dir = -1;
	/** わざを はじめた ときに おこっていたか（わざの 長さは これで きめる） */
	protected fury = false;
	/** 地面の 下・空の 上に かくれている（当たらない・さわっても いたくない） */
	protected hidden = false;
	/** 出した もの（たおれた ときに あぶない ものを 消す） */
	private shots: Entity[] = [];
	private seq = 0;
	/** 中ボス（world.ts が 出すときに たてる）。当たっても 1 しか へらない */
	minor = false;
	/** はやく うごかす ぶんの たまり（world.ts の hasten） */
	hasteAcc = 0;
	/** 本気に なった（1回だけ 合図を 出す） */
	private raged = false;

	constructor(cx: number, bottom: number, w: number, h: number, hp: number) {
		super();
		this.w = w;
		this.h = h;
		this.x = cx - w / 2;
		this.y = bottom - h;
		this.enemy = true;
		this.foe = true;
		this.harmful = true;
		this.blocksShots = true;
		this.maxHp = hp;
		this.hp = hp;
		this.points = 5000;
		this.heavy = true;
	}

	/** 体力が 1/4 いか：本気 */
	get desperate(): boolean {
		return this.hp > 0 && this.hp <= this.maxHp / 4;
	}

	/** うごきの はやさ（1 で ふつう）。ねている・ほえている・たおれた ときは ふつう */
	get haste(): number {
		const s = this.state;
		if (this.dead || s === "sleep" || s === "roar" || s === "dying") return 1;
		return this.desperate ? 1.4 : this.angry ? 1.25 : 1.12;
	}

	/** かくれている（地面の 下・空の 上・きえている） */
	get unseen(): boolean {
		return this.hidden;
	}

	get angry(): boolean {
		return this.hp <= this.maxHp / 2;
	}

	get active(): boolean {
		return this.state !== "sleep" && !this.dead;
	}

	protected go(s: S | Common): void {
		this.state = s;
		this.st = 0;
		this.fury = this.angry;
	}

	protected hide(v: boolean): void {
		this.hidden = v;
		this.enemy = !v;
		this.harmful = !v && this.state !== "dying";
	}

	protected face(w: World): void {
		this.dir = w.player.cx < this.cx ? -1 : 1;
	}

	/** 近づくか 1.5びょう たつと 起きる */
	protected sleepTick(w: World): void {
		if (Math.abs(w.player.cx - this.cx) < 170 || this.st > 90) this.wake(w);
	}

	protected wake(w: World): void {
		this.go("roar");
		w.shake(40, 3);
		se.roar();
	}

	protected shoot<E extends Entity>(w: World, e: E): E {
		if (!this.minor) e.heavy = true;
		w.add(e);
		if (this.shots.length > 40) this.shots = this.shots.filter((s) => !s.dead);
		this.shots.push(e);
		return e;
	}

	/** 部屋に ある すいこめる ものの 数 */
	protected ammo(w: World): number {
		let n = 0;
		for (const e of w.entities) if (e.inhalable && !e.dead) n++;
		return n;
	}

	/** つぎの わざ（順番に まわす）。ポムが 手ぶらで すいこめる ものも ない ときは feed（順番は すすめない） */
	protected pick<M>(
		w: World,
		order: M[],
		feeds: (m: M) => boolean,
		feed: M,
	): M {
		const m = order[this.seq % order.length];
		// ポムが コピーも ほおばりも もって いない ときだけ（もって いれば えさは いらない）
		const hungry =
			w.player.ability === "none" && !w.player.mouth && this.ammo(w) === 0;
		if (!feeds(m) && hungry) return feed;
		this.seq++;
		return m;
	}

	protected get flashing(): boolean {
		return this.invT > 0 && this.invT % 4 < 2;
	}

	/** ためている あいだの ぶるぶる */
	protected jitter(on: boolean): number {
		return on ? (this.st % 4 < 2 ? -1 : 1) : 0;
	}

	protected faceOf(dizzy: boolean, shout: boolean): Face {
		if (dizzy || this.state === "dying") return "dizzy";
		if (shout || this.state === "roar") return "shout";
		return this.angry ? "angry" : "normal";
	}

	hurt(w: World, dmg: number, _fromX: number): boolean {
		if (
			this.state === "sleep" ||
			this.state === "roar" ||
			this.state === "dying" ||
			this.hidden ||
			this.invT > 0
		)
			return false;
		this.hp -= dmg;
		this.invT = 20;
		se.bossHit();
		w.shake(4, 1);
		if (!this.raged && this.desperate) {
			this.raged = true;
			w.bossRage(this);
		}
		if (this.hp <= 0) {
			this.hp = 0;
			this.harmful = false;
			this.go("dying");
			w.bossDying();
			// あぶない もの・まだ 落ちていない つらら・火の 柱は 消す（止まった すいこめる ものは のこす）
			for (const e of this.shots)
				if (!e.dead && (e.harmful || !e.inhalable)) {
					e.dead = true;
					w.poof(e.cx, e.cy);
				}
			this.shots = [];
		}
		return true;
	}

	/**
	 * ボスは 消えない。パラソルが 上から ふってきた ボスを うけとめた ときに よばれるので、
	 * パラソルの 一撃（2）として あつかう（もとの Entity.die だと ゴールの 星が 出ずに 消えてしまう）
	 */
	die(w: World): void {
		this.hurt(w, 2, this.cx);
	}

	protected dyingTick(w: World): void {
		if (this.st % 7 === 0) {
			w.poof(this.x + Math.random() * this.w, this.y + Math.random() * this.h);
			se.boom();
			w.shake(6, 2);
		}
		if (this.st > DIE_T) {
			this.dead = true;
			w.bossDefeated(this);
		}
	}
}

// ───────────────── ボスが 出す もの ─────────────────

type LobKind = "clam" | "snow" | "fire" | "blob" | "ice";

interface LobDef {
	w: number;
	h: number;
	g: number;
	/** 地面で 1回 はねる */
	bounce: boolean;
	/** 地面に ついてから あつい（あぶない）フレーム */
	hot: number;
	debris: string;
	fly: Bit;
	rest: Bit;
}

const LOB: Record<LobKind, LobDef> = {
	clam: {
		w: 10,
		h: 8,
		g: 0.16,
		bounce: true,
		hot: 0,
		debris: "#f4e2c0",
		fly: "clam",
		rest: "clam",
	},
	snow: {
		w: 10,
		h: 10,
		g: 0.16,
		bounce: true,
		hot: 0,
		debris: "#ffffff",
		fly: "snowball",
		rest: "snowball",
	},
	fire: {
		w: 10,
		h: 10,
		g: 0.16,
		bounce: false,
		hot: 30,
		debris: "#ff7a2a",
		fly: "fireball",
		rest: "cinder",
	},
	blob: {
		w: 8,
		h: 8,
		g: 0.2,
		bounce: false,
		hot: 24,
		debris: "#ffb03a",
		fly: "blob",
		rest: "cinder",
	},
	ice: {
		w: 10,
		h: 9,
		g: 0.2,
		bounce: false,
		hot: 0,
		debris: "#c8ecff",
		fly: "ice",
		rest: "ice",
	},
};

/**
 * なげられた もの（アサリ・雪玉・火の玉・溶岩の しずく・氷の かけら）。
 * とんでいる あいだは あぶない。地面で 止まると（あつい ものは さめると）さわっても へいき。
 * いつでも すいこめる（はくと 星）。しばらくで 消える
 */
class Lob extends Entity {
	private readonly d: LobDef;
	private bounced = false;
	/** 地面に ついてからの フレーム（とんでいる あいだは -1） */
	private restT = -1;

	constructor(
		readonly kind: LobKind,
		cx: number,
		cy: number,
		vx: number,
		vy: number,
		calm = false,
	) {
		super();
		this.d = LOB[kind];
		this.w = this.d.w;
		this.h = this.d.h;
		this.x = cx - this.w / 2;
		this.y = cy - this.h / 2;
		this.vx = vx;
		this.vy = vy;
		this.foe = true;
		this.inhalable = true;
		this.points = 0;
		this.setHarm(!calm);
		this.layer = 2;
	}

	private setHarm(on: boolean): void {
		this.harmful = on;
		this.enemy = on;
		this.breaksOnTouch = on;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + this.d.g, 5);
		const r = w.moveBody(this);
		if (r.wallX) this.vx = -this.vx * 0.5;
		if (this.onGround) {
			if (this.d.bounce && !this.bounced) {
				this.bounced = true;
				this.vy = -1.8;
				this.vx *= 0.5;
			} else {
				this.vx *= 0.8;
				if (this.restT < 0) {
					this.restT = 0;
					if (this.d.hot) w.ember(this.cx, this.y);
					else this.setHarm(false);
				}
			}
		}
		if (this.restT >= 0) {
			this.restT++;
			if (this.harmful && this.restT > this.d.hot) {
				this.setHarm(false);
				w.steam(this.cx, this.y);
			}
			if (this.harmful && this.restT % 6 === 0) w.ember(this.cx, this.y);
			if (this.restT > 420) {
				this.dead = true;
				w.sparkle(this.cx, this.cy, 2);
			}
		}
		this.fallOut(w);
	}

	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, this.d.debris, 4);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.restT > 360 && this.t % 6 < 3) return;
		const f = Math.floor(this.t / 5) % 2;
		const k: Bit =
			this.restT < 0 ? this.d.fly : this.harmful ? "ember" : this.d.rest;
		drawSprite(c, bitSprite(k, f), this.cx, this.cy);
	}
}

/** ポヨタケの ほうし：ふわふわ おちて、地面で コタケに なる */
class Spore extends Entity {
	constructor(cx: number, cy: number, vx: number, vy: number) {
		super();
		this.w = 8;
		this.h = 8;
		this.x = cx - 4;
		this.y = cy - 4;
		this.vx = vx;
		this.vy = vy;
		this.enemy = true;
		this.foe = true;
		this.inhalable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + 0.05, 0.55);
		this.vx *= 0.985;
		const base = this.vx;
		this.vx += Math.sin(this.t * 0.08) * 0.25;
		const r = w.moveBody(this);
		this.vx = r.wallX ? -base * 0.5 : base;
		if (this.onGround) {
			this.dead = true;
			let n = 0;
			for (const e of w.entities) if (e instanceof Sprout && !e.dead) n++;
			if (n < 5 && !w.lavaHit(this)) w.add(new Sprout(this.cx, this.bottom));
			else w.poof(this.cx, this.cy);
		}
		if (this.t > 600) this.die(w);
		this.fallOut(w);
	}

	die(w: World): void {
		this.dead = true;
		w.poof(this.cx, this.cy);
	}

	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			bitSprite("spore", Math.floor(this.t / 10) % 2),
			this.cx,
			this.cy,
		);
	}
}

/** コタケ：ほうしから 生えた 小さな バネキノコ。さわっても いたくない。上に のると はねる。すいこめる */
class Sprout extends Entity {
	private squish = 0;

	constructor(cx: number, bottom: number) {
		super();
		this.w = 12;
		this.h = 10;
		this.x = cx - 6;
		this.y = bottom - 10;
		this.foe = true;
		this.inhalable = true;
		this.points = 0;
	}

	update(w: World): void {
		this.t++;
		if (this.squish > 0) this.squish--;
		if (this.pulled()) return;
		this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		w.moveBody(this);
		if (this.t > 600) {
			this.dead = true;
			w.poof(this.cx, this.cy);
		}
		this.fallOut(w);
	}

	touch(w: World): void {
		const p = w.player;
		if (p.dying || p.mode === "stone" || p.vy <= 0.5 || p.bottom > this.y + 7)
			return;
		p.y = this.y - p.h;
		p.vy = p.mode === "puffed" ? -FLAP * 1.5 : -BOUNCE;
		p.onGround = false;
		this.squish = 10;
		se.boing();
		w.dust(this.cx, this.y);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 540 && this.t % 6 < 3) return;
		drawSprite(
			c,
			bitSprite(this.squish > 0 ? "sproutSquish" : "sprout"),
			this.cx,
			this.bottom,
		);
	}
}

/** じひびき：地面を はしる 低い 波（とびこえる） */
class Shock extends Entity {
	constructor(edge: number, floor: number, dir: number, speed: number) {
		super();
		this.w = 10;
		this.h = 9;
		this.x = dir > 0 ? edge : edge - this.w;
		this.y = floor - this.h;
		this.vx = dir * speed;
		this.harmful = true;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		this.x += this.vx;
		const L = w.level;
		const ahead = this.vx > 0 ? this.x + this.w : this.x;
		if (
			L.solid(Math.floor(ahead / T), Math.floor((this.y + 4) / T)) ||
			!L.standableAt(this.cx, this.bottom + 2) ||
			this.t > 300
		) {
			this.dead = true;
			w.dust(this.cx, this.bottom);
		}
		if (this.t % 6 === 0) w.dust(this.cx, this.bottom);
	}

	die(): void {}

	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			bitSprite("shock", Math.floor(this.t / 4) % 2),
			this.cx,
			this.bottom,
			this.vx < 0,
		);
	}
}

/** シオマネキングの あわ：水の 中は のぼり、水面で ただよい、外では ゆっくり プレイヤーへ */
class Bubble extends Entity {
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
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		const wy = w.waterY;
		const toP = Math.sign(w.player.cx - this.cx);
		if (wy !== null && this.cy > wy + 4) {
			// 水の 中：のぼる
			this.vy += (-0.7 - this.vy) * 0.06;
			this.vx *= 0.97;
		} else if (wy !== null && this.cy > wy - 10) {
			// 水面：うかんで プレイヤーの ほうへ
			this.vy = (wy - 7 + Math.sin(this.t * 0.1) * 1.5 - this.cy) * 0.15;
			this.vx += (toP * 0.35 - this.vx) * 0.04;
		} else {
			// 空中：ゆっくり プレイヤーの ほうへ
			this.vx += (toP * 0.55 - this.vx) * 0.02;
			this.vy += (Math.sin(this.t * 0.06) * 0.3 - this.vy) * 0.05;
		}
		const r = w.moveBody(this, true);
		if (r.wallX) this.vx = -this.vx;
		if (this.t > 330) this.die(w);
	}

	die(w: World): void {
		this.dead = true;
		for (let i = 0; i < 3; i++) w.bubble(this.cx + (i - 1) * 3, this.cy);
		w.sparkle(this.cx, this.cy, 1);
		sfx.pop();
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.t > 290 && this.t % 6 < 3) return;
		drawSprite(
			c,
			bitSprite("bubble", Math.floor(this.t / 12) % 2),
			this.cx,
			this.cy,
		);
	}
}

/**
 * フブキザルの 風に のって とぶ 雪の かたまり（立っていると 当たる・しゃがむと こえる）。
 * 床から 9〜19px の 高さを とぶ：立った プレイヤー（床から 0〜11px）には 2px 当たり、
 * しゃがんだ プレイヤー（0〜7px）とは 2px あく。ゆれるのは 絵だけ（当たりは ゆらさない）
 */
class Clump extends Entity {
	constructor(cx: number, cy: number, vx: number) {
		super();
		this.w = 10;
		this.h = 10;
		this.x = cx - 5;
		this.y = cy - 5;
		this.vx = vx;
		this.enemy = true;
		this.foe = true;
		this.inhalable = true;
		this.harmful = true;
		this.breaksOnTouch = true;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.tick();
		if (this.pulled()) return;
		this.x += this.vx;
		const ahead = this.vx > 0 ? this.x + this.w : this.x;
		if (w.level.solid(Math.floor(ahead / T), Math.floor(this.cy / T)))
			this.die(w);
		else if (this.t > 240) this.dead = true;
	}

	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#ffffff", 3);
	}

	draw(c: CanvasRenderingContext2D): void {
		drawSprite(
			c,
			bitSprite("clump", Math.floor(this.t / 6) % 2),
			this.cx,
			this.cy + Math.round(Math.sin(this.t * 0.3)),
			this.vx > 0,
		);
	}
}

/** フブキザルの つらら：天井に 出て ふるえ（予告）、落ちる。地面で 氷の かけら（すいこめる）に なる */
class BossIcicle extends Entity {
	private phase: "wait" | "grow" | "shake" | "fall" = "wait";
	private pt = 0;

	constructor(
		cx: number,
		top: number,
		private readonly wait: number,
		private readonly shakeT: number,
	) {
		super();
		this.w = 10;
		this.h = 18;
		this.x = cx - 5;
		this.y = top;
		this.foe = true;
		this.breaksOnTouch = true;
		this.points = 0;
	}

	update(w: World): void {
		this.t++;
		this.pt++;
		switch (this.phase) {
			case "wait":
				if (this.pt > this.wait) this.next("grow");
				break;
			case "grow":
				if (this.pt >= 10) {
					this.next("shake");
					se.crack();
				}
				break;
			case "shake":
				if (this.pt >= this.shakeT) {
					this.next("fall");
					this.harmful = true;
					this.enemy = true;
				}
				break;
			case "fall": {
				this.vy = Math.min(this.vy + 0.35, 6);
				this.y += this.vy;
				const L = w.level;
				const ty = Math.floor(this.bottom / T);
				if (L.solid(Math.floor(this.cx / T), ty)) {
					this.dead = true;
					w.debris(this.cx, this.bottom - 4, "#c8ecff", 5);
					se.shatter();
					w.add(new Lob("ice", this.cx, ty * T - 5, 0, 0, true));
				} else if (this.y > w.level.ph) this.dead = true;
				break;
			}
		}
	}

	private next(p: "grow" | "shake" | "fall"): void {
		this.phase = p;
		this.pt = 0;
	}

	hurt(w: World): boolean {
		if (this.phase !== "fall") return false;
		this.die(w);
		return true;
	}

	die(w: World): void {
		this.dead = true;
		w.debris(this.cx, this.cy, "#c8ecff", 5);
		se.shatter();
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.phase === "wait") return;
		const s = bitSprite("icicle");
		const dx = this.phase === "shake" ? (this.pt % 4 < 2 ? -1 : 1) : 0;
		if (this.phase === "grow") {
			// 上から のびてくる
			const k = this.pt / 10;
			const h = Math.max(1, Math.round(s.img.height * k));
			c.drawImage(
				s.img,
				0,
				s.img.height - h,
				s.img.width,
				h,
				Math.round(this.cx - s.ax),
				Math.round(this.y),
				s.img.width,
				h,
			);
			return;
		}
		drawSprite(c, s, this.cx + dx, this.y);
	}
}

/** 溶岩だまり（ヨウガンウパの 家） */
interface Pit {
	tx0: number;
	tx1: number;
	ty: number;
	x0: number;
	x1: number;
	cx: number;
	top: number;
}

/** 溶岩の 火の 柱：ぶくぶく（予告）→ 柱 */
class LavaSpout extends Entity {
	private height = 0;
	private readonly base: number;

	constructor(
		pit: Pit,
		private readonly warn: number,
	) {
		super();
		this.w = pit.x1 - pit.x0 - 12;
		this.x = pit.x0 + 6;
		this.base = pit.top;
		this.y = pit.top;
		this.h = 1;
		this.points = 0;
		this.layer = 2;
	}

	update(w: World): void {
		this.t++;
		if (this.t < this.warn) {
			if (this.t % 3 === 0) w.ember(this.x + Math.random() * this.w, this.base);
			if (this.t % 12 === 1) se.bubble();
		} else {
			if (this.t === this.warn) se.geyser();
			const target = this.t > this.warn + 46 ? 0 : 80;
			this.height +=
				Math.sign(target - this.height) *
				Math.min(8, Math.abs(target - this.height));
			if (this.t > this.warn + 46 && this.height <= 0) this.dead = true;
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
			const yy = Math.round(this.base - this.height + y);
			c.fillStyle = top ? "#ffe080" : "#e8501a";
			c.fillRect(x - 1 + wob, yy, this.w + 2, 2);
			c.fillStyle = top ? "#ffffff" : "#ffb03a";
			c.fillRect(x + 4 + wob, yy, this.w - 8, 2);
		}
	}
}

/** 見えない 当たり（はさみで たたいた ところ） */
class Zone extends Entity {
	constructor(
		x: number,
		y: number,
		w: number,
		h: number,
		private readonly life: number,
	) {
		super();
		this.x = x;
		this.y = y;
		this.w = w;
		this.h = h;
		this.harmful = true;
		this.points = 0;
	}
	update(): void {
		if (++this.t > this.life) this.dead = true;
	}
	die(): void {}
	draw(): void {}
}

// ───────────────── ポヨタケ（kinoko） ─────────────────

type KinokoState = "idle" | "hop" | "spore" | "drop" | "stuck";
type DropPhase = "squash" | "up" | "track" | "lock" | "fall";

class Kinoko extends BossBase<KinokoState> {
	private hops = 0;
	private drops = 0;
	private dp: DropPhase = "squash";
	private dt = 0;
	private shadowX = 0;
	private groundY: number;
	private readonly homeY: number;
	/** かさに のられて へこんでいる */
	private capT = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 40, 40, hp);
		this.groundY = bottom;
		this.homeY = bottom;
	}

	private get sporeT(): number {
		return this.fury ? 24 : 36;
	}

	private get squashT(): number {
		return this.fury ? 12 : 18;
	}

	private get dropSquashT(): number {
		return this.fury ? 22 : 30;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		if (this.capT > 0) this.capT--;
		switch (this.state) {
			case "sleep":
				this.sleepTick(w);
				break;
			case "roar":
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.vx = 0;
				this.face(w);
				if (this.st > (this.angry ? 30 : 48)) this.choose(w);
				break;
			case "hop":
				if (this.onGround && this.vy >= 0 && this.st >= this.squashT) {
					this.face(w);
					this.vy = -5.4;
					this.vx = this.dir * (this.fury ? 1.9 : 1.4);
					se.boing();
				} else if (this.onGround) this.vx = 0;
				break;
			case "spore":
				this.sporeTick(w);
				break;
			case "drop":
				this.dropTick(w);
				if (this.dp !== "squash") return;
				break;
			case "stuck":
				this.vx = 0;
				if (this.st > (this.fury ? 40 : 56)) this.go("idle");
				break;
			case "dying":
				this.vx = 0;
				this.dyingTick(w);
				// ドスンで 天井より 上に いる ときに たおれた：天井を ぬけて 落とす
				if (this.bottom < T * 2) {
					this.y += 6;
					return;
				}
				break;
		}
		this.vy = Math.min(this.vy + 0.3, 6);
		const was = this.onGround;
		w.moveBody(this);
		if (
			this.state === "hop" &&
			this.onGround &&
			!was &&
			this.st > this.squashT
		) {
			w.shake(8, 2);
			se.stomp();
			w.dust(this.cx - 12, this.bottom);
			w.dust(this.cx + 12, this.bottom);
			this.vx = 0;
			if (--this.hops > 0) this.st = 0;
			else this.go("idle");
		}
		if (this.state !== "dying") this.capBounce(w);
	}

	private choose(w: World): void {
		const order: KinokoState[] = this.angry
			? ["hop", "drop", "spore"]
			: ["hop", "spore", "drop", "spore"];
		const s = this.pick(w, order, (m) => m === "spore", "spore");
		this.go(s);
		if (s === "hop") this.hops = this.fury ? 3 : 2;
		if (s === "drop") {
			this.drops = 0;
			this.dp = "squash";
			this.dt = 0;
		}
	}

	private sporeTick(w: World): void {
		this.vx = 0;
		const S = this.sporeT;
		if (this.st === 1) sfx.spores();
		if (this.st === S) {
			const n = this.fury ? 4 : 3;
			for (let i = 0; i < n; i++) {
				const k = i / (n - 1) - 0.5;
				this.shoot(
					w,
					new Spore(
						this.cx + k * 20,
						this.y - 2,
						k * 2.6 + this.dir * 0.5,
						-2 - Math.random() * 0.7,
					),
				);
			}
			se.exhale();
			w.shake(6, 1);
		}
		if (this.st > S + 34) this.go("idle");
	}

	private dropTick(w: World): void {
		const p = w.player;
		this.dt++;
		switch (this.dp) {
			case "squash":
				this.vx = 0;
				if (this.dt === 1) sfx.charge();
				if (this.dt >= this.dropSquashT) {
					this.vy = -11;
					this.onGround = false;
					this.dp = "up";
					this.dt = 0;
					se.boing();
					w.dust(this.cx - 14, this.bottom);
					w.dust(this.cx + 14, this.bottom);
				}
				break;
			case "up":
				this.y += this.vy;
				if (this.bottom < T) {
					this.hide(true);
					this.dp = "track";
					this.dt = 0;
					this.shadowX = this.cx;
				}
				break;
			case "track": {
				const sp = this.fury ? 1.8 : 1.3;
				const half = this.w / 2 + T + 2;
				this.shadowX += clamp(p.cx - this.shadowX, -sp, sp);
				this.shadowX = clamp(this.shadowX, half, w.level.pw - half);
				if (this.dt >= (this.fury ? 40 : 60)) {
					this.dp = "lock";
					this.dt = 0;
					this.x = this.shadowX - this.w / 2;
					this.groundY = this.floorAt(w);
					sfx.whistle();
				}
				break;
			}
			case "lock":
				if (this.dt >= (this.fury ? 14 : 22)) {
					this.dp = "fall";
					this.dt = 0;
					this.y = -this.h;
					this.vy = 3;
					this.hide(false);
				}
				break;
			case "fall":
				this.vy = Math.min(this.vy + 0.5, 9);
				this.y += this.vy;
				if (this.bottom >= this.groundY) {
					this.y = this.groundY - this.h;
					this.vy = 0;
					this.onGround = true;
					this.landDrop(w);
				}
				break;
		}
	}

	/** 着地：じひびきと ほうし */
	private landDrop(w: World): void {
		const F = this.fury;
		w.shake(22, 4);
		se.stomp();
		se.boom();
		w.dust(this.x, this.bottom);
		w.dust(this.x + this.w, this.bottom);
		const sp = F ? 2.8 : 2.2;
		this.shoot(w, new Shock(this.x - 1, this.bottom, -1, sp));
		this.shoot(w, new Shock(this.x + this.w + 1, this.bottom, 1, sp));
		for (let i = 0; i < (F ? 2 : 1); i++) {
			const s = i % 2 === 0 ? -1 : 1;
			this.shoot(w, new Spore(this.cx + s * 10, this.y - 2, s * 0.9, -2.4));
		}
		this.drops++;
		if (F && this.drops < 2) {
			// もう 1回（ためは みじかく）
			this.dp = "squash";
			this.dt = this.dropSquashT - 14;
		} else this.go("stuck");
	}

	/** いちばん 近い 床（雲は とおりぬける） */
	private floorAt(w: World): number {
		const L = w.level;
		const c0 = Math.floor((this.x + 2) / T);
		const c1 = Math.floor((this.x + this.w - 2) / T);
		for (let ty = Math.max(1, Math.floor(this.homeY / T) - 3); ty < L.h; ty++)
			for (let tx = c0; tx <= c1; tx++) if (L.solid(tx, ty)) return ty * T;
		return this.homeY;
	}

	/** かさの 上は バネ：上から おちてきた プレイヤーを はねあげる */
	private capBounce(w: World): void {
		const p = w.player;
		if (this.hidden || p.dying || p.mode === "stone" || p.vy <= 0) return;
		if (p.x + p.w - 2 < this.x - 4 || p.x + 2 > this.x + this.w + 4) return;
		const top = this.y - 6;
		if (p.bottom < top - 2 || p.bottom > top + 13) return;
		p.y = top - p.h;
		p.vy = p.mode === "puffed" ? -FLAP * 1.5 : -BOUNCE;
		p.onGround = false;
		this.capT = 10;
		se.boing();
		w.dust(p.cx, top);
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		if (
			this.state === "drop" &&
			(this.dp === "track" || this.dp === "lock" || this.dp === "fall")
		)
			this.drawShadow(c, w);
		if (this.hidden) return;
		let pose: KinokoPose = "stand";
		let shake = false;
		let shout = false;
		switch (this.state) {
			case "hop":
				pose = this.onGround ? "squash" : "stretch";
				shake = this.onGround && this.st > 4;
				break;
			case "spore":
				if (this.st < this.sporeT) {
					pose = Math.floor(this.st / 4) % 2 ? "tiltL" : "tiltR";
				} else shout = this.st < this.sporeT + 12;
				break;
			case "drop":
				pose = this.dp === "squash" ? "squash" : "stretch";
				shake = this.dp === "squash";
				shout = this.dp === "fall";
				break;
			case "stuck":
				pose = this.st < 10 ? "squash" : "stand";
				break;
			case "roar":
			case "dying":
				shake = true;
				break;
		}
		if (this.capT > 0 && pose === "stand") pose = "squash";
		const face = this.faceOf(this.state === "stuck", shout);
		drawSprite(
			c,
			kinokoSprite(pose, face, this.angry, this.flashing),
			this.cx + this.jitter(shake),
			this.bottom + 1,
			this.dir > 0,
		);
	}

	/** おちてくる ところの かげ（止まると 赤く ちかちか） */
	private drawShadow(c: CanvasRenderingContext2D, _w: World): void {
		const gy = this.dp === "track" ? this.homeY : this.groundY;
		const near =
			this.dp === "fall" ? clamp((this.bottom + 80) / (gy + 80), 0.3, 1) : 0.4;
		const rx = Math.round(this.w * 0.5 * (0.6 + 0.4 * near));
		const lock = this.dp !== "track";
		c.fillStyle =
			lock && this.dt % 6 < 3 ? "rgba(200,30,60,0.6)" : "rgba(20,12,30,0.45)";
		for (let j = -2; j <= 2; j++) {
			const hw = Math.round(rx * Math.sqrt(1 - (j / 3) ** 2));
			c.fillRect(
				Math.round(this.shadowX - hw),
				Math.round(gy - 2 + j),
				hw * 2,
				1,
			);
		}
	}
}

// ───────────────── シオマネキング（kani） ─────────────────

type KaniState =
	| "idle"
	| "slam"
	| "charge"
	| "bubbles"
	| "beckon"
	| "upper"
	| "stun";

/** world.ts の 満ち引きと 同じ 数（低い 300 → 上がる 120 → 高い 300 → 下がる 120） */
const TIDE_LOW = 300;
const TIDE_CYCLE = 840;

class Kani extends BossBase<KaniState> {
	private ups = 0;
	private up: "walk" | "crouch" | "jump" = "walk";
	private ut = 0;
	private prevCy = 0;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 46, 20, hp);
		this.prevCy = this.cy;
	}

	private get slamT(): number {
		return this.fury ? 20 : 30;
	}

	private get chargeT(): number {
		return this.fury ? 20 : 30;
	}

	private get foamT(): number {
		return this.fury ? 16 : 24;
	}

	/** 水に つかっている */
	private wet(w: World): boolean {
		const wy = w.waterY;
		return wy !== null && wy < this.y + 4;
	}

	/** もうすぐ 満ちはじめる */
	private tideSoon(w: World): boolean {
		const f = w.level.def.flood;
		if (f?.mode !== "tide") return false;
		const k = w.roomT % TIDE_CYCLE;
		return k >= TIDE_LOW - 70 && k < TIDE_LOW + 10;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		switch (this.state) {
			case "sleep":
				this.sleepTick(w);
				break;
			case "roar":
				if (this.st % 12 === 1) sfx.clack();
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.vx *= 0.6;
				this.face(w);
				if (this.st > (this.angry ? 26 : 42)) this.choose(w);
				break;
			case "beckon":
				this.vx = 0;
				this.face(w);
				if (this.st % 26 === 1) sfx.beckon();
				if ((this.st > 30 && !this.tideSoon(w)) || this.st > 110)
					this.go("idle");
				break;
			case "slam":
				this.slamTick(w);
				break;
			case "charge":
				if (this.st === 1) this.face(w);
				if (this.st < this.chargeT) {
					this.vx = 0;
					if (this.st % 8 === 1) sfx.clack();
				} else {
					this.vx = this.dir * (this.fury ? 2.8 : 2.2);
					if (this.st % 6 === 0) w.dust(this.cx - this.dir * 14, this.bottom);
				}
				if (this.st > this.chargeT + 400) this.go("idle");
				break;
			case "stun":
				this.vx *= 0.9;
				if (this.st > (this.fury ? 40 : 56)) this.go("idle");
				break;
			case "bubbles":
				this.bubbleTick(w);
				break;
			case "upper":
				this.upperTick(w);
				break;
			case "dying":
				this.vx *= 0.8;
				this.dyingTick(w);
				break;
		}
		this.vy = Math.min(this.vy + 0.3, 6);
		const was = this.onGround;
		const r = w.moveBody(this, true);
		if (this.state === "charge" && this.st > this.chargeT && r.wallX) {
			// かべに ぶつかって 目を まわす
			w.shake(14, 3);
			se.stomp();
			this.vx = -this.dir * 1.2;
			this.vy = -2;
			this.go("stun");
		}
		if (
			this.state === "upper" &&
			this.up === "jump" &&
			this.ut > 2 &&
			this.onGround &&
			!was
		) {
			w.shake(8, 2);
			se.stomp();
			w.dust(this.cx, this.bottom);
			if (this.fury && ++this.ups < 2) {
				this.up = "walk";
				this.ut = 0;
			} else this.go("idle");
		}
		// 水面を とおった：しぶき
		const wy = w.waterY;
		if (
			wy !== null &&
			(this.prevCy - wy) * (this.cy - wy) < 0 &&
			Math.abs(this.vy) > 1.5
		) {
			se.splash();
			for (let i = -2; i <= 2; i++) w.dust(this.cx + i * 8, wy);
		}
		this.prevCy = this.cy;
	}

	private choose(w: World): void {
		const wet = this.wet(w);
		if (!wet && this.tideSoon(w)) {
			this.go("beckon");
			return;
		}
		let s: KaniState;
		if (wet)
			s = this.pick<KaniState>(
				w,
				["upper", "bubbles"],
				(m) => m === "bubbles",
				"bubbles",
			);
		else
			s = this.pick<KaniState>(
				w,
				this.angry
					? ["charge", "slam", "bubbles", "slam"]
					: ["slam", "charge", "bubbles"],
				(m) => m !== "charge",
				"slam",
			);
		this.go(s);
		if (s === "upper") {
			this.ups = 0;
			this.up = "walk";
			this.ut = 0;
		}
	}

	private slamTick(w: World): void {
		this.vx = 0;
		const SL = this.slamT;
		if (this.st === 1) {
			this.face(w);
			sfx.clack();
		}
		if (this.st === SL) {
			w.shake(10, 2);
			se.stomp();
			const fx = this.cx + this.dir * 30;
			w.dust(fx, this.bottom);
			this.shoot(w, new Zone(fx - 14, this.bottom - 16, 28, 16, 8));
			const p = w.player;
			const n = this.fury ? 3 : 2;
			for (let i = 0; i < n; i++) {
				const vx = clamp(((p.cx - fx) / 50) * (0.75 + i * 0.3), -3.2, 3.2);
				this.shoot(w, new Lob("clam", fx, this.y - 2, vx, -3.4 - i * 0.4));
			}
			se.throwRock();
		}
		if (this.st > SL + 40) this.go("idle");
	}

	private bubbleTick(w: World): void {
		this.vx = 0;
		const B = this.foamT;
		const wet = this.wet(w);
		const n = wet ? (this.fury ? 7 : 5) : this.fury ? 4 : 3;
		const gap = wet ? 12 : 14;
		if (this.st === 1) {
			this.face(w);
			sfx.foam();
		}
		const k = this.st - B;
		if (k >= 0 && k % gap === 0 && k / gap < n) {
			const mx = this.cx + this.dir * 22;
			const my = this.y + 6;
			if (wet)
				this.shoot(
					w,
					new Bubble(
						mx + (Math.random() - 0.5) * 8,
						my - 4,
						this.dir * 0.3,
						-0.6,
					),
				);
			else
				this.shoot(
					w,
					new Bubble(mx, my, this.dir * (0.9 + Math.random() * 0.4), -0.5),
				);
			se.bubble();
		}
		if (this.st > B + gap * n + 28) this.go("idle");
	}

	private upperTick(w: World): void {
		const p = w.player;
		this.ut++;
		switch (this.up) {
			case "walk": {
				const dx = p.cx - this.cx;
				this.dir = dx < 0 ? -1 : 1;
				this.vx = Math.abs(dx) < 4 ? 0 : this.dir * (this.fury ? 1.2 : 0.9);
				if (Math.abs(dx) < 6 || this.ut > 80) {
					this.up = "crouch";
					this.ut = 0;
					this.vx = 0;
					sfx.rumble();
				}
				break;
			}
			case "crouch":
				this.vx = 0;
				if (this.ut % 2 === 0)
					w.bubble(this.x + Math.random() * this.w, this.y + 2);
				if (this.ut >= (this.fury ? 24 : 34)) {
					const wy = w.waterY ?? this.y - 40;
					const rise = Math.max(36, this.bottom - (wy - 6));
					this.vy = -Math.sqrt(2 * 0.3 * rise);
					this.up = "jump";
					this.ut = 0;
					sfx.leap();
				}
				break;
			case "jump":
				this.vx = 0;
				break;
		}
	}

	draw(c: CanvasRenderingContext2D): void {
		let pose: KaniPose = "stand";
		let shake = false;
		let shout = false;
		switch (this.state) {
			case "sleep":
				pose = "crouch";
				break;
			case "roar":
				pose = "up";
				shake = true;
				shout = true;
				break;
			case "beckon":
				pose = Math.floor(this.st / 10) % 2 ? "up" : "wave";
				break;
			case "slam":
				pose =
					this.st < this.slamT
						? "up"
						: this.st < this.slamT + 14
							? "slam"
							: "stand";
				shake = this.st > this.slamT - 12 && this.st < this.slamT;
				break;
			case "charge":
				if (this.st < this.chargeT) {
					pose = "up";
					shake = true;
				} else pose = Math.floor(this.t / 3) % 2 ? "walk" : "stand";
				break;
			case "stun":
				pose = "crouch";
				break;
			case "bubbles":
				pose = "foam";
				break;
			case "upper":
				if (this.up === "walk")
					pose = Math.floor(this.t / 5) % 2 ? "walk" : "stand";
				else if (this.up === "crouch") {
					pose = "crouch";
					shake = true;
				} else pose = "up";
				break;
			case "dying":
				pose = "crouch";
				shake = true;
				break;
		}
		const face = this.faceOf(this.state === "stun", shout);
		drawSprite(
			c,
			kaniSprite(pose, face, this.angry, this.flashing),
			this.cx + this.jitter(shake),
			this.bottom + 1,
			this.dir > 0,
		);
	}
}

// ───────────────── フブキザル（fubuki） ─────────────────

type FubukiState = "idle" | "throw" | "gust" | "leap" | "slam";

class Fubuki extends BossBase<FubukiState> {
	private readonly floorY: number;
	/** 空中（とびうつり・つららおとし） */
	private air = false;
	private ax = 0;
	private tx = 0;
	private g = 0.3;
	private landT = -1;
	private thrownT = -99;
	/** 風の 強さ（0〜1）と 向き */
	private gk = 0;
	private gdir = -1;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 32, 34, hp);
		this.floorY = bottom;
	}

	private get throwTimes(): number[] {
		return this.fury ? [20, 38, 56] : [26, 52];
	}

	private get gustWarn(): number {
		return this.fury ? 28 : 40;
	}

	private get gustLen(): number {
		return this.fury ? 200 : 150;
	}

	update(w: World): void {
		this.tick();
		this.st++;
		this.gk = 0;
		switch (this.state) {
			case "sleep":
				this.sleepTick(w);
				break;
			case "roar":
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.face(w);
				if (this.st > (this.angry ? 26 : 42)) this.choose(w);
				break;
			case "throw":
				this.throwTick(w);
				break;
			case "gust":
				this.gustTick(w);
				break;
			case "leap":
				this.leapTick(w);
				break;
			case "slam":
				this.slamTick(w);
				break;
			case "dying":
				// 空中で たおれたら そのまま とんで 着地する
				this.dyingTick(w);
				break;
		}
		if (this.air) {
			this.vy += this.g;
			this.x += this.ax;
			this.y += this.vy;
			if (this.vy > 0 && this.bottom >= this.floorY) this.land(w);
		} else if (this.bottom < this.floorY) {
			// とちゅうで たおれた ときなど：床まで おちる
			this.vy = Math.min(this.vy + 0.3, 6);
			this.y = Math.min(this.y + this.vy, this.floorY - this.h);
		}
	}

	private choose(w: World): void {
		const order: FubukiState[] = this.angry
			? ["gust", "slam", "throw", "leap"]
			: ["throw", "gust", "leap", "slam"];
		const s = this.pick(w, order, (m) => m !== "leap", "throw");
		this.go(s);
		this.thrownT = -99;
		this.landT = -1;
	}

	private jump(vy: number, g: number, ax: number, tx: number): void {
		this.vy = vy;
		this.g = g;
		this.ax = ax;
		this.tx = tx;
		this.air = true;
	}

	private land(w: World): void {
		this.y = this.floorY - this.h;
		this.vy = 0;
		this.air = false;
		if (this.state === "leap") this.x = this.tx - this.w / 2;
		this.landT = this.st;
		if (this.state === "slam") {
			w.shake(26, 4);
			se.stomp();
			se.boom();
			this.dropIcicles(w);
		} else {
			w.shake(10, 2);
			se.stomp();
		}
		w.dust(this.cx - 10, this.bottom);
		w.dust(this.cx + 10, this.bottom);
	}

	private throwTick(w: World): void {
		const times = this.throwTimes;
		if (times.includes(this.st)) {
			this.face(w);
			const p = w.player;
			const rx = this.cx + this.dir * 10;
			const ry = this.y - 8;
			// プレイヤーの 足もとに 落ちる 速さ（雪玉の 重さ 0.16・床まで dy）
			const vy = -3.4 - Math.random() * 1.2;
			const dy = this.floorY - 5 - ry;
			const air = (-vy + Math.sqrt(vy * vy + 2 * 0.16 * dy)) / 0.16;
			const vx = clamp((p.cx - rx) / air, -3.4, 3.4);
			this.shoot(w, new Lob("snow", rx, ry, vx, vy));
			se.throwRock();
			this.thrownT = this.st;
		}
		if (this.st > times[times.length - 1] + 30) this.go("idle");
	}

	private gustTick(w: World): void {
		const GW = this.gustWarn;
		const GL = this.gustLen;
		if (this.st === 1) {
			this.face(w);
			this.gdir = this.dir;
			se.windWarn();
		}
		if (this.st === GW) se.gust();
		const g = this.st - GW;
		if (g >= 0 && g < GL) {
			this.gk = clamp(Math.min(g / 16, (GL - g) / 16), 0, 1);
			const every = this.fury ? 11 : 16;
			if (g >= 8 && g < GL - 16 && g % every === 0)
				this.shoot(
					w,
					new Clump(
						this.cx + this.gdir * 18,
						this.floorY - 14,
						this.gdir * (this.fury ? 3.4 : 2.8),
					),
				);
			this.blow(w);
		}
		if (this.st > GW + GL + 24) this.go("idle");
	}

	/** 風で プレイヤーを おす（しゃがむ・かべの かげ・いし・水の 中は たえる） */
	private blow(w: World): void {
		const p = w.player;
		if ((p.cx - this.cx) * this.gdir <= 0) return;
		if (p.dying || p.mode === "stone" || p.swimming) return;
		const L = w.level;
		const ty = Math.floor(p.cy / T);
		for (let k = 1; k <= 3; k++)
			if (L.solid(Math.floor((p.cx - this.gdir * k * T) / T), ty)) return;
		let f = p.onGround ? 1 : 1.3;
		if (p.ducking) f = 0.15;
		else if (p.mode === "puffed") f = 1.8;
		else if (p.gliding) f = 2.4;
		pushX(w, p, this.gdir * this.gk * f * (this.fury ? 1.25 : 1));
	}

	private leapTick(w: World): void {
		const LC = this.fury ? 12 : 16;
		if (this.st === LC) {
			const pw = w.level.pw;
			const edge = T * 4.5;
			const tx = this.cx < pw / 2 ? pw - edge : edge;
			const F = 60;
			// F フレームで 同じ 高さに もどる 山なり（高さ 約 93px：柱を こえて 天井には とどかない）
			this.jump(-0.1 * (F + 1), 0.2, (tx - this.cx) / F, tx);
			sfx.leap();
		}
		if (this.landT >= 0 && this.st > this.landT + 8) {
			this.face(w);
			this.go("idle");
		}
	}

	private slamTick(w: World): void {
		const SC = this.fury ? 12 : 18;
		if (this.st === 1) this.face(w);
		if (this.st === SC) {
			this.jump(-5.2, 0.3, 0, this.cx);
			sfx.charge();
		}
		if (this.landT >= 0 && this.st > this.landT + 50) this.go("idle");
	}

	/** 天井に つららを ならべる（1本は プレイヤーの 真上） */
	private dropIcicles(w: World): void {
		const n = this.fury ? 5 : 3;
		const pw = w.level.pw;
		const p = w.player;
		const used: number[] = [];
		const offs = [0, -56, 56, -112, 112];
		for (let i = 0; i < n; i++) {
			const x = clamp(p.cx + offs[i], T * 1.5 + 2, pw - T * 1.5 - 2);
			if (used.some((u) => Math.abs(u - x) < 20)) continue;
			used.push(x);
			this.shoot(
				w,
				new BossIcicle(x, this.ceilAt(w, x), i * 5, this.fury ? 30 : 40),
			);
		}
	}

	/** その 列の 天井の 下はし（上から 見て はじめて あく マス） */
	private ceilAt(w: World, x: number): number {
		const L = w.level;
		const tx = Math.floor(x / T);
		for (let ty = 0; ty < L.h; ty++) if (!L.solid(tx, ty)) return ty * T;
		return 0;
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		this.drawGust(c, w);
		let pose: FubukiPose = "stand";
		let shake = false;
		let shout = false;
		switch (this.state) {
			case "roar":
				pose = "raise";
				shake = true;
				break;
			case "throw":
				pose = this.st - this.thrownT < 8 ? "throw" : "hold";
				break;
			case "gust": {
				const g = this.st - this.gustWarn;
				if (g < 0) {
					pose = "raise";
					shake = g > -12;
				} else if (g < this.gustLen) {
					pose = Math.floor(this.st / 5) % 2 ? "fan1" : "fan2";
					shout = true;
				}
				break;
			}
			case "leap":
			case "slam":
				if (this.air) pose = "leap";
				else if (this.landT < 0 || this.st - this.landT < 10) {
					pose = "crouch";
					shake = this.landT < 0;
				}
				break;
			case "dying":
				pose = "crouch";
				shake = true;
				break;
		}
		const face = this.faceOf(false, shout);
		drawSprite(
			c,
			fubukiSprite(pose, face, this.angry, this.flashing),
			this.cx + this.jitter(shake),
			this.bottom + 1,
			this.dir > 0,
		);
	}

	/** 風の すじ（予告は うすく、ふいている あいだは こく） */
	private drawGust(c: CanvasRenderingContext2D, w: World): void {
		if (this.state !== "gust") return;
		const warn = this.st < this.gustWarn;
		const k = warn ? 0.35 : this.gk;
		if (k <= 0) return;
		const n = warn ? 6 : 18;
		const span = w.level.pw;
		for (let i = 0; i < n; i++) {
			const speed = warn ? 3 : 6 + (i % 3) * 1.5;
			const d = (i * 53 + this.st * speed) % span;
			const x = this.cx + this.gdir * (14 + d);
			const y = this.floorY - 4 - ((i * 37) % 120);
			c.fillStyle = `rgba(255,255,255,${(0.75 * k).toFixed(2)})`;
			c.fillRect(Math.round(this.gdir > 0 ? x : x - 8), Math.round(y), 8, 1);
		}
	}
}

// ───────────────── ヨウガンウパ（magma） ─────────────────

type MagmaState =
	| "idle"
	| "spit"
	| "crouch"
	| "air"
	| "dive"
	| "under"
	| "burst"
	| "crawl"
	| "stuck";
type MagmaMove = "spit" | "arc" | "dive" | "hop";

/** 溶岩だまりに いるとき、溶岩の 面より 下に しずめる 深さ */
const SUB = 12;

class Magma extends BossBase<MagmaState> {
	private pits: Pit[] | null = null;
	/** いま 入っている 溶岩だまり（地面の 上・空中なら null） */
	private pit: Pit | null = null;
	private readonly home: number;
	/** ちぢんだ あとの とびかた */
	private plan: "arc" | "hop" | "enter" = "arc";
	private quick = false;
	private chain = 0;
	private fly: {
		vx: number;
		g: number;
		end: number;
		tx: number;
		pit: Pit | null;
		drip: boolean;
	} | null = null;

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 40, 30, hp);
		this.home = bottom;
		// 溶岩の 中に かくれて はじまる（溶岩だまりは さいしょの update で さがす）
		this.y = bottom + 8;
		this.hide(true);
	}

	private init(w: World): void {
		const L = w.level;
		const ty = Math.floor(this.home / T);
		const pits: Pit[] = [];
		let tx = 0;
		while (tx < L.w) {
			if (L.get(tx, ty) !== TILE.LAVA) {
				tx++;
				continue;
			}
			const a = tx;
			while (tx < L.w && L.get(tx, ty) === TILE.LAVA) tx++;
			const x0 = a * T;
			const x1 = tx * T;
			pits.push({
				tx0: a,
				tx1: tx - 1,
				ty,
				x0,
				x1,
				cx: (x0 + x1) / 2,
				top: ty * T,
			});
		}
		this.pits = pits.filter((p) => p.x1 - p.x0 >= this.w);
		const here = this.nearestPit(this.cx, true);
		if (here) {
			this.pit = here;
			this.x = here.cx - this.w / 2;
			this.y = here.top + 8;
		} else {
			// K の 下に 溶岩だまりが ない 部屋：地面の 上から はじめる
			this.y = this.home - this.h;
			this.hide(false);
		}
	}

	/** こおりで かたまって いない */
	private free(p: Pit, w: World): boolean {
		for (let tx = p.tx0; tx <= p.tx1; tx++)
			if (w.level.get(tx, p.ty) !== TILE.LAVA) return false;
		return true;
	}

	private nearestPit(
		x: number,
		open: boolean,
		except?: Pit | null,
		w?: World,
	): Pit | null {
		let best: Pit | null = null;
		for (const p of this.pits ?? []) {
			if (p === except || (open && w && !this.free(p, w))) continue;
			if (!best || Math.abs(p.cx - x) < Math.abs(best.cx - x)) best = p;
		}
		return best;
	}

	private surfY(p: Pit): number {
		return p.top + SUB - this.h;
	}

	update(w: World): void {
		if (!this.pits) this.init(w);
		this.tick();
		this.st++;
		const pit = this.pit;
		// 入っている 溶岩だまりが こおりで ふさがれた → とじこめられて 目を まわす
		if (
			pit &&
			!this.free(pit, w) &&
			this.state !== "stuck" &&
			this.state !== "dying" &&
			this.state !== "sleep" &&
			this.state !== "roar"
		)
			this.getStuck(w, pit);
		switch (this.state) {
			case "sleep":
				if (pit && this.st % 20 === 0)
					w.ember(pit.x0 + 4 + Math.random() * (pit.x1 - pit.x0 - 8), pit.top);
				this.sleepTick(w);
				break;
			case "roar":
				if (this.st === 1) {
					this.hide(false);
					se.lava();
				}
				if (pit && this.st <= 24) {
					const k = this.st / 24;
					this.y = pit.top + 8 + (this.surfY(pit) - pit.top - 8) * k;
					if (this.st % 3 === 0) this.splash(w, pit, 1);
				} else if (!pit) this.walk(w, 0);
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.face(w);
				if (!pit) this.walk(w, 0);
				if (this.st > (this.angry ? 24 : 38)) this.choose(w);
				break;
			case "spit":
				this.spitTick(w);
				if (!pit) this.walk(w, 0);
				break;
			case "crouch":
				this.crouchTick(w);
				if (!pit) this.walk(w, 0);
				break;
			case "air":
				if (this.airStep(w)) {
					if (this.pit) {
						if (this.chain > 0) {
							this.chain--;
							this.quick = true;
							this.plan = "arc";
							this.go("crouch");
						} else this.go("idle");
					} else this.go("crawl");
				}
				break;
			case "dive":
				if (!pit) {
					this.go("idle");
					break;
				}
				if (this.st === 1) {
					se.lava();
					this.splash(w, pit, 4);
				}
				this.y += 1.8;
				if (this.y >= pit.top + 6) {
					this.hide(true);
					this.go("under");
				}
				break;
			case "under":
				if (this.st >= (this.fury ? 20 : 30)) this.surface(w);
				break;
			case "burst":
				this.burstTick(w);
				break;
			case "crawl":
				this.crawlTick(w);
				break;
			case "stuck":
				this.stuckTick(w);
				break;
			case "dying":
				if (this.fly) this.airStep(w);
				else if (!pit) this.walk(w, 0);
				this.dyingTick(w);
				break;
		}
	}

	private choose(w: World): void {
		this.quick = false;
		this.chain = 0;
		if (!this.pit) {
			// 地面の 上：溶岩へ もどる（もどれる ところが なければ 火を ふいて あるく）
			if (this.nearestPit(this.cx, true, null, w)) {
				this.plan = "enter";
				this.go("crouch");
			} else
				this.go(this.ammo(w) === 0 || Math.random() < 0.5 ? "spit" : "crawl");
			return;
		}
		const order: MagmaMove[] = this.angry
			? ["spit", "arc", "dive", "spit", "hop"]
			: ["spit", "arc", "dive", "hop"];
		let m = this.pick(w, order, (k) => k !== "hop", "spit");
		if (m === "arc" && !this.nearestPit(this.cx, true, this.pit, w)) m = "dive";
		if (m === "hop" && this.landSpot(w) === null) m = "spit";
		if (m === "spit") this.go("spit");
		else if (m === "dive") this.go("dive");
		else {
			this.plan = m;
			this.go("crouch");
			if (m === "arc") this.chain = this.fury ? 1 : 0;
		}
	}

	private spitTick(w: World): void {
		const SP = this.fury ? 22 : 30;
		if (this.st === 1) {
			this.face(w);
			sfx.hiss();
		}
		if (this.st === SP) {
			const p = w.player;
			const n = this.fury ? 5 : 3;
			const mx = this.cx + this.dir * 16;
			const my = this.y + 8;
			const base = clamp(Math.abs(p.cx - mx) / 48, 0.8, 3);
			for (let i = 0; i < n; i++) {
				const s = base + (i - (n - 1) / 2) * 0.55;
				this.shoot(
					w,
					new Lob(
						"fire",
						mx,
						my,
						this.dir * Math.max(0.4, s),
						-3.4 - (i % 2) * 0.5,
					),
				);
			}
			se.fire();
			w.shake(6, 1);
		}
		if (this.st > SP + 28) this.go("idle");
	}

	private crouchTick(w: World): void {
		const CT = this.quick ? 10 : this.fury ? 16 : 24;
		if (this.st === 1) sfx.rumble();
		if (this.st % 3 === 0)
			w.ember(
				this.x + Math.random() * this.w,
				(this.pit?.top ?? this.bottom) - 2,
			);
		if (this.st < CT) return;
		const cur = this.pit;
		if (this.plan === "arc") {
			const to = this.nearestPit(this.cx, true, cur, w);
			if (to) this.leap(w, to.cx, to, 56, 0.26, true);
			else this.go("spit");
		} else if (this.plan === "hop") {
			const tx = this.landSpot(w);
			if (tx !== null) this.leap(w, tx, null, 36, 0.3, false);
			else this.go("spit");
		} else {
			const to = this.nearestPit(this.cx, true, null, w);
			if (to) this.leap(w, to.cx, to, 40, 0.3, false);
			else this.go("crawl");
		}
	}

	/** F フレームで (tx, 着地の 高さ) へ とぶ */
	private leap(
		w: World,
		tx: number,
		to: Pit | null,
		F: number,
		g: number,
		drip: boolean,
	): void {
		const from = this.pit;
		const end = to ? to.top + SUB : this.home;
		const dy = end - this.bottom;
		this.vy = (dy - (g * F * (F + 1)) / 2) / F;
		this.fly = { vx: (tx - this.cx) / F, g, end, tx, pit: to, drip };
		this.pit = null;
		this.hide(false);
		this.go("air");
		if (from) {
			se.geyser();
			this.splash(w, from, 5);
			w.shake(8, 2);
		} else sfx.leap();
	}

	/** 空中を 1フレーム すすめる。着いたら true */
	private airStep(w: World): boolean {
		const f = this.fly;
		if (!f) return true;
		this.vy += f.g;
		this.x += f.vx;
		this.y += this.vy;
		if (f.drip && this.st % 12 === 6)
			this.shoot(
				w,
				new Lob(
					"blob",
					this.cx + (Math.random() - 0.5) * 16,
					this.bottom - 4,
					f.vx * 0.25 + (Math.random() - 0.5) * 0.6,
					0.6,
				),
			);
		if (this.vy <= 0 || this.bottom < f.end) return false;
		this.y = f.end - this.h;
		this.x = f.tx - this.w / 2;
		this.vy = 0;
		this.vx = 0;
		this.pit = f.pit;
		this.fly = null;
		if (this.pit) {
			se.lava();
			this.splash(w, this.pit, 6);
			w.shake(10, 2);
		} else {
			se.stomp();
			w.shake(8, 2);
			w.dust(this.cx - 10, this.bottom);
			w.dust(this.cx + 10, this.bottom);
		}
		return true;
	}

	/** もぐった あと：プレイヤーに 近い 溶岩だまりで ぶくぶく（予告） */
	private surface(w: World): void {
		const to = this.nearestPit(w.player.cx, true, null, w) ?? this.pit;
		if (to) {
			this.pit = to;
			this.x = to.cx - this.w / 2;
			this.y = to.top + 8;
		}
		this.go("burst");
		const warn = this.fury ? 30 : 44;
		if (this.fury && this.pits)
			for (const o of this.pits)
				if (o !== to && this.free(o, w)) {
					this.shoot(w, new LavaSpout(o, warn));
					break;
				}
	}

	private burstTick(w: World): void {
		const BT = this.fury ? 30 : 44;
		const pit = this.pit;
		if (!pit) {
			this.go("idle");
			return;
		}
		if (this.st < BT) {
			if (this.st === 1) w.shake(10, 1);
			if (this.st % 12 === 1) se.bubble();
			if (this.st % 3 === 0) this.splash(w, pit, 1);
			if (this.st % 6 === 0)
				w.steam(pit.x0 + 6 + Math.random() * (pit.x1 - pit.x0 - 12), pit.top);
			return;
		}
		if (this.st === BT) {
			this.hide(false);
			this.y = this.surfY(pit);
			this.vy = -7.4;
			se.geyser();
			w.shake(12, 3);
			const sides = this.fury ? [-1, 1, -1, 1] : [-1, 1];
			sides.forEach((s, i) => {
				this.shoot(
					w,
					new Lob(
						"blob",
						this.cx + s * 12,
						pit.top - 6,
						s * (1.1 + i * 0.35 + Math.random() * 0.4),
						-3.2 - Math.random(),
					),
				);
			});
			return;
		}
		this.vy += 0.3;
		this.y += this.vy;
		if (this.vy > 0 && this.y >= this.surfY(pit)) {
			this.y = this.surfY(pit);
			this.vy = 0;
			se.lava();
			this.splash(w, pit, 4);
			this.go("idle");
		}
	}

	/** 地面を あるく（溶岩・かべの 手前で 止まる） */
	private crawlTick(w: World): void {
		const sp = this.fury ? 0.95 : 0.7;
		if (this.st % 30 === 1) this.face(w);
		const L = w.level;
		const ahead = this.dir > 0 ? this.x + this.w + 2 : this.x - 2;
		const tx = Math.floor(ahead / T);
		const ok =
			L.solid(tx, Math.floor((this.bottom + 2) / T)) &&
			!L.solid(tx, Math.floor((this.bottom - 4) / T));
		this.walk(w, ok ? this.dir * sp : 0);
		if (this.st % 16 === 0 && ok) w.dust(this.cx - this.dir * 12, this.bottom);
		if (this.st > (this.fury ? 70 : 90)) {
			if (this.nearestPit(this.cx, true, null, w)) {
				this.plan = "enter";
				this.quick = false;
				this.go("crouch");
			} else this.go("spit");
		}
	}

	private walk(w: World, vx: number): void {
		this.vx = vx;
		this.vy = Math.min(this.vy + 0.3, 6);
		w.moveBody(this);
	}

	/** 溶岩だまりの となりの 地面（プレイヤーの がわを 先に 見る） */
	private landSpot(w: World): number | null {
		const pit = this.pit;
		if (!pit) return null;
		const sides = w.player.cx < pit.cx ? [-1, 1] : [1, -1];
		for (const s of sides) {
			const cx = s > 0 ? pit.x1 + this.w / 2 + 6 : pit.x0 - this.w / 2 - 6;
			if (this.groundOk(w, cx)) return cx;
		}
		return null;
	}

	private groundOk(w: World, cx: number): boolean {
		const L = w.level;
		const ty = Math.floor(this.home / T);
		for (
			let tx = Math.floor((cx - this.w / 2) / T);
			tx <= Math.floor((cx + this.w / 2 - 1) / T);
			tx++
		)
			if (!L.solid(tx, ty) || L.solid(tx, ty - 1) || L.solid(tx, ty - 2))
				return false;
		return true;
	}

	private getStuck(w: World, pit: Pit): void {
		this.hide(false);
		this.fly = null;
		this.vy = 0;
		this.x = pit.cx - this.w / 2;
		this.y = this.surfY(pit);
		this.go("stuck");
		se.freeze();
		w.shake(10, 2);
	}

	/** とじこめられて 目を まわす → しばらくで とかして 出る（とける 前に 湯気と 音） */
	private stuckTick(w: World): void {
		const pit = this.pit;
		const ST = 110;
		if (!pit) {
			this.go("idle");
			return;
		}
		if (this.st > ST - 36 && this.st % 4 === 0)
			w.steam(pit.x0 + Math.random() * (pit.x1 - pit.x0), pit.top);
		if (this.st === ST - 36) sfx.rumble();
		if (this.st < ST) return;
		const L = w.level;
		for (let tx = pit.tx0; tx <= pit.tx1; tx++)
			if (L.get(tx, pit.ty) === TILE.COOLED) L.set(tx, pit.ty, TILE.LAVA);
		se.lava();
		w.shake(16, 3);
		this.splash(w, pit, 6);
		this.go("idle");
	}

	private splash(w: World, pit: Pit, n: number): void {
		for (let i = 0; i < n; i++)
			w.ember(pit.x0 + 4 + Math.random() * (pit.x1 - pit.x0 - 8), pit.top - 2);
	}

	draw(c: CanvasRenderingContext2D): void {
		if (this.hidden) return;
		let pose: MagmaPose = "stand";
		let shake = false;
		let shout = false;
		switch (this.state) {
			case "roar":
				pose = "open";
				shake = true;
				break;
			case "spit": {
				const SP = this.fury ? 22 : 30;
				if (this.st < SP) {
					pose = "puff";
					shake = this.st > SP - 10;
				} else if (this.st < SP + 12) pose = "open";
				break;
			}
			case "crouch":
				pose = "crouch";
				shake = true;
				break;
			case "air":
				pose = "leap";
				break;
			case "burst":
				pose = "leap";
				shout = true;
				break;
			case "crawl":
				pose = Math.floor(this.t / 8) % 2 ? "walk1" : "walk2";
				break;
			case "dive":
				pose = "crouch";
				break;
			case "dying":
				shake = true;
				break;
		}
		const face = this.faceOf(this.state === "stuck", shout);
		const s = magmaSprite(pose, face, this.angry, this.flashing);
		const x = this.cx + this.jitter(shake);
		// 溶岩だまりの 上に いる ときは 溶岩の 面より 下を かくす
		const pit = this.pitUnder();
		if (pit && this.bottom > pit.top) {
			c.save();
			c.beginPath();
			c.rect(
				this.x - 60,
				this.y - 80,
				this.w + 120,
				pit.top + 1 - (this.y - 80),
			);
			c.clip();
			drawSprite(c, s, x, this.bottom + 1, this.dir > 0);
			c.restore();
			// 溶岩の わ
			c.fillStyle = "#ffe080";
			const t = Math.floor(this.t / 6) % 2;
			for (let i = 0; i < 5; i++)
				c.fillRect(Math.round(this.x - 4 + i * 11 + t * 3), pit.top - 1, 3, 1);
			return;
		}
		drawSprite(c, s, x, this.bottom + 1, this.dir > 0);
	}

	private pitUnder(): Pit | null {
		if (this.pit) return this.pit;
		for (const p of this.pits ?? [])
			if (this.cx > p.x0 && this.cx < p.x1) return p;
		return null;
	}
}

// ───────────────── ゴロンガ（goronga）：もとの ボスの まま ─────────────────

type GorongaState = "idle" | "hop" | "throw" | "charge" | "dizzy";

class Goronga extends BossBase<GorongaState> {
	private hops = 0;
	private last: GorongaState = "idle";

	constructor(cx: number, bottom: number, hp: number) {
		super(cx, bottom, 40, 36, hp);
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
				if (p.cx > this.x - 170 || this.st > 90) this.wake(w);
				break;
			case "roar":
				if (this.st > ROAR_T) this.go("idle");
				break;
			case "idle":
				this.vx = 0;
				face();
				if (this.st > (this.angry ? 26 : 44)) {
					const choices = (["hop", "throw", "charge"] as GorongaState[]).filter(
						(s) => s !== this.last,
					);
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
					const vx = clamp((p.cx - rx) / 48, -3.2, 3.2);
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
				this.dyingTick(w);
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

	draw(c: CanvasRenderingContext2D): void {
		const face: BossFace =
			this.state === "dizzy" || this.state === "dying"
				? "dizzy"
				: this.angry || this.state === "charge"
					? "angry"
					: "normal";
		let dx = 0;
		if (
			(this.state === "charge" && this.st < 36) ||
			this.state === "roar" ||
			this.state === "dying"
		)
			dx = this.st % 4 < 2 ? -1 : 1;
		const s: Sprite = bossSprite(face, this.flashing);
		drawSprite(c, s, this.cx + dx, this.bottom + 2, this.dir > 0);
	}
}

// ───────────────── 出す・部屋 ─────────────────

/** ボスを 出す（K の 場所の 足もと） */
export const spawnBoss = (
	kind: BossKind,
	cx: number,
	bottom: number,
	hp: number,
): BossBase => {
	switch (kind) {
		case "kinoko":
			return new Kinoko(cx, bottom, hp);
		case "kani":
			return new Kani(cx, bottom, hp);
		case "fubuki":
			return new Fubuki(cx, bottom, hp);
		case "magma":
			return new Magma(cx, bottom, hp);
		case "goronga":
			return new Goronga(cx, bottom, hp);
	}
};

const row = (inner: string): string => `X${inner}X`;
const rep = (s: string, n: number): string[] => Array<string>(n).fill(s);

/**
 * ボスの 部屋（どれも 14行。床は 下の 2行、左右と 天井は 石）。
 * ボスを たおすと ゴールの 星が 部屋の まんなかの 床の 上に 出る（world.ts の bossDefeated）ので、
 * まんなかの 列の 床は かならず 立てる 地面に する
 */
export const BOSS_ROOM: Record<BossKind, RoomDef> = {
	// ポヨタケ：かべぎわの 床に バネキノコ（じひびき・ドスンを 高く とんで よける）。雲の 足場 2つ
	kinoko: {
		sky: "day",
		theme: "meadow",
		boss: true,
		rows: [
			"X".repeat(26),
			...rep(row(".".repeat(24)), 7),
			row("...====..........====..."),
			...rep(row(".".repeat(24)), 2),
			row("..P.................K..."),
			row("#M####################M#"),
			"X".repeat(26),
		],
	},
	// シオマネキング：しおが 満ちると 6行目まで 水（床から 6マス）。いかだ 2つで 水の 上に いられる
	kani: {
		sky: "sea",
		theme: "beach",
		boss: true,
		flood: { kind: "water", mode: "tide", low: 12, high: 6 },
		rows: [
			"X".repeat(26),
			...rep(row(".".repeat(24)), 10),
			row("..P...._.......K..._...."),
			row("#".repeat(24)),
			"X".repeat(26),
		],
	},
	// フブキザル：天井が ひくく（つららが 見える）、柱が 2本（おおかぜの かげ）
	fubuki: {
		sky: "snow",
		theme: "snow",
		boss: true,
		rows: [
			...rep("X".repeat(28), 3),
			...rep(row(".".repeat(26)), 7),
			row(".......X..........X......."),
			row("..P....X..........X...K..."),
			row("#".repeat(26)),
			"X".repeat(28),
		],
	},
	// ヨウガンウパ：溶岩だまり 2つ（1マスの 深さ。下は 石なので 落ちない。溶岩は いたくて はねるだけ）。
	// まんなかに 雲の 足場
	magma: {
		sky: "volcano",
		theme: "volcano",
		boss: true,
		rows: [
			"X".repeat(28),
			...rep(row(".".repeat(26)), 7),
			row("..........======.........."),
			...rep(row(".".repeat(26)), 2),
			row("..P................K......"),
			row("#####LLL##########LLL#####"),
			"X".repeat(28),
		],
	},
	// ゴロンガ：もとの いせきの ボス部屋 そのまま
	goronga: {
		sky: "ruins",
		theme: "ruins",
		boss: true,
		rows: [
			"X".repeat(24),
			...rep(row(".".repeat(22)), 7),
			"X...===...........===..X",
			...rep(row(".".repeat(22)), 2),
			"X..P..............K....X",
			...rep("X".repeat(24), 2),
		],
	},
};
