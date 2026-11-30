// 遊んでいる あいだの 世界：部屋（地図）・プレイヤー・もの・粒・カメラ・HUD。

import { bgm } from "../shared/audio";
import type { Input } from "../shared/input";
import { drawSprite } from "../shared/pixel";
import { drawBackground, items, pomSprite, TILE, tileImg } from "./art";
import {
	ABILITY_COLOR,
	ABILITY_NAME,
	H,
	MAX_HP,
	START_LIVES,
	T,
	W,
} from "./consts";
import {
	Apple,
	Boss,
	Door,
	ENEMY_OF,
	type Entity,
	Flag,
	GoalStar,
	overlap,
	StarBit,
} from "./entities";
import type { Helper } from "./helper";
import { type Level, makeLevel, type RoomId, type Spawn } from "./level";
import { BOSS_BGM, STAGE_BGM } from "./music";
import { Player } from "./player";
import { se } from "./sound";
import { text } from "./text";

interface Body {
	x: number;
	y: number;
	w: number;
	h: number;
	vx: number;
	vy: number;
	onGround: boolean;
}

interface Particle {
	kind: "poof" | "sparkle" | "debris" | "dust" | "wind";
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

export class World {
	level: Level;
	room: RoomId = "stage";
	readonly player = new Player();
	/** なかま（ヘルパー）。いないときは null */
	helper: Helper | null = null;
	entities: Entity[] = [];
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
	score = 0;
	/** 遊んだ 時間（フレーム） */
	time = 0;
	lives = START_LIVES;
	private checkpoint: { room: RoomId; x: number; bottom: number } | null = null;
	private fade = 0;
	private fadeDir = 0;
	private fadeThen: (() => void) | null = null;
	private missT = 0;
	result: "play" | "clear" | "over" = "play";
	clearT = 0;
	boss: Boss | null = null;
	/** いま 重なっている 扉（毎フレーム 作り直す） */
	nearDoor: Door | null = null;

	constructor() {
		this.level = makeLevel("stage");
		this.load("stage");
	}

	get missing(): boolean {
		return this.missT > 0;
	}

	// ───────── 部屋 ─────────

	private load(room: RoomId, at?: { x: number; bottom: number }): void {
		this.room = room;
		this.level = makeLevel(room);
		this.entities = [];
		this.particles = [];
		this.popups = [];
		this.slots = [];
		this.boss = null;
		const p = this.player;
		for (const s of this.level.spawns) {
			const x = s.tx * T + T / 2;
			const bottom = (s.ty + 1) * T;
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
				case "D":
					this.add(new Door(x, bottom));
					break;
				case "F": {
					const cp = this.checkpoint;
					this.add(new Flag(x, bottom, !!cp && cp.room === room && cp.x >= x));
					break;
				}
				case "K":
					this.boss = new Boss(x, bottom);
					this.add(this.boss);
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
		bgm(room === "boss" ? BOSS_BGM : STAGE_BGM);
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
			this.load("boss");
			this.checkpoint = {
				room: "boss",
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
		this.nearDoor = null;

		const p = this.player;
		p.update(this, input);
		this.updateSlots();
		for (let i = 0, n = this.entities.length; i < n; i++) {
			const e = this.entities[i];
			if (!e.dead) e.update(this);
		}
		if (this.missT === 0) {
			const hb = p.hitbox();
			for (const e of this.entities) {
				if (e.dead) continue;
				if (overlap(e, p)) e.touch(this);
				if (e.dead || !e.harmful || e.pulledT > 0 || !overlap(e, hb)) continue;
				// スライディングで 当てたら いたくない
				if (p.mode === "slide" && e.enemy && p.slideHit(this, e)) continue;
				if (p.hurt(this, e.cx) && e.breaksOnTouch) e.die(this);
			}
			const h = this.helper;
			if (h && !h.dead)
				for (const e of this.entities) {
					if (e === h || e.dead || !e.harmful || e.pulledT > 0) continue;
					if (overlap(e, h) && h.damage(this, e.cx) && e.breaksOnTouch)
						e.die(this);
				}
		}
		if (
			this.nearDoor &&
			input.pressed("up") &&
			p.onGround &&
			p.mode === "normal"
		)
			this.enterDoor();
		this.entities = this.entities.filter((e) => !e.dead);
		this.updateCamera(false);
		if (this.shakeT > 0) this.shakeT--;
	}

	add(e: Entity): void {
		this.entities.push(e);
	}

	/** 画面の 近くに 来た 敵を 出し、遠くへ 行った 敵を しまう（もどれば また 出る） */
	private updateSlots(): void {
		const L = this.camX - 40;
		const R = this.camX + W + 40;
		for (const sl of this.slots) {
			if (sl.alive?.dead) sl.alive = null;
			const inView = sl.x > L && sl.x < R;
			if (!sl.alive) {
				if (inView && sl.ready) {
					sl.alive = ENEMY_OF[sl.s.ch](sl.x, sl.bottom);
					this.add(sl.alive);
					sl.ready = false;
				} else if (!inView) sl.ready = true;
			} else {
				const e = sl.alive;
				if (e.cx < this.camX - W * 0.75 || e.cx > this.camX + W * 1.75) {
					e.dead = true;
					sl.alive = null;
					sl.ready = !inView;
				}
			}
		}
	}

	/** 当たり判定つきの 移動。かべ・床・天井で 止まる。雲は 上から だけ 乗れる */
	moveBody(e: Body, dropThrough = false): { wallX: boolean; wallY: boolean } {
		const L = this.level;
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
		return { wallX, wallY };
	}

	private updateCamera(snap: boolean): void {
		const p = this.player;
		const tx = p.cx - W / 2 + p.dir * (p.dashing ? 34 : 18);
		const ty = p.cy - H * 0.56;
		this.cx += (tx - this.cx) * (snap ? 1 : 0.1);
		this.cy += (ty - this.cy) * (snap ? 1 : 0.1);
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

	onScreen(e: { x: number; y: number; w: number; h: number }): boolean {
		return (
			e.x + e.w > this.camX &&
			e.x < this.camX + W &&
			e.y + e.h > this.camY &&
			e.y < this.camY + H
		);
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
		else this.load("stage");
	}

	bossDying(): void {
		bgm(null);
		this.freeze(24);
		this.flash(10);
	}

	bossDefeated(b: Boss): void {
		this.addScore(b.points, b.cx, b.y);
		// 床の すぐ上で ゆれる（歩いて さわれる 高さ）
		this.add(new GoalStar(this.level.pw / 2, this.level.ph - T - 20));
		se.bossDown();
		this.shake(20, 3);
	}

	stageClear(): void {
		if (this.result !== "play") return;
		this.result = "clear";
		this.clearT = 0;
		const p = this.player;
		p.mode = "normal";
		p.vx = 0;
		this.showBanner("ステージクリア！", "", "#ffe14d", 9999);
		se.clear();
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

	addScore(n: number, x: number, y: number): void {
		this.score += n;
		this.say(`${n}`, x, y);
	}

	/** その場に 小さな 文字を 出す */
	say(s: string, x: number, y: number): void {
		this.popups.push({ text: s, x, y, t: 0 });
	}

	breakTile(tx: number, ty: number): void {
		this.level.set(tx, ty, TILE.EMPTY);
		this.debris(tx * T + 8, ty * T + 8, "#ffd98a", 6);
		this.addScore(10, tx * T + 8, ty * T);
		se.block();
	}

	// ───────── 粒 ─────────

	poof(x: number, y: number): void {
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			this.particles.push({
				kind: "poof",
				x,
				y,
				vx: Math.cos(a) * 1.2,
				vy: Math.sin(a) * 1.2,
				life: 16,
				max: 16,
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
			this.particles.push({
				kind: "debris",
				x,
				y,
				vx: (Math.random() - 0.5) * 3,
				vy: -1.5 - Math.random() * 2.5,
				life: 40,
				max: 40,
				color,
			});
	}

	dust(x: number, y: number): void {
		for (const d of [-1, 1])
			this.particles.push({
				kind: "dust",
				x: x + d * 4,
				y: y - 2,
				vx: d * 0.6,
				vy: -0.2,
				life: 14,
				max: 14,
			});
	}

	wind(x: number, y: number, tx: number, ty: number): void {
		this.particles.push({
			kind: "wind",
			x,
			y,
			vx: 0,
			vy: 0,
			life: 12,
			max: 12,
			tx,
			ty,
		});
	}

	private updateParticles(): void {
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
		for (const layer of [0, 1])
			for (const e of this.entities) if (e.layer === layer) e.draw(c, this);
		this.player.draw(c, this);
		for (const e of this.entities) if (e.layer === 2) e.draw(c, this);
		this.drawParticles(c);
		c.restore();
		if (this.flashT > 0) {
			c.fillStyle = `rgba(255,255,255,${(this.flashT / 10) * 0.8})`;
			c.fillRect(0, 0, W, H);
		}
	}

	private drawTiles(c: CanvasRenderingContext2D): void {
		const L = this.level;
		const tx0 = Math.max(0, Math.floor(this.camX / T));
		const tx1 = Math.min(L.w - 1, Math.floor((this.camX + W - 1) / T));
		const ty0 = Math.max(0, Math.floor(this.camY / T));
		const ty1 = Math.min(L.h - 1, Math.floor((this.camY + H - 1) / T));
		for (let ty = ty0; ty <= ty1; ty++)
			for (let tx = tx0; tx <= tx1; tx++) {
				const t = L.get(tx, ty);
				let img: HTMLCanvasElement | null = null;
				switch (t) {
					case TILE.GROUND: {
						const above = ty > 0 ? L.get(tx, ty - 1) : TILE.GROUND;
						const covered = above === TILE.GROUND || above === TILE.STONE;
						img = tileImg(covered ? "dirt" : "grass", (tx * 7 + ty * 3) % 4);
						break;
					}
					case TILE.STONE:
						img = tileImg("stone", (tx + ty * 2) % 3);
						break;
					case TILE.CLOUD:
						img = tileImg("cloud");
						break;
					case TILE.STAR:
						img = tileImg("star");
						break;
					case TILE.SPIKE:
						img = tileImg("spike");
						break;
				}
				if (img) c.drawImage(img, tx * T, ty * T);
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
			}
		}
	}

	/** HUD・文字（高解像度の 画面へ、論理座標で） */
	drawHud(c: CanvasRenderingContext2D): void {
		const p = this.player;
		// 能力と 体力
		c.fillStyle = "#14112acc";
		roundRect(c, 4, 4, 96, 28, 4);
		text(c, ABILITY_NAME[p.ability], 10, 6, {
			size: 10,
			color: ABILITY_COLOR[p.ability],
		});
		for (let i = 0; i < MAX_HP; i++) {
			c.fillStyle = i < p.hp ? "#ff9ec4" : "#3a3366";
			roundRect(c, 10 + i * 13, 21, 10, 6, 2);
		}
		// なかまの 体力
		const h = this.helper;
		if (h) {
			c.fillStyle = "#14112acc";
			roundRect(c, 4, 34, 96, 18, 4);
			text(c, `なかま ${h.name}`, 10, 35, {
				size: 7,
				color: ABILITY_COLOR[h.ability],
			});
			for (let i = 0; i < h.maxHp; i++) {
				c.fillStyle = i < h.hp ? "#ffb36b" : "#3a3366";
				roundRect(c, 10 + i * 13, 45, 10, 4, 2);
			}
		}

		// 残り と 点
		c.fillStyle = "#14112acc";
		roundRect(c, W - 92, 4, 88, 28, 4);
		c.imageSmoothingEnabled = false;
		const icon = pomSprite("stand", "none");
		c.drawImage(
			icon.img,
			W - 92,
			2,
			icon.img.width * 0.8,
			icon.img.height * 0.8,
		);
		c.imageSmoothingEnabled = true;
		text(c, `× ${this.lives}`, W - 66, 6, { size: 10 });
		text(c, String(this.score).padStart(7, "0"), W - 10, 19, {
			size: 9,
			align: "right",
			color: "#ffe14d",
		});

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
			text(c, "↑ で はいる", d.cx - this.camX, d.y - this.camY - 14, {
				size: 8,
				align: "center",
			});

		// ボスの 体力
		const b = this.boss;
		if (b?.active) {
			const bw = 150;
			const bx = (W - bw) / 2;
			c.fillStyle = "#14112acc";
			roundRect(c, bx - 6, H - 22, bw + 12, 18, 4);
			text(c, "ゴロンガ", bx, H - 21, { size: 7, color: "#c3c8d6" });
			c.fillStyle = "#3a3366";
			roundRect(c, bx, H - 11, bw, 4, 2);
			c.fillStyle = b.angry ? "#ff7a3d" : "#ffd84a";
			roundRect(c, bx, H - 11, (bw * b.hp) / b.maxHp, 4, 2);
		}

		// 見出し（コピーした 能力・ボス・クリア）
		const bn = this.banner;
		if (bn) {
			const k = Math.min(1, bn.t / 8);
			const y = 58 - (1 - k) * 10;
			c.globalAlpha = Math.min(k, (bn.life - bn.t) / 10, 1);
			text(c, bn.title, W / 2, y, {
				size: 24,
				align: "center",
				color: bn.color,
				ol: "#14112a",
			});
			if (bn.sub) text(c, bn.sub, W / 2, y + 30, { size: 9, align: "center" });
			c.globalAlpha = 1;
		}

		if (this.fade > 0) {
			c.fillStyle = `rgba(10,8,20,${this.fade})`;
			c.fillRect(0, 0, W, H);
		}
	}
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
