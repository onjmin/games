// なかま（ヘルパー）：コピーした能力をCで捨てて呼び出す味方。
//
// - ポムの少し後ろをついて歩き（キリハ・ドラコロ・マジョリンは飛んで、カサッコはふわりと下りて）、
//   近くに敵がいると能力で攻撃する。
//   ヒノコ・ユキマルは息を吐き、ピリリは電気、キリハはブーメラン、カサッコは傘を振り、
//   トンテンは木づちで叩き（くいも打ちこむ）、ゴロは跳び上がって石になって落ちる。
//   ナイトンは剣で切り（つたも切る）、キコリスは斧で割る・遠くへは斧を投げる（丸太も割る）、
//   ドラコロは火の玉（つたを燃やす）、マジョリンは追いかける星、ユニポコは角で突進（突進中は無敵）。
// - 壊せるマス（つた・丸太・氷・ひび割れ）に道をふさがれると、攻撃で壊して進む。
// - 敵に触ったりトゲに乗ったりするとダメージ（体力 HELPER_HP）。倒れると能力の星を落とす。
// - 離れすぎたり穴に落ちたりするとポムのそばへワープする。扉も一緒にくぐる。
// - ポムが能力なしでCを押すと戻ってきて、ポムがその能力をもらう。
// - ポムがリンゴを食べると、近くにいるなかまも回復する（おすそわけ）。

import { drawSprite } from "../shared/pixel";
import { type EnemyKind, enemySprite, TILE, weaponSprite } from "./art";
import {
	type Ability,
	GRAVITY,
	HELPER_HP,
	JUMP,
	MAX_FALL,
	SWIM_FALL,
	T,
} from "./consts";
import {
	AbilityStar,
	Boomerang,
	type Box,
	breaks,
	drawZaps,
	Entity,
	Fireball,
	Flame,
	hitArea,
	IceShard,
	MagicStar,
	smashTile,
	ThrownAxe,
	type Tool,
} from "./entities";
import { se } from "./sound";
import type { World } from "./world";

interface Kind {
	kind: EnemyKind;
	name: string;
	/** 攻撃の長さ・休み（フレーム） */
	atk: number;
	cool: number;
	/** 飛んでついてくる（壁もすり抜ける） */
	fly?: boolean;
	/** この道具で壊せるマスに道をふさがれたら、攻撃で壊す */
	tool?: Tool;
	/** この中に敵がいれば攻撃 */
	reach: (dx: number, dy: number) => boolean;
}

const KINDS: Record<Exclude<Ability, "none">, Kind> = {
	fire: {
		kind: "ember",
		name: "ヒノコ",
		atk: 36,
		cool: 30,
		tool: "fire",
		reach: (dx, dy) => Math.abs(dx) < 56 && Math.abs(dy) < 18,
	},
	cutter: {
		kind: "bird",
		name: "キリハ",
		atk: 12,
		cool: 24,
		fly: true,
		reach: (dx, dy) => Math.abs(dx) < 120 && Math.abs(dy) < 14,
	},
	spark: {
		kind: "zap",
		name: "ピリリ",
		atk: 40,
		cool: 36,
		reach: (dx, dy) => Math.hypot(dx, dy) < 26,
	},
	ice: {
		kind: "yuki",
		name: "ユキマル",
		atk: 36,
		cool: 30,
		reach: (dx, dy) => Math.abs(dx) < 56 && Math.abs(dy) < 18,
	},
	stone: {
		kind: "goro",
		name: "ゴロ",
		atk: 50,
		cool: 40,
		reach: (dx, dy) => Math.abs(dx) < 44 && dy > -40 && dy < 24,
	},
	parasol: {
		kind: "kasa",
		name: "カサッコ",
		atk: 16,
		cool: 24,
		reach: (dx, dy) => Math.abs(dx) < 30 && Math.abs(dy) < 22,
	},
	hammer: {
		kind: "tonten",
		name: "トンテン",
		atk: 24,
		cool: 30,
		tool: "hammer",
		reach: (dx, dy) => Math.abs(dx) < 32 && Math.abs(dy) < 18,
	},
	sword: {
		kind: "knight",
		name: "ナイトン",
		atk: 16,
		cool: 22,
		tool: "blade",
		reach: (dx, dy) => Math.abs(dx) < 30 && Math.abs(dy) < 20,
	},
	axe: {
		kind: "kikori",
		name: "キコリス",
		atk: 26,
		cool: 34,
		tool: "axe",
		reach: (dx, dy) => Math.abs(dx) < 100 && Math.abs(dy) < 20,
	},
	dragon: {
		kind: "drako",
		name: "ドラコロ",
		atk: 30,
		cool: 44,
		fly: true,
		reach: (dx, dy) => Math.abs(dx) < 110 && Math.abs(dy) < 40,
	},
	witch: {
		kind: "majo",
		name: "マジョリン",
		atk: 20,
		cool: 46,
		fly: true,
		reach: (dx, dy) => Math.hypot(dx, dy) < 130,
	},
	unicorn: {
		kind: "pony",
		name: "ユニポコ",
		atk: 30,
		cool: 40,
		reach: (dx, dy) => Math.abs(dx) < 70 && Math.abs(dy) < 16,
	},
};

/** キコリスが斧を投げずに振る距離 */
const CHOP_NEAR = 30;
/** ユニポコが足踏みしてから突進するまで */
const PAW = 8;

const HEART = [".x.x.", "xxxxx", ".xxx.", "..x.."];

export class Helper extends Entity {
	dir: number;
	readonly maxHp = HELPER_HP;
	readonly name: string;
	private readonly k: Kind;
	private atkT = 0;
	private coolT = 0;
	private lostT = 0;
	/** トゲ・溶岩の手前でポムを待っているフレーム */
	private waitT = 0;
	/** けがの後、少ししてポムのそばへ */
	private warpSoon = 0;
	private boomerang: Boomerang | null = null;
	private axe: ThrownAxe | null = null;
	private sparking = false;
	private swingHit = new Set<Entity>();
	/** 次の攻撃で狙う向き（火の玉・星） */
	private aimX = 1;
	private aimY = 0;
	/** キコリス：次は投げる */
	private throwing = false;

	constructor(cx: number, bottom: number, ab: Ability, dir: number) {
		super();
		if (ab === "none") throw new Error("能力のないなかまはいない");
		this.k = KINDS[ab];
		this.name = this.k.name;
		this.ability = ab;
		this.w = 12;
		this.h = 11;
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.hp = HELPER_HP;
		this.dir = dir;
		// ぽんと前へ出てくる
		this.vx = dir * 1.8;
		this.vy = this.k.fly ? -1.5 : -3.2;
	}

	get flies(): boolean {
		return !!this.k.fly;
	}

	/** ゴロが石になっている */
	get rock(): boolean {
		return this.ability === "stone" && this.atkT > 0;
	}

	/** ユニポコが突進中 */
	get charging(): boolean {
		return this.ability === "unicorn" && this.atkT > 0 && this.atkStep > PAW;
	}

	/** 無敵（石・突進） */
	get guard(): boolean {
		return this.rock || this.charging;
	}

	/** 攻撃を始めてからのフレーム（1から） */
	private get atkStep(): number {
		return this.k.atk - this.atkT;
	}

	/** 前の攻撃の箱 */
	private front(len: number): Box {
		return {
			x: this.dir > 0 ? this.x + this.w - 2 : this.x - len + 2,
			y: this.y - 6,
			w: len,
			h: this.h + 8,
		};
	}

	get mouthX(): number {
		return this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
	}

	/** 前のマス（体の上と下の行）を壊す */
	private smashFront(w: World, tool: Tool, dist: number): boolean {
		const tx = Math.floor((this.cx + this.dir * dist) / T);
		let any = false;
		for (const ty of new Set([
			Math.floor((this.y + 2) / T),
			Math.floor((this.bottom - 3) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	update(w: World): void {
		this.tick();
		if (this.coolT > 0) this.coolT--;
		this.sparking = false;

		// 攻撃（敵がいなければ、道をふさぐ壊せるマス）
		if (this.atkT === 0 && this.coolT === 0) {
			const foe = this.findFoe(w);
			const wall = foe ? 0 : this.blocker(w);
			if (foe || wall) this.startAttack(w, foe, wall);
		}
		const busy = this.atkT > 0 && this.attack(w);

		// 動き：ポムの少し後ろへ（ポムの前を壊せる壁がふさいでいたら、壊しに前へ出る）
		const p = w.player;
		const tx = this.wallSpot(w) ?? p.cx - p.dir * 22;
		if (this.flies) this.fly(w, tx, busy);
		else if (this.inWater(w)) this.swim(w, tx, busy);
		else this.walk(w, tx, busy);

		// 離れすぎ・画面の外に長くいる・穴に落ちた→ポムのそばへ
		const far = Math.hypot(p.cx - this.cx, p.cy - this.cy) > 220;
		this.lostT = w.onScreen(this) ? 0 : this.lostT + 1;
		// トゲ・溶岩の手前で待ちくたびれたら（ポムが向こうの地面にいる）ポムのそばへ
		const waited =
			this.waitT > 40 && p.onGround && !this.hazardUnder(w, p.cx, p.bottom);
		if (far || waited || this.lostT > 90 || this.y > w.level.ph) this.warp(w);
		else if (!this.flies && w.lavaHit(this)) {
			// 溶岩・トゲに触れたら1回痛がって、ポムのそばへ戻る（何度も踏まない）
			if (this.damage(w, this.cx, true) && !this.dead) this.warpSoon = 24;
			this.vy = -5.4;
		} else if (this.onSpike(w) || this.onCeilSpike(w)) {
			if (this.damage(w, this.cx) && !this.dead) this.warpSoon = 24;
		}
		if (this.warpSoon > 0 && --this.warpSoon === 0 && !this.dead) this.warp(w);
	}

	private startAttack(w: World, foe: Entity | null, wall: number): void {
		this.dir = foe ? (foe.cx < this.cx ? -1 : 1) : wall;
		this.atkT = this.k.atk;
		this.swingHit.clear();
		if (foe) {
			const dx = foe.cx - this.cx;
			const dy = foe.cy - this.cy;
			const d = Math.max(1, Math.hypot(dx, dy));
			this.aimX = dx / d;
			this.aimY = dy / d;
		} else {
			this.aimX = this.dir;
			this.aimY = 0;
		}
		switch (this.ability) {
			case "stone":
				// 跳び上がって石になる
				this.vy = -4.2;
				this.vx = this.dir * 1.1;
				se.stoneOn();
				break;
			case "cutter":
				if (this.boomerang && !this.boomerang.dead) this.atkT = 0;
				else {
					this.boomerang = new Boomerang(this, this.dir);
					w.add(this.boomerang);
					se.cutter();
				}
				break;
			case "axe":
				// 遠くの敵には斧を投げる（戻るまで次は投げない）
				this.throwing = !!foe && Math.abs(foe.cx - this.cx) > CHOP_NEAR;
				if (this.throwing && this.axe && !this.axe.dead) this.atkT = 0;
				break;
		}
	}

	/** 攻撃を1フレーム進める。動きを止めるなら true */
	private attack(w: World): boolean {
		this.atkT--;
		const k = this.atkStep;
		const last = this.atkT === 0;
		if (last) this.coolT = this.k.cool;
		switch (this.ability) {
			case "fire":
				if (this.atkT % 3 === 0)
					w.add(new Flame(this.mouthX, this.cy, this.dir, 0));
				if (this.atkT % 12 === 0) se.fire();
				return true;
			case "ice":
				if (this.atkT % 3 === 0)
					w.add(new IceShard(this.mouthX, this.cy, this.dir, 0));
				if (this.atkT % 12 === 0) se.icebreath();
				return true;
			case "spark":
				this.sparking = true;
				for (const e of w.entities)
					if (
						e.enemy &&
						!e.dead &&
						Math.hypot(e.cx - this.cx, e.cy - this.cy) < 24
					)
						e.hurt(w, 1, this.cx);
				if (this.atkT % 8 === 0) se.spark();
				return true;
			case "parasol":
				if (k === 1) se.whoosh();
				if (k < 9) this.swing(w, 14, 2);
				return true;
			case "hammer":
				if (k === 10) se.whoosh();
				if (k >= 12 && k <= 16) {
					const got = this.swing(w, 18, 3);
					// くいも打ちこむ
					if (k === 12 && (this.smashFront(w, "hammer", 14) || got.length))
						se.hammer();
				}
				return true;
			case "stone":
				// 石の間は無敵。落ちて敵をつぶす
				hitArea(w, this, 3, this.cx, this.swingHit, this);
				return !this.onGround || k > 6;
			case "cutter":
				return false;
			case "sword":
				// 振りかぶって切る（つたも切る）
				if (k === 2) se.slash();
				if (k >= 4 && k <= 8) this.swing(w, 18, 2);
				if (k === 4) this.smashFront(w, "blade", 14);
				return true;
			case "axe":
				if (this.throwing) {
					if (k === 8) {
						this.axe = new ThrownAxe(this, this.dir);
						w.add(this.axe);
						se.whoosh();
					}
				} else {
					// まき割り（丸太も割る）
					if (k === 8) se.whoosh();
					if (k === 10) {
						se.chop();
						if (this.smashFront(w, "axe", 14)) w.shake(3, 1);
					}
					if (k >= 10 && k <= 14) this.swing(w, 20, 3);
				}
				return true;
			case "dragon":
				// 火の玉（つたを燃やす・氷を溶かす）
				if (k === 6) {
					w.add(
						new Fireball(this.mouthX, this.cy, this.aimX * 3, this.aimY * 3),
					);
					se.fireball();
				}
				return k < 14;
			case "witch":
				// 追いかける星
				if (k === 6) {
					w.add(
						new MagicStar(
							this.mouthX,
							this.cy,
							this.aimX * 2.2,
							this.aimY * 2.2 - 0.4,
							true,
						),
					);
					se.magic();
				}
				return k < 12;
			case "unicorn":
				// 足踏みしてから突進（無敵）
				if (k <= PAW) {
					this.vx = 0;
					if (k === 1) se.neigh();
					return true;
				}
				this.vx = this.dir * (this.atkT < 6 ? this.atkT * 0.5 : 3);
				if (k % 12 === 0) this.swingHit.clear();
				hitArea(w, this.front(10), 3, this.cx, this.swingHit, this);
				if (k % 3 === 0) this.smashFront(w, "star", 10);
				if (k % 8 === 0 && this.onGround) {
					se.gallop();
					w.dust(this.cx - this.dir * 5, this.bottom);
				}
				return true;
			default:
				return false;
		}
	}

	/** 前に振る攻撃 */
	private swing(w: World, len: number, dmg: number): Entity[] {
		return hitArea(w, this.front(len), dmg, this.cx, this.swingHit, this);
	}

	/** 攻撃が届く敵（画面内で一番近いもの） */
	private findFoe(w: World): Entity | null {
		let best: Entity | null = null;
		let bd = Number.POSITIVE_INFINITY;
		for (const e of w.entities) {
			if (!e.enemy || e.dead || e.pulledT > 0 || !w.onScreen(e)) continue;
			if (e === w.boss && !w.boss.active) continue;
			const dx = e.cx - this.cx;
			const dy = e.cy - this.cy;
			if (!this.k.reach(dx, dy)) continue;
			const d = Math.hypot(dx, dy);
			if (d < bd) {
				bd = d;
				best = e;
			}
		}
		return best;
	}

	/** 体の前（d の向き・dist px 先）のマスをこのなかまが壊せるか */
	private breakable(w: World, b: Box, d: number, dist: number): boolean {
		const tool = this.k.tool;
		if (!tool) return false;
		const tx = Math.floor((b.x + b.w / 2 + d * dist) / T);
		for (const y of [b.y + 2, b.y + b.h - 3]) {
			const t = w.level.get(tx, Math.floor(y / T));
			if (t !== TILE.STAKE && breaks(tool, t)) return true;
		}
		return false;
	}

	/** 目の前に壊せるマスがあればその向き（なければ0） */
	private blocker(w: World): number {
		if (this.flies || !this.onGround) return 0;
		return this.breakable(w, this, this.dir, 12) ? this.dir : 0;
	}

	/** ポムの前を壊せるマスがふさいでいたら、壊しに行く場所（x） */
	private wallSpot(w: World): number | null {
		if (!this.k.tool || this.flies || this.atkT > 0) return null;
		const p = w.player;
		if (!p.onGround || !this.breakable(w, p.hitbox(), p.dir, 10)) return null;
		const tx = Math.floor((p.cx + p.dir * 10) / T);
		return p.dir > 0 ? tx * T - 2 : (tx + 1) * T + 2;
	}

	private walk(w: World, tx: number, busy: boolean): void {
		const p = w.player;
		const dx = tx - this.cx;
		const gap = Math.abs(p.cx - this.cx);
		let target = 0;
		if (!busy && Math.abs(dx) > 8)
			target = Math.sign(dx) * (gap > 70 || p.dashing ? 2.6 : 1.6);
		// ふっとび中・石・突進の間は任せる
		if (this.invT > 50 || this.rock || this.charging) target = this.vx;
		// 跳び越え中に下がトゲ・溶岩ならブレーキをかけず、向こう岸まで進む
		else if (!this.onGround && this.hazardBelow(w, this.cx))
			target = this.dir * Math.max(2.6, Math.abs(this.vx));
		const a = this.onGround ? 0.25 : 0.15;
		if (this.vx < target) this.vx = Math.min(target, this.vx + a);
		else if (this.vx > target) this.vx = Math.max(target, this.vx - a);
		if (!busy) this.dir = target !== 0 ? Math.sign(target) : p.dir;

		if (this.onGround && !busy && target !== 0) {
			const ahead = this.dir > 0 ? this.x + this.w + 2 : this.x - 2;
			const wall = w.level.solid(
				Math.floor(ahead / T),
				Math.floor((this.bottom - 4) / T),
			);
			const hole = !w.level.standableAt(ahead, this.bottom + 2);
			const above =
				p.onGround &&
				p.bottom < this.bottom - 20 &&
				Math.abs(p.cx - this.cx) < 48;
			// トゲ・溶岩：短ければ跳び越え、長ければ手前で待つ
			const run = this.hazardRun(w, this.dir);
			if (run > 0 && run <= 4) {
				this.vy = -JUMP * 1.1;
				this.vx = this.dir * 2.6;
			} else if (run > 4) {
				this.vx = 0;
				this.waitT++;
			} else if (wall || hole || above) this.vy = -JUMP * 1.05;
			if (run <= 4) this.waitT = 0;
		} else if (this.onGround) this.waitT = 0;
		if (this.rock) this.vy = Math.min(this.vy + 0.5, 6);
		else if (this.ability === "parasol" && this.vy > 0)
			this.vy = Math.min(this.vy + GRAVITY, 1);
		else this.vy = Math.min(this.vy + GRAVITY, MAX_FALL);
		const wasGround = this.onGround;
		if (w.moveBody(this).wallX) {
			this.vx = 0;
			// 突進が壁にぶつかったら終わり
			if (this.charging) {
				this.atkT = 1;
				w.dust(this.cx + this.dir * 6, this.cy);
				se.thud();
			}
		}
		if (this.rock && this.onGround && !wasGround) {
			w.shake(5, 1);
			se.thud();
			w.dust(this.cx, this.bottom);
			this.vx = 0;
		}
	}

	/** 飛ぶなかまは飛んでついてくる（壁もすり抜ける） */
	private fly(w: World, tx: number, busy: boolean): void {
		const p = w.player;
		// 部屋の端の壁にはめりこまない
		tx = Math.max(T + 8, Math.min(w.level.pw - T - 8, tx));
		const ty = p.y - 10 + Math.sin(this.t * 0.08) * 4;
		if (!busy) {
			this.vx += Math.max(-0.25, Math.min(0.25, (tx - this.cx) * 0.02));
			this.vy += Math.max(-0.2, Math.min(0.2, (ty - this.cy) * 0.02));
		}
		this.vx *= 0.9;
		this.vy *= 0.9;
		this.x += this.vx;
		this.y += this.vy;
		if (!busy && this.atkT === 0)
			this.dir = Math.abs(this.vx) > 0.4 ? Math.sign(this.vx) : p.dir;
	}

	private warp(w: World): void {
		const p = w.player;
		w.poof(this.cx, this.cy);
		this.x = p.cx - this.w / 2;
		this.y = p.bottom - this.h;
		this.vx = 0;
		this.vy = this.flies ? 0 : -2;
		this.lostT = 0;
		this.atkT = 0;
		w.sparkle(this.cx, this.cy, 4);
	}

	/** 扉をくぐった後：ポムの位置に置く */
	placeAt(cx: number, bottom: number): void {
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.vx = 0;
		this.vy = 0;
		this.atkT = 0;
		this.boomerang = null;
		this.axe = null;
	}

	/** 敵に当たった。受けたら true（石・突進の間は平気。溶岩は別） */
	damage(w: World, fromX: number, lava = false): boolean {
		if (this.invT > 0 || this.dead || (this.guard && !lava)) return false;
		this.hp--;
		this.invT = 70;
		this.atkT = 0;
		this.vx = (this.cx < fromX ? -1 : 1) * 1.8;
		this.vy = this.flies ? 0 : -2.4;
		se.helperHurt();
		if (this.hp <= 0) {
			// 倒れた：能力は星になって残る
			this.dead = true;
			w.helper = null;
			w.poof(this.cx, this.cy);
			w.add(new AbilityStar(this.cx, this.cy, this.ability, -this.dir));
			w.say("なかまが倒れた…", this.cx, this.y);
			se.helperDown();
		}
		return true;
	}

	heal(w: World, n: number): void {
		if (this.hp >= this.maxHp) return;
		this.hp = Math.min(this.maxHp, this.hp + n);
		w.sparkle(this.cx, this.cy, 4);
	}

	/** ポムに戻る */
	leave(w: World): void {
		this.dead = true;
		w.helper = null;
		w.poof(this.cx, this.cy);
	}

	/** 水の中か */
	private inWater(w: World): boolean {
		const wy = w.waterY;
		return wy !== null && this.cy > wy;
	}

	/** その足元がトゲ・溶岩か（px） */
	private hazardUnder(w: World, x: number, bottom: number): boolean {
		const tx = Math.floor(x / T);
		for (const ty of [
			Math.floor((bottom - 1) / T),
			Math.floor((bottom + 2) / T),
		]) {
			const t = w.level.get(tx, ty);
			if (t === TILE.SPIKE || t === TILE.LAVA) return true;
		}
		return false;
	}

	/** 真下の最初の足場がトゲ・溶岩か（空中で着地先を見る） */
	private hazardBelow(w: World, x: number): boolean {
		const tx = Math.floor(x / T);
		const ty0 = Math.floor((this.bottom - 1) / T);
		for (let ty = ty0; ty < ty0 + 8; ty++) {
			const t = w.level.get(tx, ty);
			if (t === TILE.SPIKE || t === TILE.LAVA) return true;
			if (w.level.solid(tx, ty)) return false;
		}
		return false;
	}

	/** 前に続くトゲ・溶岩の長さ（マス。なければ0。すぐ前になければ0） */
	private hazardRun(w: World, d: number): number {
		const edge = d > 0 ? this.x + this.w : this.x;
		let n = 0;
		for (let i = 0; i < 8; i++) {
			const x = edge + d * (4 + i * T);
			if (this.hazardUnder(w, x, this.bottom)) n++;
			else if (n > 0 || i > 0) break;
		}
		return n;
	}

	/** 泳ぐ：ポムの高さへ。ポムが水の上なら水面から飛び出す */
	private swim(w: World, tx: number, busy: boolean): void {
		const p = w.player;
		const wy = w.waterY ?? this.y;
		const dx = tx - this.cx;
		const want = busy ? 0 : Math.abs(dx) > 8 ? Math.sign(dx) * 1.4 : 0;
		this.vx += Math.max(-0.12, Math.min(0.12, want - this.vx));
		if (!busy && want !== 0) this.dir = Math.sign(want);
		// ポムが水の上→水面のすぐ下を目指す。下がトゲなら少し上へ
		const pOut = p.cy < wy;
		let ty = pOut ? wy + 6 : p.cy;
		// 真下・すぐ前のトゲの上を通る
		const top = this.spikeTopNear(w);
		if (top !== null) ty = Math.min(ty, top - 4 - this.h / 2);
		this.vy += Math.max(-0.14, Math.min(0.12, (ty - this.cy) * 0.03));
		this.vy = Math.max(-1.8, Math.min(SWIM_FALL, this.vy * 0.96));
		if (top !== null && this.bottom > top - 2)
			this.vy = Math.min(this.vy, -1.2);
		// 水面でポムが上にいる→飛び出す
		if (
			pOut &&
			this.cy - wy < 10 &&
			p.bottom < this.bottom - 4 &&
			Math.abs(p.cx - this.cx) < 90
		)
			this.vy = -JUMP;
		const hit = w.moveBody(this);
		if (hit.wallX) {
			this.vx = 0;
			this.vy = Math.min(this.vy, -1);
		}
		// 天井のトゲの下では少し下へ
		const above = w.level.get(
			Math.floor(this.cx / T),
			Math.floor((this.y - 4) / T),
		);
		if (above === TILE.SPIKE_DOWN) this.vy = Math.max(this.vy, 0.6);
	}

	/** 泳ぎ中：足元〜すぐ前にある上向きトゲの上端（px。なければ null） */
	private spikeTopNear(w: World): number | null {
		const cols = [this.x, this.x + this.w, this.cx + this.dir * 20].map((x) =>
			Math.floor(x / T),
		);
		const ty0 = Math.floor(this.y / T);
		const ty1 = Math.floor((this.bottom + T * 1.5) / T);
		for (let ty = ty0; ty <= ty1; ty++)
			for (const tx of cols)
				if (w.level.get(tx, ty) === TILE.SPIKE) return ty * T;
		return null;
	}

	private onCeilSpike(w: World): boolean {
		if (this.flies || this.charging) return false;
		const ty = Math.floor((this.y + 1) / T);
		const tx = Math.floor(this.cx / T);
		return w.level.get(tx, ty) === TILE.SPIKE_DOWN && this.y < (ty + 1) * T - 7;
	}

	private onSpike(w: World): boolean {
		if (this.flies || this.charging) return false;
		const ty = Math.floor((this.bottom - 1) / T);
		const tx = Math.floor(this.cx / T);
		return w.level.get(tx, ty) === TILE.SPIKE && this.bottom > ty * T + 7;
	}

	/** 今のコマ（0・1＝歩く／飛ぶ、2・3＝攻撃） */
	private frame(): number {
		const moving = Math.abs(this.vx) > 0.2 || !this.onGround;
		const f = Math.floor(this.t / (moving ? 6 : 12)) % 2;
		if (this.atkT === 0) {
			// キコリスは斧が戻るまで手ぶら
			if (this.ability === "axe" && this.axe && !this.axe.dead) return 3;
			return this.rock ? 2 : f;
		}
		const k = this.atkStep;
		switch (this.ability) {
			case "stone":
				return this.vy >= 0 || this.onGround ? 2 : f;
			case "hammer":
				return k < 12 ? 2 : 3;
			case "ice":
				return 2;
			case "sword":
				return k < 4 ? 2 : k < 12 ? 3 : f;
			case "axe":
				return k < (this.throwing ? 8 : 10) ? 2 : 3;
			case "dragon":
			case "witch":
				return k >= 3 && k < 12 ? 2 : f;
			case "unicorn":
				return k <= PAW ? 2 : 3;
			default:
				return f;
		}
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		if (this.invT > 0 && this.invT % 6 < 3) return;
		const flip = this.dir < 0;
		drawSprite(
			c,
			enemySprite(this.k.kind, this.frame()),
			this.cx,
			this.bottom + (this.flies ? 4 : 0),
			flip,
		);
		// キコリスのまき割り：斧を振り下ろす
		if (this.ability === "axe" && this.atkT > 0 && !this.throwing) {
			const k = this.atkStep;
			if (k >= 10) {
				const step = [13, 15, 1, 3, 4][Math.min(4, Math.floor((k - 10) / 2))];
				drawSprite(
					c,
					weaponSprite("axe", step),
					this.cx + this.dir * 2,
					this.cy,
					flip,
				);
			}
		}
		if (this.sparking) drawZaps(c, this.cx, this.cy, 22, w.t);
		// なかまの印（ハート）
		const hx = Math.round(this.cx) - 2;
		const hy = Math.round(this.y) - 9 + (Math.floor(this.t / 20) % 2);
		HEART.forEach((row, y) => {
			for (let x = 0; x < row.length; x++)
				if (row[x] === "x") {
					c.fillStyle = y === 1 && x === 1 ? "#ffffff" : "#ff6f9e";
					c.fillRect(hx + x, hy + y, 1, 1);
				}
		});
	}
}
