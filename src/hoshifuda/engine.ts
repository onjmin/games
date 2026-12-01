/**
 * 星札デュエルの ルール（画面とは 切りはなした 純粋な 状態と 手つづき）。
 * CPU は この Game を clone() して 先を ためして 手を えらぶ（ai.ts）。
 *
 * 盤面：おたがい 前列 3マス（0〜2）・後列 3マス（3〜5）。列（lane）は マス % 3。
 * - ブロック：同じ 列の 前列に ユニットが いると、後列の ユニットは 攻撃されない。
 * - ウォール：3つの 列 すべてに ユニットが いると、リーダーは 攻撃されない。
 *   どちらも「攻撃」だけを ふせぐ（特技・効果は とどく）。つらぬき は 両方を 無視する。
 * - まもり：前列に いる まもり ユニットが いれば、攻撃は それを ねらうしか ない。
 */

import { CARDS, SKILLS } from "./cards";

export type Side = 0 | 1;
export type Rarity = "N" | "R" | "SR" | "LR";
export type Cls = "sw" | "mg" | "pr" | "bt" | "as";
export type Kw =
	| "taunt"
	| "haste"
	| "pierce"
	| "double"
	| "stealth"
	| "poison"
	| "shield";

export const KW_NAME: Record<Kw, string> = {
	taunt: "まもり",
	haste: "はやて",
	pierce: "つらぬき",
	double: "れんげき",
	stealth: "ひそみ",
	poison: "どく",
	shield: "バリア",
};

export const KW_HELP: Record<Kw, string> = {
	taunt: "前列に いる あいだ、相手の 攻撃は まもり ユニットしか ねらえない",
	haste: "出した ターンから 攻撃できる",
	pierce: "ブロックと ウォールを 無視して 攻撃できる",
	double: "1ターンに 2回 攻撃できる",
	stealth: "自分から 攻撃するまで、相手の 攻撃や ねらう 効果の 対象に ならない",
	poison: "ダメージを あたえた ユニットを 倒す",
	shield: "つぎに 受ける ダメージを 1回 だけ 0に する",
};

/** マスか リーダー（i = -1） */
export interface Ref {
	s: Side;
	i: number;
}

export type TargetKind =
	| "enemy"
	| "enemyUnit"
	| "damagedEnemyUnit"
	| "ally"
	| "allyUnit"
	| "anyUnit"
	| "any";

export interface Ctx {
	side: Side;
	/** ユニットの 効果なら その ユニット */
	uid?: number;
	/** ユニットの いる（いた）マス */
	slot?: number;
	target?: Ref;
}

export type Effect = (g: Game, c: Ctx) => void;

export interface CardDef {
	id: string;
	name: string;
	cls: Cls | "neutral";
	type: "unit" | "spell" | "weapon";
	cost: number;
	atk?: number;
	hp?: number;
	/** 武器の 使用回数 */
	dur?: number;
	kw?: Kw[];
	/** 効果の 説明（キーワードは 自動で 前に つく） */
	text?: string;
	icon: string;
	/** レアリティ（ノーマル・レア・スーパーレア・レジェンドレア）。効果で 出る ユニットには ない */
	rarity?: Rarity;
	/** レジェンドレアか（cards.ts が rarity から つける。デッキに 1枚まで・召喚の カットイン） */
	legend?: boolean;
	token?: boolean;
	/** 特技は 必須。ユニットの とうじょう は ねらう 相手が いなければ 不発 */
	target?: TargetKind;
	play?: Effect;
	death?: Effect;
	turnEnd?: Effect;
	turnStart?: Effect;
	onAttack?: Effect;
	/** CPU の 見つもりに 足す 値（毎ターンの 効果など） */
	aiValue?: number;
}

export interface SkillDef {
	name: string;
	text: string;
	target?: TargetKind;
	run: Effect;
}

export interface Unit {
	uid: number;
	id: string;
	atk: number;
	hp: number;
	maxHp: number;
	kw: Kw[];
	sick: boolean;
	attacks: number;
	frozen: boolean;
	silenced: boolean;
}

export interface HandCard {
	id: string;
	cost: number;
}

export interface Player {
	cls: Cls;
	hp: number;
	maxHp: number;
	mana: number;
	maxMana: number;
	tension: number;
	tensionUsed: boolean;
	deck: string[];
	hand: HandCard[];
	field: (Unit | null)[];
	weapon: { id: string; atk: number; dur: number } | null;
	tempAtk: number;
	tempPierce: boolean;
	leaderAttacks: number;
	fatigue: number;
}

/**
 * 画面の 演出に わたす 出来事。snap は その 出来事の 直後の 状態（画面は これを 1つずつ 描いて 動かす）。
 * CPU の 試算中（quiet）は 作らない。
 */
export type Ev = (
	| { k: "dmg"; ref: Ref; n: number }
	| { k: "heal"; ref: Ref; n: number }
	| { k: "die"; ref: Ref; id: string }
	| { k: "shield"; ref: Ref }
	| {
			k: "play";
			side: Side;
			id: string;
			h: number;
			slot?: number;
			target?: Ref;
	  }
	| { k: "summon"; ref: Ref; id: string; hand: boolean }
	| { k: "attack"; from: Ref; to: Ref }
	| { k: "skill"; side: Side; target?: Ref }
	| { k: "tension"; side: Side }
	| { k: "burn"; side: Side; id: string }
	| { k: "fortune"; side: Side; which: 0 | 1; id: string }
	| { k: "buff"; ref: Ref; atk: number; hp: number }
	| { k: "kw"; ref: Ref; kw: Kw }
	| { k: "kill"; ref: Ref }
	| { k: "freeze"; ref: Ref }
	| { k: "silence"; ref: Ref }
	| { k: "weapon"; side: Side; id: string }
	| { k: "draw"; side: Side }
	| { k: "fatigue"; side: Side; n: number }
	| { k: "turn"; side: Side }
) & { snap?: Game };

export type Action =
	| { t: "play"; h: number; slot?: number; target?: Ref }
	| { t: "attack"; from: number; to: Ref }
	| { t: "tension"; target?: Ref }
	| { t: "end" };

export const START_HP = 25;
export const MAX_MANA = 10;
export const HAND_MAX = 10;
export const MAX_TENSION = 3;
export const TURN_LIMIT = 60;
/** 効果で 出す ユニットの 置き場の 順（前列 → 後列） */
const SUMMON_ORDER = [1, 0, 2, 4, 3, 5];

export const card = (id: string): CardDef => {
	const c = CARDS[id];
	if (!c) throw new Error(`カードが ない: ${id}`);
	return c;
};

export const laneOf = (slot: number): number => slot % 3;
export const isFront = (slot: number): boolean => slot < 3;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

const mulberry = (a: number): number => {
	let t = (a + 0x6d2b79f5) | 0;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const newPlayer = (cls: Cls, deck: string[]): Player => ({
	cls,
	hp: START_HP,
	maxHp: START_HP,
	mana: 0,
	maxMana: 0,
	tension: 0,
	tensionUsed: false,
	deck: [...deck],
	hand: [],
	field: [null, null, null, null, null, null],
	weapon: null,
	tempAtk: 0,
	tempPierce: false,
	leaderAttacks: 0,
	fatigue: 0,
});

export class Game {
	p: [Player, Player];
	cur: Side = 0;
	first: Side = 0;
	turn = 0;
	seed: number;
	/** null＝つづく・0/1＝勝った 側・2＝引き分け */
	winner: Side | 2 | null = null;
	uidSeq = 1;
	events: Ev[] = [];
	log: string[] = [];
	/** CPU の 試算中は 記録を へらす */
	quiet = false;
	/** 占いの 回数（演出用） */
	fortunes = 0;

	constructor(
		clsA: Cls,
		deckA: string[],
		clsB: Cls,
		deckB: string[],
		seed: number,
	) {
		this.seed = seed >>> 0;
		this.p = [newPlayer(clsA, deckA), newPlayer(clsB, deckB)];
	}

	// ───────── 乱数 ─────────

	rand(): number {
		this.seed = (this.seed + 0x6d2b79f5) >>> 0;
		return mulberry(this.seed);
	}
	pick<T>(arr: T[]): T | undefined {
		return arr.length ? arr[Math.floor(this.rand() * arr.length)] : undefined;
	}
	shuffle<T>(arr: T[]): void {
		for (let i = arr.length - 1; i > 0; i--) {
			const j = Math.floor(this.rand() * (i + 1));
			[arr[i], arr[j]] = [arr[j], arr[i]];
		}
	}

	clone(): Game {
		const g = Object.create(Game.prototype) as Game;
		g.p = this.p.map((p) => ({
			...p,
			deck: [...p.deck],
			hand: p.hand.map((h) => ({ ...h })),
			field: p.field.map((u) => (u ? { ...u, kw: [...u.kw] } : null)),
			weapon: p.weapon ? { ...p.weapon } : null,
		})) as [Player, Player];
		g.cur = this.cur;
		g.first = this.first;
		g.turn = this.turn;
		g.seed = this.seed;
		g.winner = this.winner;
		g.uidSeq = this.uidSeq;
		g.events = [];
		g.log = [];
		g.quiet = true;
		g.fortunes = this.fortunes;
		return g;
	}

	say(msg: string): void {
		if (!this.quiet) this.log.push(msg);
	}
	ev(e: Ev): void {
		if (!this.quiet) this.events.push({ ...e, snap: this.clone() });
	}
	/** いま 効果を 起こしている カード（占いの 演出で 文を 出す ため） */
	source = "";

	// ───────── はじまり ─────────

	/** 山札を まぜて 先攻・後攻を きめ、手札を くばる（マリガンは この あと） */
	setup(first?: Side): void {
		for (const p of this.p) this.shuffle(p.deck);
		this.first = first ?? (this.rand() < 0.5 ? 0 : 1);
		const second = other(this.first);
		for (let i = 0; i < 3; i++) this.drawRaw(this.first);
		for (let i = 0; i < 4; i++) this.drawRaw(second);
		// 後攻は テンション 2 から
		this.p[second].tension = 2;
	}

	/** えらんだ 手札を 山札に もどし、同じ 枚数 引きなおす */
	mulligan(s: Side, idx: number[]): void {
		const p = this.p[s];
		const back = idx
			.sort((a, b) => b - a)
			.map((i) => p.hand.splice(i, 1)[0])
			.filter(Boolean);
		for (let i = 0; i < back.length; i++) this.drawRaw(s);
		for (const h of back) p.deck.push(h.id);
		this.shuffle(p.deck);
	}

	start(): void {
		this.cur = this.first;
		this.beginTurn();
	}

	private drawRaw(s: Side): void {
		const p = this.p[s];
		const id = p.deck.shift();
		if (id) p.hand.push({ id, cost: card(id).cost });
	}

	// ───────── 見る ─────────

	unitAt(r: Ref): Unit | null {
		return r.i < 0 ? null : this.p[r.s].field[r.i];
	}
	findUid(uid: number): Ref | null {
		for (const s of [0, 1] as Side[]) {
			const i = this.p[s].field.findIndex((u) => u?.uid === uid);
			if (i >= 0) return { s, i };
		}
		return null;
	}
	/** 生きている ユニットの マス */
	units(s: Side): Ref[] {
		const out: Ref[] = [];
		this.p[s].field.forEach((u, i) => {
			if (u && u.hp > 0) out.push({ s, i });
		});
		return out;
	}
	emptySlots(s: Side): number[] {
		const out: number[] = [];
		this.p[s].field.forEach((u, i) => {
			if (!u) out.push(i);
		});
		return out;
	}
	has(u: Unit, k: Kw): boolean {
		return !u.silenced && u.kw.includes(k);
	}
	/** 3つの 列 すべてに ユニットが いる */
	wall(s: Side): boolean {
		const f = this.p[s].field;
		for (let l = 0; l < 3; l++) if (!f[l] && !f[l + 3]) return false;
		return true;
	}
	blocked(s: Side, slot: number): boolean {
		return !isFront(slot) && !!this.p[s].field[slot - 3];
	}
	leaderAtk(s: Side): number {
		const p = this.p[s];
		return (p.weapon?.atk ?? 0) + p.tempAtk;
	}

	/** 効果で ねらえる 相手 */
	targets(s: Side, kind: TargetKind): Ref[] {
		const o = other(s);
		const enemyUnits = this.units(o).filter(
			(r) => !this.has(this.unitAt(r) as Unit, "stealth"),
		);
		const allyUnits = this.units(s);
		switch (kind) {
			case "enemy":
				return [...enemyUnits, { s: o, i: -1 }];
			case "enemyUnit":
				return enemyUnits;
			case "damagedEnemyUnit":
				return enemyUnits.filter((r) => {
					const u = this.unitAt(r) as Unit;
					return u.hp < u.maxHp;
				});
			case "ally":
				return [...allyUnits, { s, i: -1 }];
			case "allyUnit":
				return allyUnits;
			case "anyUnit":
				return [...allyUnits, ...enemyUnits];
			case "any":
				return [...allyUnits, ...enemyUnits, { s, i: -1 }, { s: o, i: -1 }];
		}
	}

	canUnitAttack(s: Side, slot: number): boolean {
		const u = this.p[s].field[slot];
		if (!u || u.frozen || u.atk <= 0) return false;
		if (u.attacks >= (this.has(u, "double") ? 2 : 1)) return false;
		if (u.sick && !this.has(u, "haste")) return false;
		return true;
	}
	canLeaderAttack(s: Side): boolean {
		const p = this.p[s];
		return this.leaderAtk(s) > 0 && p.leaderAttacks < 1;
	}

	/** 攻撃で ねらえる 相手（from：マス・-1＝リーダー） */
	attackTargets(s: Side, from: number): Ref[] {
		const o = other(s);
		const pierce =
			from < 0
				? this.p[s].tempPierce
				: this.has(this.p[s].field[from] as Unit, "pierce");
		const reach = this.units(o).filter((r) => {
			const u = this.unitAt(r) as Unit;
			if (this.has(u, "stealth")) return false;
			return pierce || !this.blocked(o, r.i);
		});
		const taunts = reach.filter(
			(r) => isFront(r.i) && this.has(this.unitAt(r) as Unit, "taunt"),
		);
		if (taunts.length) return taunts;
		if (pierce || !this.wall(o)) reach.push({ s: o, i: -1 });
		return reach;
	}

	/** いま えらべる 手 すべて（CPU と 画面の 両方が つかう） */
	legal(): Action[] {
		if (this.winner !== null) return [];
		const s = this.cur;
		const p = this.p[s];
		const out: Action[] = [];
		const seen = new Set<string>();
		p.hand.forEach((h, idx) => {
			if (h.cost > p.mana) return;
			const key = `${h.id}:${h.cost}`;
			if (seen.has(key)) return;
			seen.add(key);
			const d = card(h.id);
			if (d.type === "unit") {
				const slots = this.emptySlots(s);
				const ts = d.target ? this.targets(s, d.target) : [];
				for (const slot of slots) {
					if (ts.length)
						for (const target of ts)
							out.push({ t: "play", h: idx, slot, target });
					else out.push({ t: "play", h: idx, slot });
				}
			} else if (d.target) {
				for (const target of this.targets(s, d.target))
					out.push({ t: "play", h: idx, target });
			} else out.push({ t: "play", h: idx });
		});
		p.field.forEach((_, i) => {
			if (this.canUnitAttack(s, i))
				for (const to of this.attackTargets(s, i))
					out.push({ t: "attack", from: i, to });
		});
		if (this.canLeaderAttack(s))
			for (const to of this.attackTargets(s, -1))
				out.push({ t: "attack", from: -1, to });
		if (!p.tensionUsed) {
			if (p.tension >= MAX_TENSION) {
				const sk = SKILLS[p.cls];
				if (sk.target)
					for (const target of this.targets(s, sk.target))
						out.push({ t: "tension", target });
				else out.push({ t: "tension" });
			} else if (p.mana >= 1) out.push({ t: "tension" });
		}
		out.push({ t: "end" });
		return out;
	}

	// ───────── うごかす ─────────

	apply(a: Action): void {
		if (this.winner !== null) return;
		switch (a.t) {
			case "play":
				this.playCard(a.h, a.slot, a.target);
				break;
			case "attack":
				this.attack(a.from, a.to);
				break;
			case "tension":
				this.tension(a.target);
				break;
			case "end":
				this.endTurn();
				break;
		}
	}

	private beginTurn(): void {
		const s = this.cur;
		const p = this.p[s];
		this.turn++;
		p.maxMana = Math.min(MAX_MANA, p.maxMana + 1);
		p.mana = p.maxMana;
		p.tensionUsed = false;
		p.leaderAttacks = 0;
		for (const u of p.field)
			if (u) {
				u.sick = false;
				u.attacks = 0;
			}
		this.ev({ k: "turn", side: s });
		this.draw(s, 1);
		this.trigger(s, "turnStart");
		this.resolve();
	}

	private endTurn(): void {
		const s = this.cur;
		this.trigger(s, "turnEnd");
		this.resolve();
		if (this.winner !== null) return;
		const p = this.p[s];
		for (const u of p.field) if (u) u.frozen = false;
		p.tempAtk = 0;
		p.tempPierce = false;
		if (this.turn >= TURN_LIMIT) {
			this.winner = 2;
			this.say("ターンの 上限。引き分け");
			return;
		}
		this.cur = other(s);
		this.beginTurn();
	}

	private trigger(s: Side, key: "turnStart" | "turnEnd"): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter((x) => x.u && !x.u.silenced && card(x.u.id)[key]);
		for (const { u, i } of list) {
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			this.source = u.id;
			card(u.id)[key]?.(this, { side: s, uid: u.uid, slot: i });
			if (this.winner !== null) return;
		}
	}

	private playCard(h: number, slot?: number, target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		const hc = p.hand[h];
		if (!hc || hc.cost > p.mana) return;
		const d = card(hc.id);
		if (d.type === "unit" && (slot === undefined || p.field[slot])) return;
		p.mana -= hc.cost;
		p.hand.splice(h, 1);
		this.ev({ k: "play", side: s, id: d.id, h, slot, target });
		this.say(`${s === 0 ? "あなた" : "CPU"}：${d.name}`);
		this.source = d.id;
		if (d.type === "unit" && slot !== undefined) {
			const u = this.makeUnit(d.id);
			p.field[slot] = u;
			this.ev({ k: "summon", ref: { s, i: slot }, id: d.id, hand: true });
			if (d.play && (!d.target || target))
				d.play(this, { side: s, uid: u.uid, slot, target });
		} else if (d.type === "weapon") {
			p.weapon = { id: d.id, atk: d.atk ?? 0, dur: d.dur ?? 1 };
			this.ev({ k: "weapon", side: s, id: d.id });
			d.play?.(this, { side: s, target });
		} else {
			d.play?.(this, { side: s, target });
		}
		this.resolve();
	}

	makeUnit(id: string): Unit {
		const d = card(id);
		return {
			uid: this.uidSeq++,
			id,
			atk: d.atk ?? 0,
			hp: d.hp ?? 1,
			maxHp: d.hp ?? 1,
			kw: [...(d.kw ?? [])],
			sick: true,
			attacks: 0,
			frozen: false,
			silenced: false,
		};
	}

	private attack(from: number, to: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		const legalTo = this.attackTargets(s, from);
		if (!legalTo.some((r) => r.s === to.s && r.i === to.i)) return;
		const fromRef: Ref = { s, i: from };
		this.ev({ k: "attack", from: fromRef, to });
		if (from < 0) {
			if (!this.canLeaderAttack(s)) return;
			const atk = this.leaderAtk(s);
			p.leaderAttacks++;
			const tu = this.unitAt(to);
			this.dmg(to, atk);
			if (tu) this.dmg(fromRef, tu.atk);
			if (p.weapon) {
				p.weapon.dur--;
				if (p.weapon.dur <= 0) p.weapon = null;
			}
		} else {
			const u = p.field[from];
			if (!u || !this.canUnitAttack(s, from)) return;
			u.attacks++;
			u.kw = u.kw.filter((k) => k !== "stealth");
			if (!u.silenced)
				card(u.id).onAttack?.(this, {
					side: s,
					uid: u.uid,
					slot: from,
					target: to,
				});
			const tu = this.unitAt(to);
			this.dmg(to, u.atk, u.uid);
			if (tu) this.dmg(fromRef, tu.atk, tu.uid);
		}
		this.resolve();
	}

	private tension(target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		if (p.tensionUsed) return;
		if (p.tension >= MAX_TENSION) {
			const sk = SKILLS[p.cls];
			if (sk.target && !target) return;
			p.tension = 0;
			p.tensionUsed = true;
			this.ev({ k: "skill", side: s, target });
			this.say(`${s === 0 ? "あなた" : "CPU"}：テンションスキル「${sk.name}」`);
			sk.run(this, { side: s, target });
		} else {
			if (p.mana < 1) return;
			p.mana--;
			p.tension++;
			p.tensionUsed = true;
			this.ev({ k: "tension", side: s });
		}
		this.resolve();
	}

	// ───────── 効果の 道具 ─────────

	/** ダメージ（src は ダメージ元の ユニット。どく の 判定に つかう） */
	dmg(r: Ref, n: number, src?: number): number {
		if (n <= 0) return 0;
		if (r.i < 0) {
			const p = this.p[r.s];
			p.hp -= n;
			this.ev({ k: "dmg", ref: r, n });
			return n;
		}
		const u = this.unitAt(r);
		if (!u || u.hp <= 0) return 0;
		if (this.has(u, "shield")) {
			u.kw = u.kw.filter((k) => k !== "shield");
			this.ev({ k: "shield", ref: r });
			return 0;
		}
		u.hp -= n;
		this.ev({ k: "dmg", ref: r, n });
		if (src !== undefined) {
			const sr = this.findUid(src);
			const su = sr ? this.unitAt(sr) : null;
			if (su && this.has(su, "poison")) u.hp = Math.min(u.hp, 0);
		}
		return n;
	}

	heal(r: Ref, n: number): void {
		if (r.i < 0) {
			const p = this.p[r.s];
			const got = Math.min(n, p.maxHp - p.hp);
			if (got > 0) {
				p.hp += got;
				this.ev({ k: "heal", ref: r, n: got });
			}
			return;
		}
		const u = this.unitAt(r);
		if (!u) return;
		const got = Math.min(n, u.maxHp - u.hp);
		if (got > 0) {
			u.hp += got;
			this.ev({ k: "heal", ref: r, n: got });
		}
	}

	buff(r: Ref, atk: number, hp: number): void {
		const u = this.unitAt(r);
		if (!u) return;
		u.atk = Math.max(0, u.atk + atk);
		u.hp += hp;
		u.maxHp += hp;
		this.ev({ k: "buff", ref: r, atk, hp });
	}

	addKw(r: Ref, k: Kw): void {
		const u = this.unitAt(r);
		if (u && !u.kw.includes(k)) {
			u.kw.push(k);
			this.ev({ k: "kw", ref: r, kw: k });
		}
	}

	kill(r: Ref): void {
		const u = this.unitAt(r);
		if (!u) return;
		u.hp = 0;
		this.ev({ k: "kill", ref: r });
	}

	freeze(r: Ref): void {
		const u = this.unitAt(r);
		if (!u) return;
		u.frozen = true;
		this.ev({ k: "freeze", ref: r });
	}

	silence(r: Ref): void {
		const u = this.unitAt(r);
		if (!u) return;
		u.silenced = true;
		u.kw = [];
		u.frozen = false;
		this.ev({ k: "silence", ref: r });
	}

	draw(s: Side, n: number): void {
		const p = this.p[s];
		for (let k = 0; k < n; k++) {
			const id = p.deck.shift();
			if (!id) {
				p.fatigue++;
				this.ev({ k: "fatigue", side: s, n: p.fatigue });
				this.say(
					`${s === 0 ? "あなた" : "CPU"}の 山札が ない！ ${p.fatigue} ダメージ`,
				);
				this.dmg({ s, i: -1 }, p.fatigue);
				continue;
			}
			if (p.hand.length >= HAND_MAX) {
				this.ev({ k: "burn", side: s, id });
				this.say(`手札が いっぱいで ${card(id).name} が 燃えた`);
				continue;
			}
			p.hand.push({ id, cost: card(id).cost });
			this.ev({ k: "draw", side: s });
		}
	}

	giveHand(s: Side, id: string, costDelta = 0): void {
		const p = this.p[s];
		if (p.hand.length >= HAND_MAX) return;
		p.hand.push({ id, cost: Math.max(0, card(id).cost + costDelta) });
	}

	/** 効果で ユニットを 出す（slot を 指定しなければ 前列 → 後列の 順） */
	summon(s: Side, id: string, slot?: number): Ref | null {
		const f = this.p[s].field;
		const at =
			slot !== undefined && !f[slot] ? slot : SUMMON_ORDER.find((i) => !f[i]);
		if (at === undefined) return null;
		f[at] = this.makeUnit(id);
		this.ev({ k: "summon", ref: { s, i: at }, id, hand: false });
		return { s, i: at };
	}

	/** 正面の 敵ユニット（前列が いれば 前列、いなければ 後列） */
	facing(s: Side, slot: number): Ref | null {
		const o = other(s);
		const l = laneOf(slot);
		if (this.p[o].field[l]) return { s: o, i: l };
		if (this.p[o].field[l + 3]) return { s: o, i: l + 3 };
		return null;
	}

	/** となりの 列の 味方ユニット（前列・後列とも） */
	neighbors(s: Side, slot: number): Ref[] {
		const l = laneOf(slot);
		return this.units(s).filter((r) => Math.abs(laneOf(r.i) - l) === 1);
	}

	/** 占い：どちらかが ランダムで 起きる */
	fortune(c: Ctx, a: Effect, b: Effect): void {
		const which = this.rand() < 0.5 ? 0 : 1;
		this.fortunes++;
		this.ev({ k: "fortune", side: c.side, which, id: this.source });
		this.say(`占い…${which === 0 ? "上" : "下"}の 効果！`);
		(which === 0 ? a : b)(this, c);
	}

	/** 倒れた ユニットを 片づけ、さいご の 効果を 起こす。勝ち負けも ここで きめる */
	resolve(): void {
		for (let guard = 0; guard < 20; guard++) {
			const dead: { s: Side; i: number; u: Unit }[] = [];
			for (const s of [this.cur, other(this.cur)] as Side[])
				this.p[s].field.forEach((u, i) => {
					if (u && u.hp <= 0) dead.push({ s, i, u });
				});
			if (!dead.length) break;
			for (const d of dead) {
				this.p[d.s].field[d.i] = null;
				this.ev({ k: "die", ref: { s: d.s, i: d.i }, id: d.u.id });
			}
			for (const d of dead) {
				if (d.u.silenced) continue;
				this.source = d.u.id;
				card(d.u.id).death?.(this, { side: d.s, slot: d.i });
			}
		}
		const a = this.p[0].hp <= 0;
		const b = this.p[1].hp <= 0;
		if (a && b) this.winner = 2;
		else if (a) this.winner = 1;
		else if (b) this.winner = 0;
	}
}
