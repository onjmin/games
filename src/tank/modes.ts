// モードごとのきまり（原作wiki）。
// Domination・Tag・Mothership・Breakout・Capture the Flag・Battle Royale・Sandbox。
// 戦場（world.ts）が毎フレーム呼ぶ。CPUの目当て（goal）は bot.ts が使う。

import { MAX_LEVEL, scoreFor } from "./stats";
import { DOMS, MOTHERSHIP } from "./tanks";
import {
	type Body,
	CELL,
	CELLS,
	HALF,
	type Mode,
	Shape,
	Tank,
	TEAM_COLORS,
	TEAM_NAMES,
	type World,
} from "./world";

/** 中立の Dominator のチーム */
export const NEUTRAL = -99;
export const NEUTRAL_COLOR = "#ffe066";

/** CPUの目当て。aim があればそこを撃つ。urgent は戦っていても優先する */
export interface Goal {
	x: number;
	y: number;
	aim?: { x: number; y: number };
	urgent?: boolean;
}

/** Breakout の区画 */
export interface Tile {
	/** 持っているチーム（-1 はどこでもない） */
	owner: number;
	/** 壊せる壁 */
	wall: boolean;
	hp: number;
	max: number;
	/** 最後に削られてからのフレーム */
	calm: number;
	/** 取ったばかりの無敵 */
	inv: number;
}

/** Capture the Flag の旗 */
export interface Flag {
	side: number;
	hx: number;
	hy: number;
	x: number;
	y: number;
	carrier: Tank | null;
	holdT: number;
	idleT: number;
	/** 時間切れで落とした戦車は、しばらく拾えない */
	ban: Tank | null;
	banT: number;
}

/** Breakout：11×11 の区画。1区画は迷路の2×2マス */
export const TILES = 11;
/** world.ts の CELL（200）の2倍。world.ts と循環して読むので数で書く */
export const TILE = 400;
export const TILE0 = -(TILES * TILE) / 2;
/** Breakout：取った区画の体力 */
const TILE_HP = 12000;
/** Capture the Flag：旗の半径 */
export const FLAG_R = 34;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const MIN = 60 * 60;

export class Rules {
	readonly mode: Mode;
	/** 図形・ボスの経験値の倍率 */
	xpMul = 1;
	/** 何もしなくても1フレームに入るスコア */
	passive = 0;
	/** 勝ったチーム（-1 はまだ） */
	winner = -1;
	doms: Tank[] = [];
	ships: Tank[] = [];
	tiles: Tile[] = [];
	/** Breakout：区画が壁に戻るまでの数え */
	evacT = 0;
	/** Breakout：もうすぐ壁に戻る区画と、残りフレーム */
	evac = -1;
	evacWarn = 0;
	flags: Flag[] = [];
	caps = [0, 0];
	/** Capture the Flag：真ん中の仕切りが消えるまで */
	barrierT = 0;
	/** Tag：チームが変わるようになった */
	started = false;
	/** 戦場が縮みはじめるフレーム */
	shrinkAt = Number.POSITIVE_INFINITY;
	/** 縮む下限 */
	minSize = HALF;

	constructor(readonly w: World) {
		this.mode = w.mode;
	}

	/** 戦場を作ったときに1回 */
	setup(): void {
		const w = this.w;
		switch (this.mode) {
			case "dom": {
				// 原作wiki：巣の四隅に Dominator が4つ。図形とボスの経験値は2倍
				this.xpMul = 2;
				const ids = DOMS.map((d) => d.id);
				const kinds = [
					...ids,
					ids[Math.floor(Math.random() * ids.length)],
				].sort(() => Math.random() - 0.5);
				const R = 560;
				[
					[-R, -R],
					[R, -R],
					[R, R],
					[-R, R],
				].forEach(([x, y], i) => {
					const t = new Tank("Dominator", NEUTRAL_COLOR, false);
					t.dom = true;
					t.addScore(scoreFor(MAX_LEVEL));
					t.setDef(kinds[i]);
					this.neutral(t);
					t.hp = t.maxHp;
					t.shield = 0;
					t.x = x;
					t.y = y;
					t.angle = Math.atan2(y, x);
					w.tanks.push(t);
					this.doms.push(t);
				});
				break;
			}
			case "tag":
				// 原作wiki：経験値3倍。しばらくすると12〜13秒ごとに戦場が縮む
				this.xpMul = 3;
				this.shrinkAt = 3 * MIN;
				this.minSize = 900;
				break;
			case "ship":
				// 原作wiki：経験値3倍。青と赤に1隻ずつ母艦
				this.xpMul = 3;
				for (const side of [0, 1]) {
					const t = new Tank(
						`${TEAM_NAMES[side]} Mothership`,
						TEAM_COLORS[side],
						false,
					);
					t.ship = true;
					t.addScore(scoreFor(MAX_LEVEL));
					t.setDef(MOTHERSHIP.id);
					// 原作wiki：回復だけ1、ほかは最大
					t.stats = [1, 7, 7, 7, 7, 7, 7, 7];
					t.refresh();
					t.setSide(side);
					t.hp = t.maxHp;
					t.shield = 0;
					const p = w.openSpot(t.r + 60, (x) =>
						side === 0 ? x < -800 : x > 800,
					);
					t.x = p.x;
					t.y = p.y;
					w.tanks.push(t);
					this.ships.push(t);
				}
				break;
			case "breakout": {
				// 原作wiki：11×11の区画。青と赤は向かいの角の1区画から。ほかは壊せる壁。
				// 何もしなくても経験値が入る
				this.passive = 0.5;
				w.size = (TILES * TILE) / 2;
				for (let j = 0; j < TILES; j++)
					for (let i = 0; i < TILES; i++) {
						const home =
							i === 0 && j === 0
								? 0
								: i === TILES - 1 && j === TILES - 1
									? 1
									: -1;
						// 始めの区画に近い壁ほど弱い（原作wiki）
						const d = Math.min(
							Math.max(i, j),
							Math.max(TILES - 1 - i, TILES - 1 - j),
						);
						const max = home >= 0 ? TILE_HP : 4000 + d * 1500;
						this.tiles.push({
							owner: home,
							wall: home < 0,
							hp: max,
							max,
							calm: 0,
							inv: 0,
						});
						if (home < 0) this.setWall(j * TILES + i, true);
					}
				break;
			}
			case "ctf":
				// 原作wiki：チームごとに旗が2本（上と下の小さな陣地）。真ん中の仕切りは5分で消える
				this.barrierT = 5 * MIN;
				for (const b of w.bases) {
					const x = (b.x0 + b.x1) / 2;
					for (const y of [-1750, 1750])
						this.flags.push({
							side: b.side,
							hx: x,
							hy: y,
							x,
							y,
							carrier: null,
							holdT: 0,
							idleT: 0,
							ban: null,
							banT: 0,
						});
				}
				break;
			case "royale":
				// 原作wiki（Survival）：経験値3倍、何もしなくても経験値が入る。戦場の広さは人数で決まる
				this.xpMul = 3;
				this.passive = 0.6;
				this.shrinkAt = 2 * MIN;
				this.minSize = 700;
				break;
			case "sandbox":
				// 原作wiki：巣より小さい戦場（約50×50タイル）。1人ふえると20×20タイル広がる
				w.size = ((50 + 20) * 23) / 2;
				break;
		}
	}

	/** 図形の数の倍率 */
	shapeK(): number {
		const w = this.w;
		if (this.mode === "sandbox") return 12.5 / 350;
		if (this.mode === "breakout") {
			let open = 0;
			for (const t of this.tiles) if (!t.wall) open++;
			return (open / this.tiles.length) * 0.75;
		}
		return Math.min(1, (w.size / HALF) ** 2);
	}

	/** 巣（突撃三角・大きい五角形）があるか */
	get nest(): boolean {
		return this.mode !== "sandbox" && this.w.size > 1400;
	}

	/** ボスが出るか（原作wiki：迷路・Breakout・Capture the Flag には出ない） */
	get bosses(): boolean {
		return !this.w.walls && this.mode !== "ctf";
	}

	/** 決まったときだけアリーナが閉じるモード */
	get ownClose(): boolean {
		return [
			"dom",
			"tag",
			"ship",
			"breakout",
			"ctf",
			"royale",
			"sandbox",
		].includes(this.mode);
	}

	// ───────── 毎フレーム ─────────

	step(): void {
		const w = this.w;
		if (this.passive)
			for (const t of w.tanks)
				if (!t.dead && !t.npc && t.level < MAX_LEVEL) w.giveXp(t, this.passive);
		for (const t of this.doms) this.thinkDom(t);
		for (const t of this.ships) if (!t.dead) this.thinkShip(t);
		switch (this.mode) {
			case "tag":
				this.stepTag();
				break;
			case "royale":
				this.stepRoyale();
				break;
			case "breakout":
				this.stepTiles();
				break;
			case "ctf":
				if (this.barrierT > 0) {
					this.barrierT--;
					if (this.barrierT === 0) w.ev.notice?.("The barrier is down!");
				}
				break;
		}
		this.shrink();
	}

	/** 動いたあと（ぶつかりのあと） */
	after(): void {
		const w = this.w;
		for (const t of this.doms) {
			t.vx = t.vy = 0;
		}
		if (this.mode === "ctf") this.stepFlags();
		if (this.mode === "breakout") this.tileShots();
		// 縮んだ戦場の外の図形は消える
		if (w.size < HALF)
			for (const s of w.shapes)
				if (!s.dead && (Math.abs(s.x) > w.size || Math.abs(s.y) > w.size))
					w.kill(s, null);
	}

	/** 戦場を縮める（Tag・Battle Royale） */
	private shrink(): void {
		const w = this.w;
		if (w.closing || w.frame < this.shrinkAt || w.size <= this.minSize) return;
		if ((w.frame - this.shrinkAt) % 750 !== 0) return;
		w.size = Math.max(
			this.minSize,
			w.size - (this.mode === "tag" ? 80 : w.size * 0.05),
		);
		w.ev.notice?.("The arena is shrinking!");
	}

	/** 勝ったチームを知らせてアリーナを閉じる */
	private win(text: string, side = -1): void {
		if (this.w.closing || this.winner >= 0) return;
		this.winner = side;
		this.w.ev.notice?.(text);
		this.w.closeArena();
	}

	// ───────── 倒れたとき ─────────

	/** 倒れるかわりに何かが起きるなら true（Dominator は持ち主が変わる） */
	save(b: Tank, by: Tank | null): boolean {
		if (!b.dom) return false;
		const w = this.w;
		for (const s of w.shots) if (s.owner === b) w.kill(s, null);
		b.hp = b.maxHp;
		b.prey = null;
		// 原作wiki：中立のときに倒したチームのものになる。チームのものは、倒されると中立に戻る
		if (b.side < 0) {
			if (!by || by.side < 0) return true;
			b.setSide(by.side);
			b.color = TEAM_COLORS[by.side];
			w.ev.notice?.(
				`The ${TEAM_NAMES[by.side]} team has captured a Dominator!`,
			);
			const sides = new Set(this.doms.map((d) => d.side));
			if (sides.size === 1 && b.side >= 0)
				this.win(`${TEAM_NAMES[b.side]} has won the game!`, b.side);
		} else {
			const was = b.side;
			this.neutral(b);
			w.ev.notice?.(`A ${TEAM_NAMES[was]} Dominator has been contested!`);
		}
		w.burst(b.x, b.y, b.color, 18, b.r);
		return true;
	}

	/** 戦車が倒れた */
	died(b: Tank, by: Tank | null): void {
		// Capture the Flag：持っていた旗はその場に落ちる
		for (const f of this.flags)
			if (f.carrier === b) {
				f.carrier = null;
				f.idleT = 0;
			}
		if (b.ship) {
			const other = 1 - b.side;
			this.win(`${TEAM_NAMES[other]} has won the game!`, other);
			return;
		}
		// Tag：戦車に倒されたら、そのチームに入る（図形やボスなら同じチームのまま）
		if (
			this.mode === "tag" &&
			this.started &&
			by &&
			!by.npc &&
			by.side >= 0 &&
			by.side !== b.side
		) {
			b.setSide(by.side);
			b.color = TEAM_COLORS[by.side];
		}
	}

	private neutral(t: Tank): void {
		t.side = -1;
		t.team = NEUTRAL;
		t.color = NEUTRAL_COLOR;
	}

	// ───────── 出る場所・速さ・ダメージ ─────────

	/** 戦車の出る場所（null ならふつうに選ぶ） */
	spawn(t: Tank): { x: number; y: number } | null {
		if (this.mode === "breakout" && t.side >= 0) {
			const own = this.tiles.flatMap((o, k) =>
				o.owner === t.side && !o.wall && k !== this.evac ? [k] : [],
			);
			if (!own.length) return null;
			const k = own[Math.floor(Math.random() * own.length)];
			const r = this.tileRect(k);
			return { x: rand(r.x0 + 80, r.x1 - 80), y: rand(r.y0 + 80, r.y1 - 80) };
		}
		return null;
	}

	/** 移動の速さの倍率 */
	speedK(t: Tank): number {
		// 原作wiki：旗を持つと遅くなる。たくさん持つともっと遅い
		let n = 0;
		for (const f of this.flags) if (f.carrier === t) n++;
		return 0.8 ** n;
	}

	/** b の弾が図形を削れるか（中立の Dominator は図形を削れない） */
	hurtsShapes(owner: Tank): boolean {
		return !(owner.dom && owner.side < 0);
	}

	// ───────── Domination・Mothership の考え ─────────

	private nearest(
		t: Tank,
		view: number,
		ok: (o: Tank) => boolean,
	): Tank | null {
		let best: Tank | null = null;
		let bd = view;
		for (const o of this.w.tanks) {
			if (o === t || o.dead || !ok(o)) continue;
			const d = Math.hypot(o.x - t.x, o.y - t.y);
			if (d < bd) {
				bd = d;
				best = o;
			}
		}
		return best;
	}

	private nearShape(t: Tank, view: number): Shape | null {
		let best: Shape | null = null;
		let bd = view;
		for (const b of this.w.near(t.x, t.y, view))
			if (b instanceof Shape && !b.dead) {
				const d = Math.hypot(b.x - t.x, b.y - t.y);
				if (d < bd) {
					bd = d;
					best = b;
				}
			}
		return best;
	}

	/**
	 * Dominator：いちばん近い敵の戦車を、見えなくなるまで狙う（原作wiki）。
	 * 動きを読んで撃つ。戦車がいなければ図形（中立のときは図形を狙わない）
	 */
	private thinkDom(t: Tank): void {
		const view = 1100 * (t.def.fov ?? 1);
		const ok = (o: Tank) =>
			!o.dom &&
			!o.closer &&
			o.team !== t.team &&
			o.shield <= 0 &&
			o.seen &&
			Math.hypot(o.x - t.x, o.y - t.y) < view;
		let p: Body | null = t.prey && !t.prey.dead ? t.prey : null;
		if (p instanceof Tank && !ok(p)) p = null;
		if (!p || p instanceof Shape) p = this.nearest(t, view, ok) ?? p;
		if (!p && t.side >= 0) p = this.nearShape(t, view * 0.7);
		t.prey = p;
		const spin = t.def.id === "dom-trapper";
		t.autoSpin = spin;
		t.autoFire = spin;
		t.moveX = t.moveY = 0;
		if (!p) {
			t.firing = false;
			return;
		}
		const d = Math.hypot(p.x - t.x, p.y - t.y);
		const lead = d / 14;
		if (!spin) {
			t.aimX = p.x + p.vx * lead;
			t.aimY = p.y + p.vy * lead;
		}
		t.firing = true;
	}

	/** 母艦：近くの敵の戦車を追ってドローンを送る。いなければ図形を集める */
	private thinkShip(t: Tank): void {
		const view = 1500;
		// 相手の母艦が近ければ、そちらへ向かう（原作wiki：母艦どうしがぶつかると一気に決まる）
		const foe = this.ships.find((o) => o !== t && !o.dead);
		const near =
			foe && Math.hypot(foe.x - t.x, foe.y - t.y) < 2200 ? foe : null;
		const p: Body | null =
			near ??
			this.nearest(
				t,
				view,
				(o) => o.team !== t.team && !o.closer && o.shield <= 0 && o.seen,
			) ??
			this.nearShape(t, view * 0.7);
		if (p) {
			t.aimX = p.x;
			t.aimY = p.y;
			t.firing = true;
			const d = Math.hypot(p.x - t.x, p.y - t.y);
			const k = p === near || d > 420 ? 1 : 0;
			t.moveX = (k * (p.x - t.x)) / (d || 1);
			t.moveY = (k * (p.y - t.y)) / (d || 1);
		} else {
			t.firing = false;
			const a = Math.atan2(t.y, t.x) + t.way * 0.2;
			const R = Math.min(this.w.size * 0.6, Math.hypot(t.x, t.y) + 50);
			const gx = Math.cos(a) * R - t.x;
			const gy = Math.sin(a) * R - t.y;
			const d = Math.hypot(gx, gy) || 1;
			t.moveX = gx / d;
			t.moveY = gy / d;
			t.aimX = t.x + gx;
			t.aimY = t.y + gy;
		}
	}

	// ───────── Tag・Battle Royale ─────────

	/** 戦っている人（ボス・Dominator・閉じる戦車でない） */
	private players(): Tank[] {
		return this.w.tanks.filter(
			(t) => !t.npc && (!t.dead || t === this.w.player),
		);
	}

	private stepTag(): void {
		const ps = this.players();
		const n = [0, 0, 0, 0];
		for (const t of ps) if (t.side >= 0) n[t.side]++;
		// 原作wiki：どのチームにも4人そろったら始まる（人が少ないサーバーでは少なめ）
		const need = Math.max(1, Math.min(4, Math.floor(ps.length / 4)));
		if (!this.started && n.every((v) => v >= need) && this.w.frame > 60) {
			this.started = true;
			this.w.ev.notice?.("Tag has begun! Players you kill join your team");
		}
		if (!this.started || this.w.frame % 30) return;
		const live = n.filter((v) => v > 0);
		if (live.length === 1 && ps.length >= 2) {
			const side = n.findIndex((v) => v > 0);
			this.win(`${TEAM_NAMES[side]} has won the game!`, side);
		}
	}

	private stepRoyale(): void {
		const w = this.w;
		if (w.frame === 2) {
			// 人数で戦場の広さを決め、外にいる戦車は中へ
			const n = this.players().length;
			w.size = Math.min(HALF, 700 + 380 * Math.sqrt(n));
			for (const t of w.tanks)
				if (!t.dead && (Math.abs(t.x) > w.size || Math.abs(t.y) > w.size))
					w.spawnTank(t);
		}
		if (w.frame < 120 || w.frame % 30) return;
		const live = w.tanks.filter((t) => !t.dead && !t.npc);
		if (live.length === 1)
			this.win(`${live[0].name || "An unnamed tank"} has won!`, 0);
		else if (!live.length) this.win("Nobody survived");
	}

	// ───────── Breakout ─────────

	tileAt(x: number, y: number): number {
		const i = Math.floor((x - TILE0) / TILE);
		const j = Math.floor((y - TILE0) / TILE);
		if (i < 0 || j < 0 || i >= TILES || j >= TILES) return -1;
		return j * TILES + i;
	}

	tileRect(k: number) {
		const i = k % TILES;
		const j = (k - i) / TILES;
		const x0 = TILE0 + i * TILE;
		const y0 = TILE0 + j * TILE;
		return { x0, y0, x1: x0 + TILE, y1: y0 + TILE };
	}

	private setWall(k: number, on: boolean): void {
		const i = k % TILES;
		const j = (k - i) / TILES;
		const c0 = (TILE0 + HALF) / CELL;
		const walls = this.w.walls;
		if (!walls) return;
		for (let dy = 0; dy < 2; dy++)
			for (let dx = 0; dx < 2; dx++) {
				const cx = c0 + i * 2 + dx;
				const cy = c0 + j * 2 + dy;
				if (cx >= 0 && cy >= 0 && cx < CELLS && cy < CELLS)
					walls[cy * CELLS + cx] = on ? 1 : 0;
			}
		this.tiles[k].wall = on;
		this.w.wallsChanged();
	}

	/** 区画を削る。0 になったら最後に削ったチームのものになる */
	hurtTile(k: number, dmg: number, by: Tank | null): void {
		const o = this.tiles[k];
		if (!o || o.inv > 0 || !by || by.side < 0) return;
		o.hp -= dmg;
		o.calm = 0;
		if (o.hp > 0) return;
		if (o.wall) this.setWall(k, false);
		const lost = o.owner;
		o.owner = by.side;
		o.max = TILE_HP;
		o.hp = o.max;
		o.inv = 180;
		const r = this.tileRect(k);
		this.w.burst(
			(r.x0 + r.x1) / 2,
			(r.y0 + r.y1) / 2,
			TEAM_COLORS[by.side],
			16,
			120,
		);
		if (lost >= 0 && !this.tiles.some((t) => t.owner === lost)) {
			const side = 1 - lost;
			this.win(`${TEAM_NAMES[side]} has won the game!`, side);
		}
	}

	/** 壁の区画に当たった弾・ドローン・罠・戦車 */
	wallHit(b: Body, by: Tank | null, dmg: number): void {
		if (this.mode !== "breakout") return;
		const r = b.r + 4;
		const seen = new Set<number>();
		for (const [dx, dy] of [
			[0, 0],
			[r, 0],
			[-r, 0],
			[0, r],
			[0, -r],
		]) {
			const k = this.tileAt(b.x + dx, b.y + dy);
			if (k < 0 || seen.has(k) || !this.tiles[k].wall) continue;
			seen.add(k);
			this.hurtTile(k, dmg, by);
		}
	}

	private stepTiles(): void {
		const w = this.w;
		for (const o of this.tiles) {
			if (o.inv > 0) o.inv--;
			o.calm++;
			// 原作wiki：30秒削られないと戻る
			if (o.calm > 30 * 60 && o.hp < o.max)
				o.hp = Math.min(o.max, o.hp + (o.max * 0.1) / 60);
		}
		// 壁にふれている戦車は削られ、壁も削る
		for (const t of w.tanks) {
			if (t.dead || t.npc || !w.hitsWall(t.x, t.y, t.r + 3)) continue;
			t.hp -= 0.25;
			this.wallHit(t, t, t.dmg * 0.01);
		}
		// 原作wiki：両チームが4区画以上持つと、ときどき誰かの立っている区画が壁に戻る
		const n = [0, 0];
		for (const o of this.tiles) if (o.owner >= 0 && !o.wall) n[o.owner]++;
		if (this.evac >= 0) {
			if (--this.evacWarn <= 0) {
				const k = this.evac;
				this.evac = -1;
				const o = this.tiles[k];
				o.owner = -1;
				o.max = 4000;
				o.hp = o.max;
				o.inv = 180;
				this.setWall(k, true);
				const r = this.tileRect(k);
				for (const t of w.tanks)
					if (
						!t.dead &&
						!t.npc &&
						t.x > r.x0 &&
						t.x < r.x1 &&
						t.y > r.y0 &&
						t.y < r.y1
					) {
						t.lastBy = null;
						t.lastName = "the arena";
						t.hp = 0;
					}
			}
			return;
		}
		if (n[0] < 4 || n[1] < 4) {
			this.evacT = 0;
			return;
		}
		if (++this.evacT < 45 * 60) return;
		this.evacT = 0;
		const ps = w.tanks.filter((t) => !t.dead && !t.npc);
		const p = ps[Math.floor(Math.random() * ps.length)];
		if (!p) return;
		const k = this.tileAt(p.x, p.y);
		if (k < 0 || this.tiles[k].wall || this.tiles[k].owner < 0) return;
		// 自分の陣地が最後の1区画なら戻さない
		if (n[this.tiles[k].owner] <= 1) return;
		this.evac = k;
		this.evacWarn = 5 * 60;
		const me = w.player;
		if (me && !me.dead && this.tileAt(me.x, me.y) === k)
			w.ev.notice?.("WARNING! EVACUATE TILE IMMEDIATELY");
	}

	/**
	 * 敵の区画の上の弾（原作wiki）。自分の区画に立って撃った弾だけが敵の区画を削り、そのとき弾も削られて消える。
	 * ドローンと罠は区画に関わらない
	 */
	private tileShots(): void {
		for (const s of this.w.shots) {
			if (s.dead || s.droneLike || s.kind === "trap" || s.orphan) continue;
			const o = s.owner;
			if (o.side < 0) continue;
			const k = this.tileAt(s.x, s.y);
			const tile = this.tiles[k];
			if (!tile || tile.wall || tile.owner < 0 || tile.owner === o.side)
				continue;
			const ok = this.tiles[this.tileAt(o.x, o.y)];
			if (!ok || ok.owner !== o.side || ok.wall) continue;
			this.hurtTile(k, s.dmg, o);
			this.w.kill(s, null);
		}
	}

	// ───────── Capture the Flag ─────────

	private stepFlags(): void {
		const w = this.w;
		// 原作wiki：はじめの5分は真ん中に仕切りがあり、相手の側へ行けない
		if (this.barrierT > 0) {
			for (const t of w.tanks) {
				if (t.dead || t.side < 0) continue;
				const sg = t.side === 0 ? -1 : 1;
				if (t.x * sg < t.r) {
					t.x = sg * t.r;
					if (t.vx * sg < 0) t.vx = 0;
				}
			}
			for (const s of w.shots) {
				if (s.dead || s.owner.side < 0) continue;
				const sg = s.owner.side === 0 ? -1 : 1;
				if (s.x * sg < 0) w.kill(s, null);
			}
		}
		// 真ん中の陣地には敵の戦車が入れない（陣地のドローンはいない）
		for (const t of w.tanks) {
			if (t.dead || t.side < 0) continue;
			for (const b of w.bases) {
				if (b.side === t.side) continue;
				const x0 = b.x0 - t.r;
				const x1 = b.x1 + t.r;
				const y0 = b.y0 - t.r;
				const y1 = b.y1 + t.r;
				if (t.x <= x0 || t.x >= x1 || t.y <= y0 || t.y >= y1) continue;
				const e = [t.x - x0, x1 - t.x, t.y - y0, y1 - t.y];
				const m = Math.min(...e);
				const i = e.indexOf(m);
				if (i === 0) {
					t.x = x0;
					t.vx = Math.min(0, t.vx);
				} else if (i === 1) {
					t.x = x1;
					t.vx = Math.max(0, t.vx);
				} else if (i === 2) {
					t.y = y0;
					t.vy = Math.min(0, t.vy);
				} else {
					t.y = y1;
					t.vy = Math.max(0, t.vy);
				}
			}
		}
		for (const f of this.flags) {
			if (f.banT > 0) f.banT--;
			const c = f.carrier;
			if (c) {
				if (c.dead) {
					f.carrier = null;
					continue;
				}
				// 持ち主の後ろについていく
				const tx = c.x - Math.cos(c.angle) * (c.r + FLAG_R + 6);
				const ty = c.y - Math.sin(c.angle) * (c.r + FLAG_R + 6);
				f.x += (tx - f.x) * 0.2;
				f.y += (ty - f.y) * 0.2;
				// 持っていられるのは1分まで
				if (++f.holdT > MIN) {
					f.carrier = null;
					f.ban = c;
					f.banT = 5 * 60;
					f.idleT = 0;
					continue;
				}
				const home = w.bases.find((b) => b.side === c.side);
				if (
					home &&
					c.x > home.x0 &&
					c.x < home.x1 &&
					c.y > home.y0 &&
					c.y < home.y1
				) {
					this.caps[c.side]++;
					f.carrier = null;
					f.x = f.hx;
					f.y = f.hy;
					w.ev.notice?.(
						`${c.name || "An unnamed tank"} captured a ${TEAM_NAMES[f.side]} flag! (${this.caps[0]} - ${this.caps[1]})`,
					);
					w.giveXp(c, 1000);
					if (this.caps[c.side] >= 10)
						this.win(`${TEAM_NAMES[c.side]} has won the game!`, c.side);
				}
				continue;
			}
			// 落ちている旗は、少しすると自分の陣地へ戻る
			const away = Math.hypot(f.x - f.hx, f.y - f.hy) > 4;
			if (away && ++f.idleT > 5 * 60) {
				f.x = f.hx;
				f.y = f.hy;
				f.idleT = 0;
			}
			// 相手のチームの戦車がぶつかると拾う
			for (const t of w.tanks) {
				if (t.dead || t.side < 0 || t.side === f.side || t.npc) continue;
				if (f.ban === t && f.banT > 0) continue;
				if (Math.hypot(t.x - f.x, t.y - f.y) > t.r + FLAG_R) continue;
				f.carrier = t;
				f.holdT = 0;
				if (t === w.player) w.ev.notice?.("You have the flag! Bring it home");
				break;
			}
		}
	}

	// ───────── CPUの目当て ─────────

	goal(t: Tank): Goal | null {
		if (t.side < 0) return null;
		const w = this.w;
		switch (this.mode) {
			case "ctf": {
				const mine = this.flags.find((f) => f.carrier === t);
				const home = w.bases.find((b) => b.side === t.side);
				if (mine && home)
					return {
						x: (home.x0 + home.x1) / 2,
						y: (home.y0 + home.y1) / 2,
						urgent: true,
					};
				// 旗を持っている敵を追う
				const thief = this.flags.find(
					(f) => f.side === t.side && f.carrier,
				)?.carrier;
				if (thief && t.id % 3 === 0)
					return { x: thief.x, y: thief.y, aim: { x: thief.x, y: thief.y } };
				if (t.id % 2 || this.barrierT > 0) return null;
				let best: Flag | null = null;
				let bd = Number.POSITIVE_INFINITY;
				for (const f of this.flags) {
					if (f.side === t.side || f.carrier) continue;
					const d = Math.hypot(f.x - t.x, f.y - t.y);
					if (d < bd) {
						bd = d;
						best = f;
					}
				}
				return best ? { x: best.x, y: best.y } : null;
			}
			case "dom": {
				if (t.level < 20 && t.id % 3) return null;
				let best: Tank | null = null;
				let bd = Number.POSITIVE_INFINITY;
				for (const d of this.doms) {
					if (d.side === t.side) continue;
					const dd = Math.hypot(d.x - t.x, d.y - t.y);
					if (dd < bd) {
						bd = dd;
						best = d;
					}
				}
				if (!best) return null;
				// 遠くから撃つ
				const keep = 650;
				const ux = (t.x - best.x) / (bd || 1);
				const uy = (t.y - best.y) / (bd || 1);
				return {
					x: best.x + ux * keep,
					y: best.y + uy * keep,
					aim: { x: best.x, y: best.y },
				};
			}
			case "ship": {
				if (t.id % 2) return null;
				const s = this.ships.find((o) => o.side !== t.side && !o.dead);
				if (!s) return null;
				const d = Math.hypot(s.x - t.x, s.y - t.y) || 1;
				return {
					x: s.x + ((t.x - s.x) / d) * 600,
					y: s.y + ((t.y - s.y) / d) * 600,
					aim: { x: s.x, y: s.y },
				};
			}
			case "breakout": {
				// 自分の区画のとなりの壁か敵の区画を、自分の区画から撃つ
				let best: { from: number; to: number } | null = null;
				let bd = Number.POSITIVE_INFINITY;
				this.tiles.forEach((o, k) => {
					if (o.owner !== t.side || o.wall) return;
					const i = k % TILES;
					const j = (k - i) / TILES;
					for (const [di, dj] of [
						[1, 0],
						[-1, 0],
						[0, 1],
						[0, -1],
					]) {
						const ni = i + di;
						const nj = j + dj;
						if (ni < 0 || nj < 0 || ni >= TILES || nj >= TILES) continue;
						const nk = nj * TILES + ni;
						const n = this.tiles[nk];
						if (!n.wall && (n.owner === t.side || n.owner < 0)) continue;
						const r = this.tileRect(nk);
						const d =
							Math.hypot((r.x0 + r.x1) / 2 - t.x, (r.y0 + r.y1) / 2 - t.y) +
							((t.id * 37 + nk * 11) % 300);
						if (d < bd) {
							bd = d;
							best = { from: k, to: nk };
						}
					}
				});
				if (!best) return null;
				const { from, to } = best as { from: number; to: number };
				const a = this.tileRect(from);
				const b = this.tileRect(to);
				const ax = (a.x0 + a.x1) / 2;
				const ay = (a.y0 + a.y1) / 2;
				const bx = (b.x0 + b.x1) / 2;
				const by = (b.y0 + b.y1) / 2;
				return {
					x: ax + (bx - ax) * 0.25,
					y: ay + (by - ay) * 0.25,
					aim: { x: bx, y: by },
				};
			}
		}
		return null;
	}

	// ───────── 画面に出す ─────────

	/** 画面の上に出す、モードの状況 */
	status(): string {
		const w = this.w;
		switch (this.mode) {
			case "dom": {
				const n = [0, 0];
				for (const d of this.doms) if (d.side >= 0) n[d.side]++;
				return `Dominators  Blue ${n[0]} · Red ${n[1]}`;
			}
			case "ctf":
				return this.barrierT > 0
					? `Flags  Blue ${this.caps[0]} - ${this.caps[1]} Red   ·   Barrier ${Math.ceil(this.barrierT / 60)}s`
					: `Flags  Blue ${this.caps[0]} - ${this.caps[1]} Red`;
			case "breakout": {
				const n = [0, 0];
				for (const o of this.tiles) if (o.owner >= 0 && !o.wall) n[o.owner]++;
				return `Tiles  Blue ${n[0]} · Red ${n[1]}`;
			}
			case "tag": {
				const n = [0, 0, 0, 0];
				for (const t of this.players()) if (t.side >= 0) n[t.side]++;
				const s = n.map((v, i) => `${TEAM_NAMES[i]} ${v}`).join(" · ");
				return this.started ? s : `${s}   ·   Waiting for players`;
			}
			case "royale":
				return `${w.tanks.filter((t) => !t.dead && !t.npc).length} players left`;
		}
		return "";
	}
}
