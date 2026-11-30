// 遊んでいる あいだの 世界：ステージ・部屋（地図）・プレイヤー・もの・しかけ・粒・カメラ・HUD。
//
// しかけの 進め方（部屋ごと。roomT は 部屋に 入ってからの フレーム）：
// - 満ち引き（flood tide）：低い 300 → 上がる 120 → 高い 300 → 下がる 120 フレームを くりかえす。
// - せまる 溶岩（flood rise）：trigger の 行より 上に 来たら 上がりはじめる。
// - 強風（wind）：しずか → 予告（雪の すじと 音） → 強風。風上 3マス 以内に かべが あれば 風よけ。
// - リズム ブロック：150 フレームごとに 1 と 2 が 入れかわる（45 フレーム前から カチカチ）。
// - 鉄の とびら：スイッチを たたくと 600 フレーム ひらく。
// - くずれる 岩：乗ると 34 フレームで 落ち、300 フレームで もどる。
// 出てきた ブロックに うまった ときは 上へ おしだす。

import { bgm } from "../shared/audio";
import type { Input } from "../shared/input";
import { drawSprite } from "../shared/pixel";
import {
	abilityIcon,
	drawBackground,
	items,
	pomSprite,
	TILE,
	tileImg,
} from "./art";
import { BossBase } from "./bosses";
import {
	ABILITY_COLOR,
	type Ability,
	H,
	MAX_HP,
	START_LIVES,
	T,
	W,
} from "./consts";
import {
	AbilityStar,
	Apple,
	type Box,
	Door,
	ENEMY_OF,
	type Entity,
	FallingTile,
	Flag,
	Geyser,
	GoalStar,
	Icicle,
	Lift,
	OneUp,
	overlap,
	Raft,
	Seed,
	StarBit,
	Switch,
} from "./entities";
import { drawWisp, Nox, Wisp } from "./giants";
import { Helper } from "./helper";
import { Level, type Spawn } from "./level";
import { BGM, BOSS_BGM } from "./music";
import { Player } from "./player";
import {
	KenshiAlly,
	midDrop,
	midFlees,
	Peek,
	spawnAnyBoss,
	spawnMid,
} from "./rivals";
import { se } from "./sound";
import { type StageDef, seedKeys } from "./stages";
import { text } from "./text";

interface Body {
	x: number;
	y: number;
	w: number;
	h: number;
	vx: number;
	vy: number;
	onGround: boolean;
	ride: Entity | null;
}

interface Particle {
	kind:
		| "poof"
		| "sparkle"
		| "debris"
		| "dust"
		| "wind"
		| "bubble"
		| "ember"
		| "steam"
		| "streak";
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	max: number;
	color?: string;
	tx?: number;
	ty?: number;
}

interface Popup {
	text: string;
	x: number;
	y: number;
	t: number;
}

interface Banner {
	title: string;
	sub: string;
	color: string;
	t: number;
	life: number;
}

interface Slot {
	s: Spawn;
	x: number;
	bottom: number;
	alive: Entity | null;
	ready: boolean;
}

const TIDE = { low: 300, rise: 120, high: 300, fall: 120 };
const TIDE_P = TIDE.low + TIDE.rise + TIDE.high + TIDE.fall;
const RHYTHM_P = 150;
const GATE_T = 600;
const CRUMBLE_T = 34;
const REGROW_T = 300;

const smooth = (k: number): number => k * k * (3 - 2 * k);

/** 黒い 光に とりつかれた 敵の わりあい（％）。ボスから にげた 光が エリアを すすむ ほど ひろがる */
const HAUNT = [0, 12, 20, 28, 36];

export class World {
	room = 0;
	level: Level;
	readonly player = new Player();
	/** なかま（ヘルパー）。いないときは null */
	helper: Helper | null = null;
	entities: Entity[] = [];
	private platforms: Entity[] = [];
	private particles: Particle[] = [];
	private popups: Popup[] = [];
	private slots: Slot[] = [];
	camX = 0;
	camY = 0;
	private cx = 0;
	private cy = 0;
	private shakeT = 0;
	private shakeA = 0;
	private freezeT = 0;
	private flashT = 0;
	private banner: Banner | null = null;
	t = 0;
	/** 部屋に 入ってからの フレーム（しかけの 拍子） */
	roomT = 0;
	score = 0;
	/** 遊んだ 時間（フレーム） */
	time = 0;
	lives = START_LIVES;
	private checkpoint: { room: number; x: number; bottom: number } | null = null;
	private fade = 0;
	private fadeDir = 0;
	private fadeThen: (() => void) | null = null;
	private missT = 0;
	result: "play" | "clear" | "over" = "play";
	clearT = 0;
	boss: BossLike | null = null;
	/** 中ボスの たたかいで 画面を とめる はば（px）。とまっていない ときは null */
	lock: { x0: number; x1: number } | null = null;
	private midBoss: Entity | null = null;
	/** たおした 中ボス（"部屋:列"） */
	private midsDone = new Set<string>();
	/** 黒幕との たたかいに 剣士が かけつけた */
	private allyCame = false;
	/** 本気に なった ときの 赤い 光の のこり */
	private rageT = 0;
	/** カゲポムが のぞいた 部屋 */
	private peeked = new Set<number>();
	/** いま 重なっている 扉（毎フレーム 作り直す） */
	nearDoor: Door | null = null;
	/** この プレイで とった たね */
	readonly gotSeeds = new Set<string>();
	/** 1UP など 1回きりの もの */
	private taken = new Set<string>();
	readonly seedTotal: number;

	// しかけの 状態
	/** 水面・溶岩の 面（px）。ない 部屋は null */
	floodY: number | null = null;
	private riseOn = false;
	windDir = 0;
	windK = 0;
	windWarn = false;
	private gateT = 0;
	private crumbles = new Map<number, number>();
	private regrow: { tx: number; ty: number; t: number }[] = [];

	constructor(
		readonly stage: StageDef,
		/** 前に とって セーブした たね */
		private readonly savedSeeds: ReadonlySet<string> = new Set(),
		/** 前の ステージから 持ちこす 能力と なかま */
		carry?: Carry,
	) {
		this.seedTotal = seedKeys(this.stage).length;
		this.level = new Level(this.stage.rooms[0]);
		if (carry) this.player.ability = carry.ability;
		this.load(0);
		if (carry?.helper) {
			const p = this.player;
			const h = new Helper(p.cx - 18, p.bottom, carry.helper, 1);
			this.helper = h;
			this.add(h);
		}
	}

	/** ステージを でるときの 能力と なかま（つぎの ステージへ 持ちこす） */
	carryOut(): Carry {
		const h = this.helper;
		return {
			ability: this.player.ability,
			helper: h && !h.dead ? h.ability : null,
		};
	}

	get missing(): boolean {
		return this.missT > 0;
	}

	get waterY(): number | null {
		return this.level.def.flood?.kind === "water" ? this.floodY : null;
	}

	get lavaY(): number | null {
		return this.level.def.flood?.kind === "lava" ? this.floodY : null;
	}

	/** とびらが ひらいている のこり（0〜1） */
	get gateLeft(): number {
		return this.gateT / GATE_T;
	}

	get rhythmWarn(): boolean {
		return this.level.hasRhythm && this.roomT % RHYTHM_P >= RHYTHM_P - 45;
	}

	/** これまでに 集めた たねの 数（前の セーブも 入れる） */
	get seedCount(): number {
		return new Set([...this.savedSeeds, ...this.gotSeeds]).size;
	}

	// ───────── 部屋 ─────────

	private load(room: number, at?: { x: number; bottom: number }): void {
		this.room = room;
		const def = this.stage.rooms[room];
		this.level = new Level(def);
		this.entities = [];
		this.platforms = [];
		this.particles = [];
		this.popups = [];
		this.slots = [];
		this.boss = null;
		this.lock = null;
		this.rageT = 0;
		this.midBoss = null;
		this.roomT = 0;
		this.gateT = 0;
		this.crumbles.clear();
		this.regrow = [];
		this.riseOn = false;
		this.floodY = def.flood ? def.flood.low * T : null;
		const p = this.player;
		let gift = 0;
		for (const s of this.level.spawns) {
			const x = s.tx * T + T / 2;
			const bottom = (s.ty + 1) * T;
			const key = `${room}:${s.tx}:${s.ty}`;
			switch (s.ch) {
				case "P":
					if (!at) p.placeAt(x, bottom);
					break;
				case "o":
					this.add(new StarBit(x, s.ty * T + 8));
					break;
				case "a":
					this.add(new Apple(x, bottom));
					break;
				case "u":
					if (!this.taken.has(key)) this.add(new OneUp(x, s.ty * T + 8, key));
					break;
				case "S":
					if (!this.gotSeeds.has(key))
						this.add(new Seed(x, s.ty * T + 8, key, this.savedSeeds.has(key)));
					break;
				case "D":
					this.add(new Door(x, bottom));
					break;
				case "G":
					this.add(new GoalStar(x, s.ty * T + 8, false));
					break;
				case "F": {
					const cp = this.checkpoint;
					this.add(new Flag(x, bottom, !!cp && cp.room === room && cp.x >= x));
					break;
				}
				case "K":
					this.boss = spawnAnyBoss(
						def.bossKind ?? this.stage.boss ?? "goronga",
						x,
						bottom,
						def.bossHp ?? this.stage.bossHp ?? 24,
						def.possessed,
					);
					this.add(this.boss);
					break;
				case "*": {
					const ab = def.gifts?.[gift++];
					if (ab) this.add(new AbilityStar(x, s.ty * T + 8, ab, 0, true));
					break;
				}
				case "Q":
					this.add(new Switch(x, bottom));
					break;
				case "Y":
					this.add(new Geyser(x, bottom));
					break;
				case "y":
					this.add(new Icicle(x, s.ty * T));
					break;
				case "_":
					this.add(new Raft(x, bottom, this.level));
					break;
				case "m":
					this.add(new Lift(s.tx, s.ty, this.level, false));
					break;
				case "l":
					this.add(new Lift(s.tx, s.ty, this.level, true));
					break;
				default:
					if (ENEMY_OF[s.ch])
						this.slots.push({ s, x, bottom, alive: null, ready: true });
			}
		}
		if (at) p.placeAt(at.x, at.bottom);
		// なかまも いっしょに つれていく
		const h = this.helper;
		if (h && !h.dead) {
			h.placeAt(p.cx, p.bottom);
			this.add(h);
		}
		this.updateCamera(true);
		bgm(def.boss ? BOSS_BGM : BGM[this.stage.bgm]);
	}

	setCheckpoint(x: number, bottom: number): void {
		this.checkpoint = { room: this.room, x, bottom };
	}

	private transition(then: () => void): void {
		if (this.fadeDir !== 0) return;
		this.fadeDir = 1;
		this.fadeThen = then;
	}

	private enterDoor(): void {
		se.door();
		bgm(null);
		this.transition(() => {
			this.load(this.room + 1);
			this.checkpoint = {
				room: this.room,
				x: this.player.cx,
				bottom: this.player.bottom,
			};
		});
	}

	// ───────── 進める ─────────

	update(input: Input): void {
		this.t++;
		if (this.fadeDir !== 0) {
			this.fade += this.fadeDir * 0.07;
			if (this.fadeDir > 0 && this.fade >= 1) {
				this.fade = 1;
				const f = this.fadeThen;
				this.fadeThen = null;
				f?.();
				this.fadeDir = -1;
			} else if (this.fadeDir < 0 && this.fade <= 0) {
				this.fade = 0;
				this.fadeDir = 0;
			}
			if (this.fade > 0.4) return;
		}
		if (this.banner && ++this.banner.t > this.banner.life) this.banner = null;
		if (this.abilityPop && ++this.abilityPop.t > 66) this.abilityPop = null;
		if (this.flashT > 0) this.flashT--;
		this.updateParticles();
		if (this.freezeT > 0) {
			this.freezeT--;
			return;
		}
		if (this.missT > 0) {
			this.updateMiss();
			return;
		}
		if (this.result === "clear") {
			this.clearT++;
			if (this.clearT % 8 === 0)
				this.sparkle(
					this.player.cx + (Math.random() - 0.5) * 40,
					this.player.cy - Math.random() * 30,
					2,
				);
			return;
		}
		this.time++;
		this.roomT++;
		this.nearDoor = null;

		this.updateGimmicks();
		// 動く 床を 先に 動かす（乗っている ものが あとで ついていける）
		this.platforms = this.entities.filter((e) => e.platform && !e.dead);
		for (const e of this.platforms) e.update(this);
		const p = this.player;
		p.update(this, input);
		this.updateMid();
		this.updateSlots();
		this.updateStory();
		for (let i = 0, n = this.entities.length; i < n; i++) {
			const e = this.entities[i];
			if (!e.dead && !e.platform) e.update(this);
			if (e instanceof BossBase) this.hasten(e);
			// とりつかれた 敵は すこし はやい（3フレームに 1回 よけいに 動く）
			if (e.possessed && !e.dead && e.pulledT === 0 && this.t % 3 === 0)
				e.update(this);
		}
		this.keepMidInArena();
		if (this.missT === 0) this.contacts();
		// 溶岩に 落ちた 敵
		for (const e of this.entities)
			if (e.foe && !e.dead && !e.blocksShots && this.lavaHit(e)) e.die(this);
		if (
			this.nearDoor &&
			input.pressed("up") &&
			p.onGround &&
			p.mode === "normal"
		)
			this.enterDoor();
		// たおされた・すいこまれた・こおった とりつかれた 敵から 黒い 光が にげる
		for (const e of this.entities) if (e.dead && e.possessed) this.purify(e);
		this.entities = this.entities.filter((e) => !e.dead);
		this.updateCamera(false);
		if (this.shakeT > 0) this.shakeT--;
	}

	private contacts(): void {
		const p = this.player;
		const hb = p.hitbox();
		for (const e of this.entities) {
			if (e.dead) continue;
			if (overlap(e, p)) e.touch(this);
			// スライディングは スイッチも たたける（のうりょく なしでも ひらける）
			if (p.mode === "slide" && e instanceof Switch && overlap(e, hb)) {
				p.slideHit(this, e);
				continue;
			}
			if (e.dead || !e.harmful || e.pulledT > 0 || !overlap(e, hb)) continue;
			// パラソル：上から 落ちてくる ものを ふせぐ
			if (
				p.ability === "parasol" &&
				p.mode === "normal" &&
				e.vy > 0.5 &&
				e.cy < p.y + 2
			) {
				e.die(this);
				se.block();
				continue;
			}
			// スライディングで 当てたら いたくない
			if (p.mode === "slide" && e.enemy && p.slideHit(this, e)) continue;
			// いしに なった ポムは むてき。ぶつかった 敵の ほうが こわれる
			if (p.mode === "stone") {
				if (e.enemy) e.hurt(this, 2, p.cx);
				continue;
			}
			if (p.hurt(this, e.cx, "enemy", e.heavy ? 2 : 1) && e.breaksOnTouch)
				e.die(this);
		}
		const h = this.helper;
		if (h && !h.dead)
			for (const e of this.entities) {
				if (e === h || e.dead || !e.harmful || e.pulledT > 0) continue;
				if (overlap(e, h) && h.damage(this, e.cx) && e.breaksOnTouch)
					e.die(this);
			}
	}

	add(e: Entity): void {
		this.entities.push(e);
	}

	/** 画面の 近くに 来た 敵を 出し、遠くへ 行った 敵を しまう（もどれば また 出る） */
	private updateSlots(): void {
		const L = this.camX - 40;
		const R = this.camX + W + 40;
		const U = this.camY - 40;
		const D = this.camY + H + 40;
		for (const sl of this.slots) {
			if (sl.alive?.dead) sl.alive = null;
			const inView = sl.x > L && sl.x < R && sl.bottom > U && sl.bottom - T < D;
			if (!sl.alive) {
				if (inView && sl.ready) {
					sl.alive = ENEMY_OF[sl.s.ch](sl.x, sl.bottom);
					if (sl.alive.foe && sl.alive.enemy && this.haunts(sl.s))
						sl.alive.possessed = true;
					this.add(sl.alive);
					sl.ready = false;
				} else if (!inView) sl.ready = true;
			} else {
				const e = sl.alive;
				if (
					e.cx < this.camX - W * 0.75 ||
					e.cx > this.camX + W * 1.75 ||
					e.cy < this.camY - H ||
					e.cy > this.camY + H * 2
				) {
					e.possessed = false;
					e.dead = true;
					sl.alive = null;
					sl.ready = !inView;
				}
			}
		}
	}

	/** 当たり判定つきの 移動。かべ・床・天井で 止まる。雲と 動く 床は 上から だけ 乗れる */
	moveBody(e: Body, dropThrough = false): { wallX: boolean; wallY: boolean } {
		const L = this.level;
		// 乗っている 床と いっしょに 動く
		const rd = e.ride;
		if (rd) {
			if (
				!rd.dead &&
				e.x + e.w > rd.x &&
				e.x < rd.x + rd.w &&
				Math.abs(e.y + e.h - (rd.y - rd.dy)) < 2
			) {
				e.x += rd.dx;
				e.y = rd.y - e.h;
			}
			e.ride = null;
		}
		let wallX = false;
		let wallY = false;
		e.x += e.vx;
		const rowA = Math.floor(e.y / T);
		const rowB = Math.floor((e.y + e.h - 0.01) / T);
		if (e.vx > 0) {
			const tx = Math.floor((e.x + e.w - 0.01) / T);
			for (let ty = rowA; ty <= rowB; ty++)
				if (L.solid(tx, ty)) {
					e.x = tx * T - e.w;
					wallX = true;
					break;
				}
		} else if (e.vx < 0) {
			const tx = Math.floor(e.x / T);
			for (let ty = rowA; ty <= rowB; ty++)
				if (L.solid(tx, ty)) {
					e.x = (tx + 1) * T;
					wallX = true;
					break;
				}
		}
		const prevBottom = e.y + e.h;
		e.y += e.vy;
		e.onGround = false;
		const colA = Math.floor(e.x / T);
		const colB = Math.floor((e.x + e.w - 0.01) / T);
		if (e.vy > 0) {
			const ty = Math.floor((e.y + e.h - 0.01) / T);
			for (let tx = colA; tx <= colB; tx++) {
				const cloud =
					!dropThrough &&
					L.get(tx, ty) === TILE.CLOUD &&
					prevBottom <= ty * T + 0.01;
				if (L.solid(tx, ty) || cloud) {
					e.y = ty * T - e.h;
					e.vy = 0;
					e.onGround = true;
					wallY = true;
					break;
				}
			}
		} else if (e.vy < 0) {
			const ty = Math.floor(e.y / T);
			for (let tx = colA; tx <= colB; tx++)
				if (L.solid(tx, ty)) {
					e.y = (ty + 1) * T;
					e.vy = 0;
					wallY = true;
					break;
				}
		}
		if (!e.onGround && e.vy >= 0 && !dropThrough)
			for (const pl of this.platforms) {
				if (pl === e || pl.dead) continue;
				if (e.x + e.w <= pl.x || e.x >= pl.x + pl.w) continue;
				const top = pl.y;
				if (prevBottom <= Math.max(top, top - pl.dy) + 1 && e.y + e.h >= top) {
					e.y = top - e.h;
					e.vy = 0;
					e.onGround = true;
					e.ride = pl;
					wallY = true;
					break;
				}
			}
		return { wallX, wallY };
	}

	/** 箱が かたい マスに 重なっているか */
	private stuck(b: Box): boolean {
		const L = this.level;
		const ty1 = Math.floor((b.y + b.h - 0.01) / T);
		const tx1 = Math.floor((b.x + b.w - 0.01) / T);
		for (let ty = Math.floor(b.y / T); ty <= ty1; ty++)
			for (let tx = Math.floor(b.x / T); tx <= tx1; tx++)
				if (L.solid(tx, ty)) return true;
		return false;
	}

	/** 出てきた ブロックに うまったら 上（だめなら 横）へ おしだす */
	private unstick(b: Box): void {
		if (!this.stuck(b)) return;
		const y0 = b.y;
		const x0 = b.x;
		for (let d = 1; d <= 40; d++) {
			b.y = y0 - d;
			if (!this.stuck(b)) return;
		}
		b.y = y0;
		for (let d = 1; d <= 24; d++)
			for (const s of [1, -1]) {
				b.x = x0 + d * s;
				if (!this.stuck(b)) return;
			}
		b.x = x0;
	}

	private unstickAll(): void {
		this.unstick(this.player);
		const h = this.helper;
		if (h && !h.flies) this.unstick(h);
	}

	private updateCamera(snap: boolean): void {
		const p = this.player;
		const tx = p.cx - W / 2 + p.dir * (p.dashing ? 34 : 18);
		const ty = p.cy - H * 0.56;
		// 中ボス戦：たたかう 場所へ すうっと よせて とめる（いきなり とばない）。おわれば また ポムを ゆっくり おう
		const lk = this.lock;
		const fx = lk ? Math.max(0, Math.min(this.level.pw - W, lk.x0)) : tx;
		this.cx += (fx - this.cx) * (snap ? 1 : lk ? 0.08 : 0.1);
		this.cy += (ty - this.cy) * (snap ? 1 : 0.12);
		this.cx = Math.max(0, Math.min(this.level.pw - W, this.cx));
		this.cy = Math.max(0, Math.min(this.level.ph - H, this.cy));
		let sx = 0;
		let sy = 0;
		if (this.shakeT > 0) {
			sx = Math.round((Math.random() - 0.5) * 2 * this.shakeA);
			sy = Math.round((Math.random() - 0.5) * 2 * this.shakeA);
		}
		this.camX = Math.round(this.cx) + sx;
		this.camY = Math.round(this.cy) + sy;
	}

	onScreen(e: Box): boolean {
		return (
			e.x + e.w > this.camX &&
			e.x < this.camX + W &&
			e.y + e.h > this.camY &&
			e.y < this.camY + H
		);
	}

	// ───────── しかけ ─────────

	private updateGimmicks(): void {
		this.updateFlood();
		this.updateWind();
		const L = this.level;
		// リズム ブロック
		if (L.hasRhythm) {
			const k = this.roomT % RHYTHM_P;
			if (k === RHYTHM_P - 45 || k === RHYTHM_P - 30 || k === RHYTHM_P - 15)
				se.tick();
			if (k === 0) {
				L.rhythmPhase ^= 1;
				se.tock();
				this.unstickAll();
			}
		}
		// 鉄の とびら
		if (this.gateT > 0) {
			this.gateT--;
			if (this.gateT % (this.gateT < 180 ? 15 : 30) === 0) se.tick();
			if (this.gateT === 0) {
				L.gateOpen = false;
				se.gateClose();
				this.unstickAll();
			}
		}
		this.updateCrumbles();
	}

	private updateCrumbles(): void {
		const L = this.level;
		const h = this.helper;
		const feet: (Box & { onGround: boolean })[] = [this.player];
		if (h && !h.flies && !h.dead) feet.push(h);
		for (const b of feet) {
			if (!b.onGround) continue;
			for (const x of [b.x + 1, b.x + b.w - 1]) {
				const tx = Math.floor(x / T);
				const ty = Math.floor((b.y + b.h + 1) / T);
				const i = ty * L.w + tx;
				if (L.get(tx, ty) === TILE.CRUMBLE && !this.crumbles.has(i)) {
					this.crumbles.set(i, 0);
					se.crack();
				}
			}
		}
		for (const [i, t] of this.crumbles) {
			if (t < CRUMBLE_T) {
				this.crumbles.set(i, t + 1);
				continue;
			}
			const tx = i % L.w;
			const ty = Math.floor(i / L.w);
			this.crumbles.delete(i);
			L.set(tx, ty, TILE.EMPTY);
			this.add(new FallingTile(tx, ty));
			this.regrow.push({ tx, ty, t: 0 });
			if (this.onScreen({ x: tx * T, y: ty * T, w: T, h: T })) se.crumble();
		}
		this.regrow = this.regrow.filter((r) => {
			r.t++;
			if (r.t < REGROW_T) return true;
			const box = { x: r.tx * T, y: r.ty * T, w: T, h: T };
			if (overlap(box, this.player) || (h && overlap(box, h))) return true;
			L.set(r.tx, r.ty, TILE.CRUMBLE);
			this.debris(r.tx * T + 8, r.ty * T + 8, "#a8826a", 3);
			return false;
		});
	}

	private updateFlood(): void {
		const f = this.level.def.flood;
		if (!f) {
			this.floodY = null;
			return;
		}
		const lowY = f.low * T;
		const highY = f.high * T;
		if (f.mode === "tide") {
			const k = this.roomT % TIDE_P;
			let a: number;
			if (k < TIDE.low) a = 0;
			else if (k < TIDE.low + TIDE.rise) a = smooth((k - TIDE.low) / TIDE.rise);
			else if (k < TIDE.low + TIDE.rise + TIDE.high) a = 1;
			else a = 1 - smooth((k - TIDE.low - TIDE.rise - TIDE.high) / TIDE.fall);
			this.floodY = lowY + (highY - lowY) * a;
			if (k === TIDE.low || k === TIDE.low + TIDE.rise + TIDE.high) se.tide();
			return;
		}
		// せまる 溶岩
		if (!this.riseOn && this.player.y < (f.trigger ?? 0) * T) {
			this.riseOn = true;
			this.showBanner("LAVA RISING!", "HURRY UP!", "#ff7a3d", 100);
			se.lava();
			this.shake(30, 2);
		}
		if (this.riseOn && this.floodY !== null) {
			this.floodY = Math.max(highY, this.floodY - (f.speed ?? 0.3));
			if (this.t % 4 === 0)
				this.ember(this.camX + Math.random() * W, this.floodY - 2);
		}
	}

	private updateWind(): void {
		this.windK = 0;
		this.windWarn = false;
		this.windDir = 0;
		const wd = this.level.def.wind;
		if (!wd) return;
		const ptx = this.player.cx / T;
		const zone = wd.zones.find(([a, b]) => ptx >= a && ptx <= b + 1);
		if (!zone) return;
		this.windDir = zone[2];
		const cyc = wd.calm + wd.warn + wd.gust;
		const k = this.roomT % cyc;
		if (k >= wd.calm && k < wd.calm + wd.warn) {
			this.windWarn = true;
			if (k === wd.calm) se.windWarn();
		} else if (k >= wd.calm + wd.warn) {
			const g = k - wd.calm - wd.warn;
			this.windK = Math.max(0, Math.min(1, g / 20, (wd.gust - g) / 20));
			if (g === 0) se.gust();
		}
		const rate = this.windK > 0 ? 1 : this.windWarn ? 6 : 0;
		if (rate && this.t % rate === 0) {
			const from = this.windDir > 0 ? this.camX - 10 : this.camX + W + 10;
			this.particles.push({
				kind: "streak",
				x: from - Math.random() * 40 * this.windDir,
				y: this.camY + Math.random() * H,
				vx: this.windDir * (this.windK > 0 ? 5 + Math.random() * 3 : 3),
				vy: (Math.random() - 0.3) * 0.6,
				life: 80,
				max: 80,
			});
		}
	}

	/** 風に おされる 強さ（-1〜1）。風上 3マスに かべが あれば 0（風よけ） */
	windPush(b: { cx: number; cy: number }): number {
		if (this.windK <= 0) return 0;
		for (let k = 1; k <= 3; k++) {
			const tx = Math.floor((b.cx - this.windDir * k * T) / T);
			const ty = Math.floor(b.cy / T);
			if (this.level.solid(tx, ty)) return 0;
		}
		return this.windDir * this.windK;
	}

	/** 溶岩に さわっているか（溶岩の マス・せまる 溶岩） */
	lavaHit(b: Box): boolean {
		const ly = this.lavaY;
		if (ly !== null && b.y + b.h > ly + 3) return true;
		const ty = Math.floor((b.y + b.h - 4) / T);
		for (const x of [b.x + 2, b.x + b.w - 2])
			if (this.level.get(Math.floor(x / T), ty) === TILE.LAVA) return true;
		return false;
	}

	/** 溶岩を こおりで かためる */
	coolLava(tx: number, ty: number): void {
		this.level.set(tx, ty, TILE.COOLED);
		for (let i = 0; i < 3; i++) this.steam(tx * T + 4 + i * 4, ty * T);
		se.steam();
	}

	openGates(): void {
		if (!this.level.hasGate) return;
		if (!this.level.gateOpen) {
			se.gateOpen();
			this.flash(3);
		}
		this.level.gateOpen = true;
		this.gateT = GATE_T;
	}

	// ───────── できごと ─────────

	miss(): void {
		if (this.missT > 0 || this.result !== "play") return;
		this.missT = 150;
		const p = this.player;
		p.dying = true;
		p.vx = 0;
		p.vy = -4.2;
		bgm(null);
		se.miss();
	}

	private updateMiss(): void {
		this.missT--;
		const p = this.player;
		if (150 - this.missT > 30) {
			p.y += p.vy;
			p.vy = Math.min(p.vy + 0.18, 5);
		}
		p.t++;
		if (this.missT > 0) return;
		this.lives--;
		if (this.lives <= 0) {
			this.result = "over";
			return;
		}
		p.refill();
		this.helper = null;
		const cp = this.checkpoint;
		this.fade = 1;
		this.fadeDir = -1;
		if (cp) this.load(cp.room, cp);
		else this.load(0);
	}

	bossDying(): void {
		bgm(null);
		this.freeze(24);
		this.flash(10);
	}

	bossDefeated(b: Entity): void {
		if (b === this.midBoss) {
			this.endMid(b);
			return;
		}
		this.addScore(b.points, b.cx, b.y);
		// 伏線：とりつかれていた ボスから 黒い 光が にげる（ボスラッシュ・黒幕 本人・剣士は のぞく）
		const def = this.level.def;
		if (
			this.stage.kind !== "rush" &&
			def.bossKind !== "nox" &&
			this.stage.boss !== "kenshi"
		)
			this.add(new Wisp(b.cx, b.cy));
		// つづきの ある ステージ：さいごの 部屋 いがいは つぎの 部屋への 扉と りんご
		if (this.stage.chain && this.room < this.stage.rooms.length - 1) {
			const fx = this.level.pw / 2;
			const fb = this.level.ph - 2 * T;
			this.add(new Door(fx, fb));
			this.add(new Apple(fx - 28, fb));
			se.bossDown();
			this.shake(20, 3);
			return;
		}
		// ボスの 部屋は 床が 2だん。その すぐ上（歩いて さわれる 高さ）
		this.add(new GoalStar(this.level.pw / 2, this.level.ph - 2 * T - 12));
		se.bossDown();
		this.shake(20, 3);
	}

	// ───────── 黒い 光の 物語 ─────────

	/** とりつかれた 敵から 黒い 光を おいだす（小さな 光が 右上へ にげる） */
	purify(e: Entity): void {
		if (!e.possessed) return;
		e.possessed = false;
		this.add(new Wisp(e.cx, e.cy - 4, "small"));
		this.sparkle(e.cx, e.cy, 3);
	}

	/** この 敵の 場所は とりつかれているか（場所で きまる。もどって 出なおしても 同じ） */
	private haunts(s: Spawn): boolean {
		const k = this.stage.kind;
		if (k !== "stage" && k !== "ex") return false;
		const rate = HAUNT[this.stage.area] ?? 0;
		let h = 0;
		for (const ch of this.stage.id)
			h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
		h =
			h +
			Math.imul(s.tx + 1, 374761393) +
			Math.imul(s.ty + 1, 668265263) +
			Math.imul(this.room + 1, 1274126177);
		h = Math.imul(h ^ (h >>> 15), 2246822519);
		h = Math.imul(h ^ (h >>> 13), 3266489917);
		h ^= h >>> 16;
		return (h >>> 0) % 100 < rate;
	}

	/** いまの ボスは 黒い 光に とりつかれているか（エリアの ボス・大きな ボス・黒幕が うんだ カゲポム） */
	private get bossHaunted(): boolean {
		const b = this.boss;
		if (!b || b === this.midBoss || this.stage.kind === "rush") return false;
		const k = this.level.def.bossKind ?? this.stage.boss;
		if (k === "kage") return !!this.level.def.possessed;
		return k !== "nox" && k !== "kenshi";
	}

	private updateStory(): void {
		// 黒幕が おこったら、剣士が かけつけて 結晶を くだく（1回だけ）
		const b = this.boss;
		if (
			b instanceof Nox &&
			!this.allyCame &&
			b.angry &&
			b.active &&
			b.state !== "dying"
		) {
			this.allyCame = true;
			this.add(new KenshiAlly(this, b));
		}
		// カゲポムが 遠くから のぞく（エリア4・5の きまった 部屋で 1回）
		const pk = this.level.def.peek;
		if (pk !== undefined && !this.peeked.has(this.room)) {
			if (this.player.cx > pk * T) {
				this.peeked.add(this.room);
				const at = this.perch();
				if (at) this.add(new Peek(at.x, at.bottom));
			}
		}
	}

	/** 画面の 右がわで、立てる 場所（上が 2マス あいている 床）を さがす */
	private perch(): { x: number; bottom: number } | null {
		const L = this.level;
		const top = Math.floor((this.camY + 24) / T);
		const low = Math.floor((this.camY + H - 12) / T);
		const r = Math.floor((this.camX + W - 32) / T);
		const l = Math.floor((this.camX + W / 2 + 40) / T);
		for (let tx = r; tx >= l; tx--)
			for (let ty = top; ty <= low; ty++) {
				if (!L.standableAt(tx * T + T / 2, ty * T + 1)) continue;
				if (L.solid(tx, ty - 1) || L.solid(tx, ty - 2)) continue;
				const lava = this.lavaY;
				if (lava !== null && ty * T >= lava) continue;
				return { x: tx * T + T / 2, bottom: ty * T };
			}
		return null;
	}

	// ───────── 手ごわい ボス ─────────

	/** ボスを はやく うごかす：よけいに update を よぶ（むてき時間は へらさない） */
	private hasten(b: BossBase): void {
		if (b.dead) return;
		if (b === this.boss) {
			if (this.rageT > 0) this.rageT--;
			if (b.desperate && !b.unseen && b.state !== "dying" && this.t % 6 === 0)
				this.ember(b.x + Math.random() * b.w, b.bottom - 4);
		}
		b.hasteAcc += b.haste - 1;
		while (b.hasteAcc >= 1 && !b.dead) {
			b.hasteAcc -= 1;
			if (b.invT > 0) b.invT++;
			b.update(this);
		}
	}

	/** ボスの 体力が 1/4 を きった（本気）：画面を ゆらして 赤く 光る */
	bossRage(b: BossBase): void {
		this.shake(30, 3);
		this.flash(6);
		se.roar();
		for (let i = 0; i < 12; i++)
			this.ember(b.x + Math.random() * b.w, b.y + Math.random() * b.h);
		this.rageT = 40;
	}

	/** 本気の ボスの 赤い もや（体の うしろ） */
	private drawRage(c: CanvasRenderingContext2D): void {
		const b = this.boss;
		if (!(b instanceof BossBase) || !b.desperate || b.unseen) return;
		if (b.state === "dying" || b.dead) return;
		const t = this.t;
		const k = this.rageT > 0 ? 1 + this.rageT / 20 : 1;
		const pulse = (Math.sin(t * 0.25) * 2 + 3) * k;
		const rx = b.w / 2 + 6 + pulse;
		const ry = b.h / 2 + 6 + pulse;
		c.fillStyle = t % 8 < 4 ? "#ff304866" : "#ff6a3052";
		c.beginPath();
		c.ellipse(b.cx, b.cy, rx, ry, 0, 0, Math.PI * 2);
		c.fill();
		// ちらちら 光る 赤い ふち
		if (t % 6 < 4) {
			c.strokeStyle = "#ff5a6acc";
			c.lineWidth = 1;
			c.beginPath();
			c.ellipse(b.cx, b.cy, rx + 1, ry + 1, 0, 0, Math.PI * 2);
			c.stroke();
		}
	}

	/** とりつかれた ボス・敵の まわりの むらさきの もや（front＝手前に 描く ぶん） */
	private drawHaunts(c: CanvasRenderingContext2D, front: boolean): void {
		const b = this.boss;
		if (b && !b.dead && this.bossHaunted) this.haunt(c, b, front, true);
		for (const e of this.entities)
			if (e.possessed && !e.dead) this.haunt(c, e, front, false);
	}

	private haunt(
		c: CanvasRenderingContext2D,
		e: Entity,
		front: boolean,
		big: boolean,
	): void {
		const t = this.t;
		const st = e as Entity & {
			state?: string;
			hidden?: boolean;
			angry?: boolean;
		};
		if (st.hidden) return;
		const dying = st.state === "dying";
		if (dying && t % 4 < 2) return;
		const angry = big && !!st.angry;
		const cx = e.cx;
		const cy = e.cy;
		// まわる 黒い 光（ボス）：体の まわりを 回り、うしろ半分は 体の 奥に 描く
		if (big) {
			const a = t * 0.045;
			const ox = cx + Math.cos(a) * (e.w / 2 + 10);
			const oy = e.y + e.h * 0.3 + Math.sin(a) * 6;
			if (Math.sin(a) > 0 === front) drawWisp(c, ox, oy, t, 0.7);
		} else if (front) {
			// 頭の 上で ゆれる 小さな 光
			drawWisp(c, cx, e.y - 6 + Math.sin(t * 0.15) * 1.5, t, 0.5);
		}
		if (front) return;
		const pulse = Math.sin(t * 0.12) * 2 + (angry ? 3 : 0);
		const pad = big ? 8 : 4;
		const rx = e.w / 2 + pad + pulse;
		const ry = e.h / 2 + pad + pulse;
		c.fillStyle = angry ? "#6a1d8a70" : "#4a2a8a58";
		c.beginPath();
		c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = "#8a3aff40";
		c.beginPath();
		c.ellipse(cx, cy, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
		c.fill();
		// ふちが ちらちら 光る
		c.strokeStyle = t % 10 < 5 ? "#b07affaa" : "#7a3ac088";
		c.lineWidth = 1;
		c.beginPath();
		c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
		c.stroke();
		// 立ちのぼる 黒い つぶ
		const n = big ? (angry ? 7 : 4) : 2;
		for (let i = 0; i < n; i++) {
			const ph = (t * (big ? 0.012 : 0.02) + i / n) % 1;
			const mx = cx + Math.sin(i * 2.4 + t * 0.03) * e.w * 0.45;
			const my = e.bottom - ph * (e.h + 14);
			c.globalAlpha = 1 - ph;
			c.fillStyle = ph < 0.5 ? "#7a3ac0" : "#3a1d63";
			c.fillRect(Math.round(mx), Math.round(my), 2, 2);
		}
		c.globalAlpha = 1;
	}

	// ───────── 中ボス ─────────

	/** いま 見せる はば（中ボス戦なら たたかう 場所。カメラが まだ よっている とちゅうでも こちら） */
	get arena(): { x0: number; x1: number } {
		return this.lock ?? { x0: this.camX, x1: this.camX + W };
	}

	/** 中ボスを たたかう 場所の 中に とどめる（とびこむ・とびさる・かくれている ときは のぞく） */
	private keepMidInArena(): void {
		const b = this.midBoss;
		const lk = this.lock;
		if (!b || !lk || b.dead || !b.enemy) return;
		b.x = Math.max(lk.x0, Math.min(lk.x1 - b.w, b.x));
	}

	/** 中ボスの 場所に 来たら 画面を とめて 出す。たたかい中は 画面の 外へ 出られない */
	private updateMid(): void {
		const p = this.player;
		const lk = this.lock;
		if (lk) {
			const keep = (e: { x: number; w: number }) => {
				e.x = Math.max(lk.x0, Math.min(lk.x1 - e.w, e.x));
			};
			keep(p);
			if (this.helper && !this.helper.dead) keep(this.helper);
			return;
		}
		for (const m of this.level.def.mids ?? []) {
			const key = `${this.room}:${m.x}`;
			const x0 = m.x * T;
			if (this.midsDone.has(key) || p.cx < x0 + T * 4 || p.cx > x0 + W - T * 2)
				continue;
			this.lock = { x0, x1: Math.min(this.level.pw, x0 + W) };
			// 出る 場所：ポムから 遠い ほうの はし。そこの 地面を さがす
			const bx = p.cx < x0 + W / 2 ? x0 + W - 56 : x0 + 56;
			const L = this.level;
			const tx = Math.floor(bx / T);
			let bottom = p.bottom;
			for (
				let ty = Math.max(1, Math.floor((p.bottom - 1) / T) - 1);
				ty < L.h;
				ty++
			)
				if (L.solid(tx, ty) && !L.solid(tx, ty - 1)) {
					bottom = ty * T;
					break;
				}
			const b = spawnMid(m.kind, bx, bottom, this.stage.area);
			if (b instanceof BossBase) {
				b.minor = true;
				b.heavy = false;
			}
			this.midBoss = b;
			this.boss = b;
			this.add(b);
			this.poof(bx, bottom - 12);
			this.poof(bx - 8, bottom - 6);
			this.poof(bx + 8, bottom - 6);
			this.midKey = key;
			bgm(BOSS_BGM);
			if (m.kind !== "kenshi") this.showBanner("MID-BOSS!", "", "#ff9a5a", 70);
			se.door();
			return;
		}
	}

	private midKey = "";

	private endMid(b: Entity): void {
		this.lock = null;
		this.midBoss = null;
		this.boss = null;
		this.midsDone.add(this.midKey);
		this.addScore(b.points, b.cx, b.y);
		const ab = midDrop(b);
		const p = this.player;
		const ax = Math.max(this.camX + 24, Math.min(this.camX + W - 24, b.cx));
		if (ab !== "none")
			this.add(new AbilityStar(ax, b.cy, ab, p.cx < ax ? -1 : 1));
		this.add(new Apple(ax, p.bottom));
		if (!midFlees(b)) {
			se.bossDown();
			this.shake(14, 2);
		}
		bgm(BGM[this.stage.bgm]);
	}

	stageClear(): void {
		if (this.result !== "play") return;
		this.result = "clear";
		this.clearT = 0;
		const p = this.player;
		p.mode = "normal";
		p.vx = 0;
		this.showBanner("STAGE CLEAR!", "", "#ffe14d", 9999);
		bgm(null);
		se.clear();
	}

	gotSeed(s: Seed): void {
		if (s.ghost) {
			this.addScore(1000, s.cx, s.y);
			se.star();
			return;
		}
		this.gotSeeds.add(s.key);
		this.freeze(16);
		this.sparkle(s.cx, s.cy, 10);
		this.showBanner(
			"SECRET SEED!",
			`${this.seedCount} / ${this.seedTotal}`,
			"#ffd84a",
			90,
		);
		se.seed();
	}

	oneUp(e: OneUp): void {
		this.taken.add(e.key);
		this.lives++;
		this.say("1UP", e.cx, e.y);
		this.sparkle(e.cx, e.cy, 6);
		se.oneUp();
	}

	freeze(n: number): void {
		this.freezeT = Math.max(this.freezeT, n);
	}

	flash(n: number): void {
		this.flashT = n;
	}

	shake(n: number, a: number): void {
		this.shakeT = Math.max(this.shakeT, n);
		this.shakeA = a;
	}

	showBanner(title: string, sub: string, color: string, life: number): void {
		this.banner = { title, sub, color, t: 0, life };
	}

	hideBanner(): void {
		this.banner = null;
	}

	/** コピーした・なかまに した：能力の アイコンを 大きく 出す（文字は 出さない） */
	showAbility(ab: Ability): void {
		this.abilityPop = { ab, t: 0 };
	}
	abilityPop: { ab: Ability; t: number } | null = null;

	addScore(n: number, x: number, y: number): void {
		this.score += n;
		this.say(`${n}`, x, y);
	}

	/** その場に 小さな 文字を 出す */
	say(s: string, x: number, y: number): void {
		this.popups.push({ text: s, x, y, t: 0 });
	}

	breakTile(tx: number, ty: number): void {
		const t = this.level.get(tx, ty);
		this.level.set(tx, ty, TILE.EMPTY);
		const color =
			t === TILE.ICEBLOCK
				? "#c8ecff"
				: t === TILE.CRACK
					? "#a0a8bc"
					: t === TILE.STAKE
						? "#b0703a"
						: t === TILE.VINE
							? "#4fae48"
							: t === TILE.WOOD
								? "#c08848"
								: "#ffd98a";
		this.debris(tx * T + 8, ty * T + 8, color, 6);
		this.addScore(10, tx * T + 8, ty * T);
		if (t === TILE.ICEBLOCK) {
			this.steam(tx * T + 8, ty * T + 4);
			se.shatter();
		} else se.block();
	}

	// ───────── 粒 ─────────

	private push(q: Omit<Particle, "max">): void {
		this.particles.push({ ...q, max: q.life });
	}

	poof(x: number, y: number): void {
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			this.push({
				kind: "poof",
				x,
				y,
				vx: Math.cos(a) * 1.2,
				vy: Math.sin(a) * 1.2,
				life: 16,
			});
		}
		this.sparkle(x, y, 2);
	}

	sparkle(x: number, y: number, n: number): void {
		for (let i = 0; i < n; i++)
			this.particles.push({
				kind: "sparkle",
				x,
				y,
				vx: (Math.random() - 0.5) * 2.4,
				vy: (Math.random() - 0.5) * 2.4 - 0.5,
				life: 20 + Math.floor(Math.random() * 10),
				max: 30,
			});
	}

	debris(x: number, y: number, color: string, n: number): void {
		for (let i = 0; i < n; i++)
			this.push({
				kind: "debris",
				x,
				y,
				vx: (Math.random() - 0.5) * 3,
				vy: -1.5 - Math.random() * 2.5,
				life: 40,
				color,
			});
	}

	dust(x: number, y: number): void {
		for (const d of [-1, 1])
			this.push({
				kind: "dust",
				x: x + d * 4,
				y: y - 2,
				vx: d * 0.6,
				vy: -0.2,
				life: 14,
			});
	}

	wind(x: number, y: number, tx: number, ty: number): void {
		this.push({ kind: "wind", x, y, vx: 0, vy: 0, life: 12, tx, ty });
	}

	bubble(x: number, y: number): void {
		this.push({
			kind: "bubble",
			x,
			y,
			vx: (Math.random() - 0.5) * 0.4,
			vy: -0.6 - Math.random() * 0.4,
			life: 40,
		});
	}

	ember(x: number, y: number): void {
		this.push({
			kind: "ember",
			x,
			y,
			vx: (Math.random() - 0.5) * 0.6,
			vy: -0.8 - Math.random() * 0.8,
			life: 30,
		});
	}

	steam(x: number, y: number): void {
		this.push({
			kind: "steam",
			x,
			y,
			vx: (Math.random() - 0.5) * 0.4,
			vy: -0.5 - Math.random() * 0.4,
			life: 30,
		});
	}

	private updateParticles(): void {
		const wy = this.waterY;
		for (const q of this.particles) {
			q.life--;
			if (q.kind === "wind" && q.tx !== undefined && q.ty !== undefined) {
				q.x += (q.tx - q.x) * 0.25;
				q.y += (q.ty - q.y) * 0.25;
				continue;
			}
			q.x += q.vx;
			q.y += q.vy;
			if (q.kind === "debris") q.vy += 0.2;
			if (q.kind === "poof" || q.kind === "sparkle") {
				q.vx *= 0.9;
				q.vy *= 0.9;
			}
			if (q.kind === "bubble" && (wy === null || q.y < wy)) q.life = 0;
		}
		this.particles = this.particles.filter((q) => q.life > 0);
		for (const pu of this.popups) pu.t++;
		this.popups = this.popups.filter((pu) => pu.t < 40);
	}

	// ───────── 描く ─────────

	/** 世界（低解像度の 画面へ） */
	draw(c: CanvasRenderingContext2D): void {
		drawBackground(c, this.level.sky, this.camX, this.camY, this.t);
		c.save();
		c.translate(-this.camX, -this.camY);
		this.drawTiles(c);
		this.drawHaunts(c, false);
		this.drawRage(c);
		for (const layer of [0, 1])
			for (const e of this.entities) if (e.layer === layer) e.draw(c, this);
		this.drawHaunts(c, true);
		this.player.draw(c, this);
		for (const e of this.entities) if (e.layer === 2) e.draw(c, this);
		this.drawParticles(c);
		this.drawFlood(c);
		c.restore();
		if (this.flashT > 0) {
			c.fillStyle = `rgba(255,255,255,${(this.flashT / 10) * 0.8})`;
			c.fillRect(0, 0, W, H);
		}
	}

	/** 水・せまる 溶岩（手前に すけて 重ねる） */
	private drawFlood(c: CanvasRenderingContext2D): void {
		const fy = this.floodY;
		if (fy === null || fy > this.camY + H) return;
		const lava = this.level.def.flood?.kind === "lava";
		const top = Math.round(fy);
		const x0 = this.camX;
		const body = lava ? "rgba(214,70,26,0.92)" : "rgba(60,140,230,0.42)";
		c.fillStyle = body;
		c.fillRect(x0, top + 2, W, this.camY + H - top);
		// 水面の なみ
		for (let x = 0; x < W; x += 2) {
			const wx = x0 + x;
			const h = Math.round(
				Math.sin((wx + this.t * (lava ? 0.6 : 1.2)) * 0.12) * 1.5,
			);
			c.fillStyle = lava ? "#ffb03a" : "rgba(200,236,255,0.85)";
			c.fillRect(wx, top + h, 2, 1);
			if (h < 1) {
				c.fillStyle = body;
				c.fillRect(wx, top + h + 1, 2, 1 - h);
			}
		}
		if (lava)
			for (let i = 0; i < 6; i++) {
				const bx = x0 + ((i * 59 + this.t * 0.7) % W);
				c.fillStyle = "#ffe080";
				c.fillRect(Math.round(bx), top + 6 + ((i * 7 + this.t) % 20), 2, 2);
			}
	}

	private drawTiles(c: CanvasRenderingContext2D): void {
		const L = this.level;
		const th = L.theme;
		const tx0 = Math.max(0, Math.floor(this.camX / T));
		const tx1 = Math.min(L.w - 1, Math.floor((this.camX + W - 1) / T));
		const ty0 = Math.max(0, Math.floor(this.camY / T));
		const ty1 = Math.min(L.h - 1, Math.floor((this.camY + H - 1) / T));
		const blink = Math.floor(this.t / 4) % 2 === 0;
		const rw = this.rhythmWarn && blink;
		const gateSoon = this.gateT > 0 && this.gateT < 120 && blink;
		const lavaF = Math.floor(this.t / 16) % 2;
		for (let ty = ty0; ty <= ty1; ty++)
			for (let tx = tx0; tx <= tx1; tx++) {
				const t = L.get(tx, ty);
				if (t === TILE.EMPTY) continue;
				let img: HTMLCanvasElement | null = null;
				let dx = 0;
				switch (t) {
					case TILE.GROUND: {
						const above = ty > 0 ? L.get(tx, ty - 1) : TILE.GROUND;
						const covered = above === TILE.GROUND || above === TILE.STONE;
						img = tileImg(
							covered ? "dirt" : "grass",
							(tx * 7 + ty * 3) % 4,
							th,
						);
						break;
					}
					case TILE.STONE:
						img = tileImg("stone", (tx + ty * 2) % 3, th);
						break;
					case TILE.CLOUD:
						img = tileImg("cloud", 0, th);
						break;
					case TILE.STAR:
						img = tileImg("star");
						break;
					case TILE.SPIKE:
						img = tileImg("spike");
						break;
					case TILE.SPIKE_DOWN:
						img = tileImg("spikeDown");
						break;
					case TILE.ICE:
						img = tileImg("ice", tx % 2);
						break;
					case TILE.ICEBLOCK:
						img = tileImg("iceblock");
						break;
					case TILE.CRACK:
						img = tileImg("crack", 0, th);
						break;
					case TILE.CRUMBLE: {
						img = tileImg("crumble", tx % 3, th);
						const ct = this.crumbles.get(ty * L.w + tx);
						if (ct !== undefined) dx = ct % 4 < 2 ? -1 : 1;
						break;
					}
					case TILE.LAVA: {
						const top = L.get(tx, ty - 1) !== TILE.LAVA;
						img = tileImg(top ? "lavaTop" : "lava", (tx + lavaF) % 2);
						break;
					}
					case TILE.STAKE:
						img = tileImg("stake", L.get(tx, ty - 1) === TILE.STAKE ? 0 : 1);
						break;
					case TILE.BOUNCE:
						img = tileImg("bounce");
						break;
					case TILE.RHYTHM_A:
					case TILE.RHYTHM_B: {
						const a = t === TILE.RHYTHM_A;
						const show = L.solid(tx, ty) !== rw;
						img = tileImg(
							show ? (a ? "rhythmA" : "rhythmB") : a ? "ghostA" : "ghostB",
						);
						break;
					}
					case TILE.GATE:
						img = tileImg(L.gateOpen && !gateSoon ? "gateOpen" : "gate");
						break;
					case TILE.COOLED:
						img = tileImg("cooled", tx % 3);
						break;
					case TILE.VINE:
					case TILE.WOOD: {
						// いちばん 上（上が ちがう マス）は えだ・雪・こけつき
						const top = L.get(tx, ty - 1) !== t ? 2 : 0;
						img = tileImg(
							t === TILE.VINE ? "vine" : "wood",
							top + ((tx + ty) % 2),
							th,
						);
						break;
					}
				}
				if (img) c.drawImage(img, tx * T + dx, ty * T);
			}
	}

	private drawParticles(c: CanvasRenderingContext2D): void {
		const it = items();
		for (const q of this.particles) {
			const k = q.life / q.max;
			const x = Math.round(q.x);
			const y = Math.round(q.y);
			switch (q.kind) {
				case "poof": {
					c.fillStyle = k > 0.5 ? "#ffffff" : "#dbe9f7";
					const s = k > 0.6 ? 3 : k > 0.3 ? 2 : 1;
					c.fillRect(x - 1, y - 1, s, s);
					break;
				}
				case "sparkle":
					if (k > 0.4 || q.life % 4 < 2) drawSprite(c, it.sparkle, x, y);
					break;
				case "debris":
					c.fillStyle = q.color ?? "#fff";
					c.fillRect(x - 1, y - 1, 3, 3);
					c.fillStyle = "#00000055";
					c.fillRect(x, y + 1, 2, 1);
					break;
				case "dust":
					c.fillStyle = "#ffffffaa";
					c.fillRect(x - 1, y - 1, k > 0.5 ? 3 : 2, k > 0.5 ? 3 : 2);
					break;
				case "wind":
					c.fillStyle = "#ffffffcc";
					c.fillRect(x, y, 3, 1);
					break;
				case "bubble":
					c.fillStyle = "#e8f8ff";
					c.fillRect(x, y, 2, 2);
					c.fillStyle = "#ffffff";
					c.fillRect(x, y, 1, 1);
					break;
				case "ember":
					c.fillStyle = k > 0.5 ? "#ffe080" : "#ff7a2a";
					c.fillRect(x, y, 1, k > 0.6 ? 2 : 1);
					break;
				case "steam":
					c.fillStyle = `rgba(255,255,255,${k * 0.8})`;
					c.fillRect(x - 1, y - 1, k > 0.5 ? 3 : 2, k > 0.5 ? 3 : 2);
					break;
				case "streak":
					c.fillStyle = "rgba(255,255,255,0.75)";
					c.fillRect(x, y, 7, 1);
					break;
			}
		}
	}

	/** HUD・文字（高解像度の 画面へ、論理座標で） */
	drawHud(c: CanvasRenderingContext2D): void {
		const p = this.player;
		// 能力と 体力
		c.fillStyle = "#14112acc";
		roundRect(c, 4, 4, 104, 24, 4);
		c.fillStyle = ABILITY_COLOR[p.ability];
		roundRect(c, 6, 6, 20, 20, 4);
		hudIcon(c, abilityIcon(p.ability), 16, 16, 1.2);
		for (let i = 0; i < MAX_HP; i++) {
			c.fillStyle = i < p.hp ? "#ff9ec4" : "#3a3366";
			roundRect(c, 31 + i * 12, 13, 9, 6, 2);
		}
		// なかまの 体力
		const h = this.helper;
		if (h) {
			c.fillStyle = "#14112acc";
			roundRect(c, 4, 30, 104, 16, 4);
			hudIcon(c, abilityIcon(h.ability), 16, 38, 0.9);
			for (let i = 0; i < h.maxHp; i++) {
				c.fillStyle = i < h.hp ? "#ffb36b" : "#3a3366";
				roundRect(c, 31 + i * 12, 36, 9, 4, 2);
			}
		}
		// コピールーレット：まんなかで 能力の アイコンが まわる（下に こうほ）
		const ro = this.player.roulette;
		if (ro) {
			c.fillStyle = "#ffffff55";
			c.beginPath();
			c.arc(W / 2, 64, 30, 0, Math.PI * 2);
			c.fill();
			hudIcon(c, abilityIcon(ro.list[ro.i]), W / 2, 64, 3.2);
			ro.list.forEach((ab, i) => {
				c.globalAlpha = i === ro.i ? 1 : 0.4;
				const x = W / 2 + (i - (ro.list.length - 1) / 2) * 20;
				hudIcon(c, abilityIcon(ab), x, 106, 1.1);
			});
			c.globalAlpha = 1;
		}
		// コピーした ときの アイコン（大きく 出て 左上へ すいこまれる）
		const ap = this.abilityPop;
		if (ap) {
			const k = Math.min(1, ap.t / 10);
			const out = Math.max(0, (ap.t - 50) / 16);
			const x = W / 2 + (16 - W / 2) * out;
			const y = 64 + (16 - 64) * out;
			const s = (1 + 2.2 * k) * (1 - out) + 1.2 * out;
			if (out < 1) {
				c.globalAlpha = Math.min(1, ap.t / 4);
				c.fillStyle = "#ffffff55";
				c.beginPath();
				c.arc(x, y, 14 * s * (1 - out * 0.5), 0, Math.PI * 2);
				c.fill();
				c.globalAlpha = 1;
				hudIcon(c, abilityIcon(ap.ab), x, y, s);
			}
		}

		// 残り・点・たね
		c.fillStyle = "#14112acc";
		roundRect(c, W - 92, 4, 88, 40, 4);
		c.imageSmoothingEnabled = false;
		const icon = pomSprite("stand", "none");
		c.drawImage(
			icon.img,
			W - 92,
			2,
			icon.img.width * 0.8,
			icon.img.height * 0.8,
		);
		const seed = items().seed;
		for (let i = 0; i < this.seedTotal; i++) {
			c.globalAlpha = i < this.seedCount ? 1 : 0.25;
			c.drawImage(seed.img, W - 84 + i * 12, 30, 10, 12);
		}
		c.globalAlpha = 1;
		c.imageSmoothingEnabled = true;
		text(c, `× ${this.lives}`, W - 66, 6, { size: 10 });
		text(c, String(this.score).padStart(7, "0"), W - 10, 19, {
			size: 9,
			align: "right",
			color: "#ffe14d",
		});

		// 風の 予告
		if (this.windWarn || this.windK > 0) {
			const on = this.windK > 0 || Math.floor(this.t / 8) % 2 === 0;
			if (on)
				text(c, this.windDir > 0 ? "WIND ⇒⇒" : "⇐⇐ WIND", W / 2, 8, {
					size: 9,
					align: "center",
					color: this.windK > 0 ? "#ffffff" : "#c8e8ff",
				});
		}

		// 点の ポップアップ
		for (const pu of this.popups)
			text(c, pu.text, pu.x - this.camX, pu.y - this.camY - 4 - pu.t * 0.4, {
				size: 7,
				align: "center",
				color: pu.t > 30 ? "#ffffff88" : "#ffffff",
			});

		// 扉の 案内
		const d = this.nearDoor;
		if (d && this.result === "play")
			text(c, "↑ ENTER", d.cx - this.camX, d.y - this.camY - 14, {
				size: 8,
				align: "center",
			});

		// 中ボスの かべ（画面の 左右の はしが ちらちら 光る）
		const lk = this.lock;
		if (lk) {
			c.fillStyle = Math.floor(this.t / 6) % 2 ? "#ff6a8a88" : "#ffb0c055";
			c.fillRect(lk.x0 - this.camX, 0, 3, H);
			c.fillRect(lk.x1 - this.camX - 3, 0, 3, H);
		}

		// ボスの 体力
		const b = this.boss;
		if (b?.active) {
			const bw = 150;
			const bx = (W - bw) / 2;
			c.fillStyle = "#14112acc";
			roundRect(c, bx - 6, H - 16, bw + 12, 12, 4);
			c.fillStyle = "#3a3366";
			roundRect(c, bx, H - 12, bw, 4, 2);
			c.fillStyle = b.angry ? "#ff7a3d" : "#ffd84a";
			roundRect(c, bx, H - 12, (bw * Math.max(0, b.hp)) / b.maxHp, 4, 2);
		}

		// 見出し（ステージ名・コピーした 能力・ボス・クリア）
		const bn = this.banner;
		if (bn) {
			const k = Math.min(1, bn.t / 8);
			const y = 58 - (1 - k) * 10;
			c.globalAlpha = Math.max(0, Math.min(k, (bn.life - bn.t) / 10, 1));
			text(c, bn.title, W / 2, y, {
				size: 22,
				align: "center",
				color: bn.color,
				ol: "#14112a",
			});
			if (bn.sub) text(c, bn.sub, W / 2, y + 28, { size: 9, align: "center" });
			c.globalAlpha = 1;
		}

		if (this.fade > 0) {
			c.fillStyle = `rgba(10,8,20,${this.fade})`;
			c.fillRect(0, 0, W, H);
		}
	}
}

/** ステージを またいで 持ちこす もの */
/** HUD に ドット絵の アイコンを 大きく（基準点が まんなか） */
const hudIcon = (
	c: CanvasRenderingContext2D,
	s: { img: HTMLCanvasElement; ax: number; ay: number },
	x: number,
	y: number,
	k: number,
): void => {
	c.imageSmoothingEnabled = false;
	c.drawImage(
		s.img,
		x - s.ax * k,
		y - s.ay * k,
		s.img.width * k,
		s.img.height * k,
	);
	c.imageSmoothingEnabled = true;
};

export interface Carry {
	ability: Ability;
	helper: Ability | null;
}

/** ボス（bosses.ts）が もつ もの。体力の バーと なかまの ねらいに 使う */
export interface BossLike extends Entity {
	readonly maxHp: number;
	readonly angry: boolean;
	readonly active: boolean;
}

export const roundRect = (
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number,
): void => {
	if (w <= 0) return;
	c.beginPath();
	c.roundRect(x, y, w, h, Math.min(r, w / 2));
	c.fill();
};
