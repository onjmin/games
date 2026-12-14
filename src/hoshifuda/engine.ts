/**
 * 星札デュエルのルール（画面とは切りはなした純粋な状態と手つづき）。
 * CPUはこの Game を clone() して先をためして手をえらぶ（ai.ts）。
 *
 * 盤面：おたがい前列3マス（0〜2）・後列3マス（3〜5）。列（lane）はマス % 3。
 * - ブロック：同じ列の前列にユニットがいると、後列のユニットは攻撃されない。
 * - ウォール：3つの列すべてにユニットがいると、リーダーは攻撃されない。
 *   どちらも「攻撃」だけを防ぐ（特技・効果は届く）。ねらい撃ちは両方を無視する。
 * - におうだち：前列ににおうだちのユニットがいれば、攻撃はそれを狙うしかない（ねらい撃ちは無視できる）。
 * - 貫通：前列のユニットを攻撃すると、後ろのユニットにも同じダメージ。
 * - 毒：毒のユニットがダメージを与えた相手は毒状態になり、毎ターン終了時に1ダメージを受ける。
 *
 * MP：最大MPは毎ターン1増える（10まで）。効果で「このターンだけMPを増やす」「最大MPを増やす（空のMPがふえる）」こともある。
 * 踏み倒し：山札や手札から効果でユニットを出すときは、コストを払わず召喚時の効果も起きない。
 * ぬすむ：相手の山札のランダムなカード1枚のコピーを手札に加える。
 * 武器：リーダーが攻撃するたびに回数が1へり、0で壊れる。武器の「攻撃時」はリーダーの攻撃で起き、「死亡時」は壊れたときに起きる。
 * コストを変えるユニット（tax）：前列にいる間、おたがいの手札のカードのコストが変わる（costOf）。封印や後列では効かない。
 * 手札に戻す：死亡時の効果は起きず、元のコストのカードとして持ち主の手札に入る（手札がいっぱいなら燃える）。
 */

import { CARDS, SKILLS } from "./cards";

export type Side = 0 | 1;
export type Rarity = "N" | "R" | "SR" | "LR";
export type Cls = "sw" | "mg" | "pr" | "bt" | "mk" | "mc" | "th" | "as";
export type Kw =
	| "taunt"
	| "haste"
	| "pierce"
	| "snipe"
	| "double"
	| "stealth"
	| "poison"
	| "metal";

export const KW_NAME: Record<Kw, string> = {
	taunt: "におうだち",
	haste: "速攻",
	pierce: "貫通",
	snipe: "ねらい撃ち",
	double: "2回攻撃",
	stealth: "ステルス",
	poison: "毒",
	metal: "メタルボディ",
};

/** 盤面のユニットにつけるキーワードのアイコン */
export const KW_ICON: Record<Kw, string> = {
	taunt: "🛡️",
	haste: "💨",
	pierce: "🔱",
	snipe: "🎯",
	double: "⚔️",
	stealth: "👻",
	poison: "🧪",
	metal: "🔩",
};

export const KW_HELP: Record<Kw, string> = {
	taunt: "前列にいる間、相手はにおうだちのユニットしか攻撃できない",
	haste: "出したターンに攻撃できる",
	pierce:
		"前列のユニットを攻撃すると、その後ろのユニットにも同じダメージを与える",
	snipe: "ブロック・ウォール・におうだちを無視して、攻撃する相手を選べる",
	double: "1ターンに2回攻撃できる",
	stealth: "自分から攻撃するまで、相手の攻撃や特技の対象にならない",
	poison: "ダメージを与えたユニットを毒にする（毒：毎ターン終了時に1ダメージ）",
	metal: "3以下のダメージを1にする",
};

/** マスかリーダー（i = -1） */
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
	/** ユニットの効果ならそのユニット */
	uid?: number;
	/** ユニットのいる（いた）マス */
	slot?: number;
	target?: Ref;
	/** spellHit のとき、ねらってきた特技 */
	spell?: string;
}

export type Effect = (g: Game, c: Ctx) => void;

/** 拡張パック（そのパックからだけ出るカード） */
export type CardSet = "inmu" | "cookie";

export interface CardDef {
	id: string;
	name: string;
	cls: Cls | "neutral";
	/** 拡張パックのカード。ないものは基本の「星札パック」から出る */
	set?: CardSet;
	type: "unit" | "spell" | "weapon";
	cost: number;
	atk?: number;
	hp?: number;
	/** 武器の使用回数 */
	dur?: number;
	/** 武器：リーダーが攻撃したときに受ける反撃ダメージをこの数だけ減らす */
	guard?: number;
	kw?: Kw[];
	/** 効果の説明（キーワードは自動で前につく） */
	text?: string;
	icon: string;
	/** レアリティ（コモン・レア・スーパーレア・レジェンドレア）。効果で出るユニットにはない（レジェンドレアのカットインつきトークンは LR で飾る） */
	rarity?: Rarity;
	/** レジェンドレアか（cards.ts が rarity からつける。デッキに1枚まで・召喚のカットイン） */
	legend?: boolean;
	token?: boolean;
	/** 特技は必須。ユニットの召喚時効果は狙う相手がいなければ不発 */
	target?: TargetKind;
	play?: Effect;
	/** 死亡時（武器は壊れたとき） */
	death?: Effect;
	turnEnd?: Effect;
	turnStart?: Effect;
	/** どちらのプレイヤーのターンでも、ターン終了時（c.side は持ち主。ターンを終えたのは g.cur） */
	anyTurnEnd?: Effect;
	/** turnStart・turnEnd・anyTurnEnd は1度だけ起きる */
	once?: boolean;
	/** 前列にいる間、おたがいの手札のユニット・特技のコストをこれだけ変える */
	tax?: { unit?: number; spell?: number };
	/** HPが減っていない間は攻撃できない */
	calm?: boolean;
	/** 攻撃できない */
	noAttack?: boolean;
	/** 攻撃されたとき（攻撃と反撃のあと、生きていれば。c.side は持ち主） */
	attacked?: Effect;
	/** 場にいる間、味方 r が受けるダメージの上限（me はこのユニット。null なら変えない） */
	shield?: (g: Game, me: Ref, r: Ref) => number | null;
	/** 場にいる間、おたがいの回復は、回復するはずだった数のダメージになる */
	healHurts?: boolean;
	/** 相手の特技が味方ユニットをねらうとき、かわりにこのユニットがねらわれる */
	magnet?: boolean;
	/** 相手の特技でねらわれたとき（c.spell はその特技） */
	spellHit?: Effect;
	onAttack?: Effect;
	/** 自分が特技を使うたび（特技の効果のあと） */
	onSpell?: Effect;
	/** ほかの味方ユニットが出るたび（c.target は出たユニットのマス） */
	allySummon?: Effect;
	/** CPUの見つもりに足す値（毎ターンの効果など） */
	aiValue?: number;
	/** CPUの見つもり：前列にいるときにさらに足す値 */
	aiFront?: number;
	/** CPUの見つもり：持ち主の次のターンのはじめに、ほかのユニットがみな倒れる（once の効果がまだ起きていない間） */
	aiWipe?: boolean;
	/** 系統（見た目の似たモンスターのなかま。cards.ts の KIN）。トークン以外のユニットは必須 */
	kin?: string;
	/** マナレシオの基準をわざと外す理由（scripts/check-cards.ts がこのカードを調べない） */
	ratioOk?: string;
	/** オリカの絵・大きな絵・召喚ボイス（外部URLか data: URI） */
	art?: string;
	/** レジェンドレアにかかわるカード（レジェンドレアが出すトークン・特技）。レジェンドレアと同じカットインと演出 */
	cutin?: boolean;
	bigArt?: string;
	voice?: string;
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
	/** 毒状態（毎ターン終了時に1ダメージ） */
	poisoned: boolean;
	/** 1度だけの効果（once）がもう起きた */
	used: boolean;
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
	/** このターン、MPでテンションをためた（1ターンに1回） */
	tensionUp: boolean;
	/** このターン、テンションスキルを使った（1ターンに1回。ためたのと同じターンでも使える） */
	skillUsed: boolean;
	deck: string[];
	hand: HandCard[];
	field: (Unit | null)[];
	weapon: { id: string; atk: number; dur: number } | null;
	tempAtk: number;
	/** このターン、リーダーの攻撃が貫通 */
	tempPierce: boolean;
	/** このターンに使った特技の数 */
	spells: number;
	leaderAttacks: number;
	fatigue: number;
	/** 次の自分のターン、MPがこれだけ減る */
	manaDown: number;
}

/**
 * 画面の演出にわたす出来事。snap はその出来事の直後の状態（画面はこれを1つずつ描いて動かす）。
 * CPUの試算中（quiet）は作らない。
 */
export type Ev = (
	| { k: "dmg"; ref: Ref; n: number }
	| { k: "heal"; ref: Ref; n: number }
	| { k: "die"; ref: Ref; id: string }
	| { k: "metal"; ref: Ref }
	| { k: "guard"; ref: Ref }
	| { k: "poisoned"; ref: Ref }
	| {
			k: "play";
			side: Side;
			id: string;
			h: number;
			slot?: number;
			target?: Ref;
	  }
	| { k: "summon"; ref: Ref; id: string; hand: boolean; cheat?: boolean }
	/** ユニットの効果（召喚時・死亡時・攻撃時・特技を使うたび・ターンのはじめ／おわり）が起きた */
	| { k: "trig"; side: Side; id: string }
	/** max：最大MPがふえた（でなければこのターンのMP） */
	| { k: "mana"; side: Side; n: number; max: boolean }
	/** 手札にカードが加わった（from：deck＝相手の山札からぬすんだ・hand＝相手の手札からうばった） */
	| { k: "give"; side: Side; id: string; from?: "deck" | "hand" }
	| { k: "cost"; side: Side; n: number }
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
	/** ユニットが持ち主の手札に戻った */
	| { k: "bounce"; ref: Ref; id: string }
	/** ユニットが別のユニットに変わった */
	| { k: "transform"; ref: Ref; id: string }
	/** side の前列と後列が入れかわった */
	| { k: "swap"; side: Side }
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
/**
 * 効果で出すユニットの置き場の順。ライバルズの「上段前列、中段前列、下段前列、上段後列、中段後列、下段後列」
 * （gamebiz 2017-06-08 https://gamebiz.jp/news/186417 ）を、縦向きの盤面で上段＝左として置きかえたもの
 */
export const SUMMON_ORDER = [0, 1, 2, 3, 4, 5];

export const card = (id: string): CardDef => {
	const c = CARDS[id];
	if (!c) throw new Error(`カードがない: ${id}`);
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
	tensionUp: false,
	skillUsed: false,
	deck: [...deck],
	hand: [],
	field: [null, null, null, null, null, null],
	weapon: null,
	tempAtk: 0,
	tempPierce: false,
	spells: 0,
	leaderAttacks: 0,
	fatigue: 0,
	manaDown: 0,
});

export class Game {
	p: [Player, Player];
	cur: Side = 0;
	first: Side = 0;
	turn = 0;
	seed: number;
	/** null＝つづく・0/1＝勝った側・2＝引き分け */
	winner: Side | 2 | null = null;
	uidSeq = 1;
	events: Ev[] = [];
	log: string[] = [];
	/** CPUの試算中は記録をへらす */
	quiet = false;
	/** 占いの回数（演出用） */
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
	/** いま効果を起こしているカード（占いの演出で文を出すため） */
	source = "";

	// ───────── はじまり ─────────

	/** 山札をまぜて先攻・後攻をきめ、手札をくばる（マリガンはこのあと） */
	setup(first?: Side): void {
		for (const p of this.p) this.shuffle(p.deck);
		this.first = first ?? (this.rand() < 0.5 ? 0 : 1);
		const second = other(this.first);
		for (let i = 0; i < 3; i++) this.drawRaw(this.first);
		for (let i = 0; i < 4; i++) this.drawRaw(second);
		// 後攻は4枚とテンション2から。マリガンのあと「星のしずく」ももらう（ライバルズと同じ。RESEARCH.md）
		this.p[second].tension = 2;
	}

	/** えらんだ手札を山札にもどし、同じ枚数引きなおす */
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
		this.giveHand(other(this.first), "t_star_water");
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
	/** 生きているユニットのマス */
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
	/** 3つの列すべてにユニットがいる */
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
	/** 手札のカードの今のコスト（前列にいる tax のユニットのぶんを足す） */
	costOf(_s: Side, h: HandCard): number {
		const d = card(h.id);
		const kind =
			d.type === "unit" ? "unit" : d.type === "spell" ? "spell" : null;
		let n = h.cost;
		if (kind)
			for (const p of this.p)
				for (let i = 0; i < 3; i++) {
					const u = p.field[i];
					if (u && u.hp > 0 && !u.silenced) n += card(u.id).tax?.[kind] ?? 0;
				}
		return Math.max(0, n);
	}

	/** 効果でねらえる相手 */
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
		if (this.calm(u)) return false;
		if (card(u.id).noAttack && !u.silenced) return false;
		if (u.attacks >= (this.has(u, "double") ? 2 : 1)) return false;
		if (u.sick && !this.has(u, "haste")) return false;
		return true;
	}
	/** HPが減っていないので攻撃できない（calm） */
	calm(u: Unit): boolean {
		return !u.silenced && !!card(u.id).calm && u.hp >= u.maxHp;
	}
	canLeaderAttack(s: Side): boolean {
		const p = this.p[s];
		return this.leaderAtk(s) > 0 && p.leaderAttacks < 1;
	}

	/** 攻撃でねらえる相手（from：マス・-1＝リーダー） */
	attackTargets(s: Side, from: number): Ref[] {
		const o = other(s);
		const snipe = from >= 0 && this.has(this.p[s].field[from] as Unit, "snipe");
		const reach = this.units(o).filter((r) => {
			const u = this.unitAt(r) as Unit;
			if (this.has(u, "stealth")) return false;
			return snipe || !this.blocked(o, r.i);
		});
		const taunts = reach.filter(
			(r) => isFront(r.i) && this.has(this.unitAt(r) as Unit, "taunt"),
		);
		if (taunts.length && !snipe) return taunts;
		if (snipe || !this.wall(o)) reach.push({ s: o, i: -1 });
		return reach;
	}

	/** いまえらべる手すべて（CPUと画面の両方がつかう） */
	legal(): Action[] {
		if (this.winner !== null) return [];
		const s = this.cur;
		const p = this.p[s];
		const out: Action[] = [];
		const seen = new Set<string>();
		p.hand.forEach((h, idx) => {
			const cost = this.costOf(s, h);
			if (cost > p.mana) return;
			const key = `${h.id}:${cost}`;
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
		if (p.tension >= MAX_TENSION) {
			if (!p.skillUsed) {
				const sk = SKILLS[p.cls];
				if (sk.target)
					for (const target of this.targets(s, sk.target))
						out.push({ t: "tension", target });
				else out.push({ t: "tension" });
			}
		} else if (!p.tensionUp && p.mana >= 1) out.push({ t: "tension" });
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
		p.tensionUp = false;
		p.skillUsed = false;
		p.spells = 0;
		p.leaderAttacks = 0;
		for (const u of p.field)
			if (u) {
				u.sick = false;
				u.attacks = 0;
			}
		this.ev({ k: "turn", side: s });
		if (p.manaDown > 0) {
			const n = Math.min(p.manaDown, p.mana);
			p.manaDown = 0;
			if (n > 0) {
				p.mana -= n;
				this.ev({ k: "mana", side: s, n: -n, max: false });
			}
		}
		this.draw(s, 1);
		this.trigger(s, "turnStart");
		this.resolve();
	}

	private endTurn(): void {
		const s = this.cur;
		this.trigger(s, "turnEnd");
		this.resolve();
		if (this.winner !== null) return;
		// どちらのターンでも起きる効果（ターンを終えた側のユニットから）
		this.trigger(s, "anyTurnEnd");
		this.trigger(other(s), "anyTurnEnd");
		this.resolve();
		if (this.winner !== null) return;
		// 毒：おたがいの毒状態のユニットに1ダメージ
		for (const side of [s, other(s)])
			this.p[side].field.forEach((u, i) => {
				if (u?.poisoned && u.hp > 0) this.dmg({ s: side, i }, 1);
			});
		this.resolve();
		if (this.winner !== null) return;
		const p = this.p[s];
		for (const u of p.field) if (u) u.frozen = false;
		p.tempAtk = 0;
		p.tempPierce = false;
		if (this.turn >= TURN_LIMIT) {
			this.winner = 2;
			this.say("ターンの上限。引き分け");
			return;
		}
		this.cur = other(s);
		this.beginTurn();
	}

	private trigger(s: Side, key: "turnStart" | "turnEnd" | "anyTurnEnd"): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter((x) => x.u && !x.u.silenced && card(x.u.id)[key]);
		for (const { u, i } of list) {
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			const d = card(u.id);
			if (d.once) {
				if (u.used) continue;
				u.used = true;
			}
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			d[key]?.(this, { side: s, uid: u.uid, slot: i });
			if (this.winner !== null) return;
		}
	}

	private playCard(h: number, slot?: number, target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		const hc = p.hand[h];
		if (!hc) return;
		const cost = this.costOf(s, hc);
		if (cost > p.mana) return;
		const d = card(hc.id);
		if (d.type === "unit" && (slot === undefined || p.field[slot])) return;
		p.mana -= cost;
		p.hand.splice(h, 1);
		// 相手の「特技を引きよせる」ユニットがいれば、ねらいがそちらへ移る
		let magnet: Unit | null = null;
		if (d.type === "spell" && target && target.i >= 0 && target.s !== s) {
			const m = this.units(target.s).find((r) => {
				const u = this.unitAt(r);
				return !!u && !u.silenced && !!card(u.id).magnet;
			});
			if (m && m.i !== target.i) {
				target = m;
				magnet = this.unitAt(m);
			}
		}
		this.ev({ k: "play", side: s, id: d.id, h, slot, target });
		if (magnet) this.ev({ k: "trig", side: other(s), id: magnet.id });
		this.say(`${s === 0 ? "あなた" : "CPU"}：${d.name}`);
		this.source = d.id;
		if (d.type === "unit" && slot !== undefined) {
			const u = this.makeUnit(d.id);
			p.field[slot] = u;
			this.ev({ k: "summon", ref: { s, i: slot }, id: d.id, hand: true });
			if (d.play && (!d.target || target)) {
				this.ev({ k: "trig", side: s, id: d.id });
				d.play(this, { side: s, uid: u.uid, slot, target });
			}
			this.triggerSummon(s, slot);
		} else if (d.type === "weapon") {
			this.equip(s, d.id);
			d.play?.(this, { side: s, target });
		} else {
			const hit =
				target && target.i >= 0 && target.s !== s ? this.unitAt(target) : null;
			d.play?.(this, { side: s, target });
			const hr = hit ? this.findUid(hit.uid) : null;
			if (hit && hr && !hit.silenced && card(hit.id).spellHit) {
				this.source = hit.id;
				this.ev({ k: "trig", side: hr.s, id: hit.id });
				card(hit.id).spellHit?.(this, {
					side: hr.s,
					uid: hit.uid,
					slot: hr.i,
					spell: d.id,
				});
			}
			p.spells++;
			this.resolve();
			this.triggerSpell(s);
		}
		this.resolve();
	}

	/** 特技を使ったあと、味方ユニットの「特技を使うたび」を起こす */
	private triggerSpell(s: Side): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter((x) => x.u && !x.u.silenced && card(x.u.id).onSpell);
		for (const { u, i } of list) {
			if (this.winner !== null) return;
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			card(u.id).onSpell?.(this, { side: s, uid: u.uid, slot: i });
			this.resolve();
		}
	}

	/** 味方ユニットが出たあと、ほかの味方の「味方ユニットが出るたび」を起こす */
	private triggerSummon(s: Side, at: number): void {
		const list = this.p[s].field
			.map((u, i) => ({ u, i }))
			.filter(
				(x) => x.i !== at && x.u && !x.u.silenced && card(x.u.id).allySummon,
			);
		const src = this.source;
		for (const { u, i } of list) {
			if (!u || u.hp <= 0 || this.p[s].field[i] !== u) continue;
			this.source = u.id;
			this.ev({ k: "trig", side: s, id: u.id });
			card(u.id).allySummon?.(this, {
				side: s,
				uid: u.uid,
				slot: i,
				target: { s, i: at },
			});
		}
		this.source = src;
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
			poisoned: false,
			used: false,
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
			p.leaderAttacks++;
			const w = p.weapon ? card(p.weapon.id) : null;
			if (w?.onAttack) {
				this.source = w.id;
				w.onAttack(this, { side: s, target: to });
			}
			const atk = this.leaderAtk(s);
			const tu = this.unitAt(to);
			this.dmg(to, atk);
			if (tu && isFront(to.i) && p.tempPierce) {
				const back: Ref = { s: to.s, i: to.i + 3 };
				if (this.unitAt(back)) this.dmg(back, atk);
			}
			if (tu) this.dmg(fromRef, tu.atk - (w?.guard ?? 0));
			if (p.weapon) {
				p.weapon.dur--;
				if (p.weapon.dur <= 0) this.breakWeapon(s);
			}
		} else {
			const u = p.field[from];
			if (!u || !this.canUnitAttack(s, from)) return;
			u.attacks++;
			u.kw = u.kw.filter((k) => k !== "stealth");
			if (!u.silenced && card(u.id).onAttack)
				this.ev({ k: "trig", side: s, id: u.id });
			if (!u.silenced)
				card(u.id).onAttack?.(this, {
					side: s,
					uid: u.uid,
					slot: from,
					target: to,
				});
			const tu = this.unitAt(to);
			this.dmg(to, u.atk, u.uid);
			// 貫通：後ろのユニットにも同じダメージ（反撃は攻撃した相手からだけ）
			if (tu && isFront(to.i) && this.has(u, "pierce")) {
				const back: Ref = { s: to.s, i: to.i + 3 };
				if (this.unitAt(back)) this.dmg(back, u.atk, u.uid);
			}
			if (tu) this.dmg(fromRef, tu.atk, tu.uid);
		}
		const hu = to.i >= 0 ? this.unitAt(to) : null;
		if (hu && hu.hp > 0 && !hu.silenced && card(hu.id).attacked) {
			this.source = hu.id;
			this.ev({ k: "trig", side: to.s, id: hu.id });
			card(hu.id).attacked?.(this, { side: to.s, uid: hu.uid, slot: to.i });
		}
		this.resolve();
	}

	private tension(target?: Ref): void {
		const s = this.cur;
		const p = this.p[s];
		if (p.tension >= MAX_TENSION) {
			const sk = SKILLS[p.cls];
			if (p.skillUsed || (sk.target && !target)) return;
			p.tension = 0;
			p.skillUsed = true;
			this.ev({ k: "skill", side: s, target });
			this.say(`${s === 0 ? "あなた" : "CPU"}：テンションスキル「${sk.name}」`);
			sk.run(this, { side: s, target });
		} else {
			if (p.tensionUp || p.mana < 1) return;
			p.mana--;
			p.tension++;
			p.tensionUp = true;
			this.ev({ k: "tension", side: s });
		}
		this.resolve();
	}

	// ───────── 効果の道具 ─────────

	/** ダメージ（src はダメージ元のユニット。毒の判定に使う） */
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
		for (const w of this.units(r.s)) {
			const wu = this.unitAt(w);
			if (!wu || wu.silenced || wu.hp <= 0) continue;
			const cap = card(wu.id).shield?.(this, w, r);
			if (cap != null && n > cap) n = cap;
		}
		if (n <= 0) {
			this.ev({ k: "guard", ref: r });
			return 0;
		}
		if (this.has(u, "metal") && n > 1 && n <= 3) {
			this.ev({ k: "metal", ref: r });
			n = 1;
		}
		u.hp -= n;
		this.ev({ k: "dmg", ref: r, n });
		if (src !== undefined && u.hp > 0 && !u.poisoned) {
			const sr = this.findUid(src);
			const su = sr ? this.unitAt(sr) : null;
			if (su && this.has(su, "poison")) {
				u.poisoned = true;
				this.ev({ k: "poisoned", ref: r });
			}
		}
		return n;
	}

	/** 場に「回復がダメージになる」ユニットがいるか */
	healHurts(): boolean {
		return ([0, 1] as const).some((s) =>
			this.p[s].field.some(
				(u) => !!u && u.hp > 0 && !u.silenced && !!card(u.id).healHurts,
			),
		);
	}

	heal(r: Ref, n: number): void {
		if (this.healHurts()) {
			const t = r.i < 0 ? this.p[r.s] : this.unitAt(r);
			const got = t ? Math.min(n, t.maxHp - t.hp) : 0;
			if (got > 0) this.dmg(r, got);
			return;
		}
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
					`${s === 0 ? "あなた" : "CPU"}の山札がない！${p.fatigue}ダメージ`,
				);
				this.dmg({ s, i: -1 }, p.fatigue);
				continue;
			}
			if (p.hand.length >= HAND_MAX) {
				this.ev({ k: "burn", side: s, id });
				this.say(`手札がいっぱいで${card(id).name}が燃えた`);
				continue;
			}
			p.hand.push({ id, cost: card(id).cost });
			this.ev({ k: "draw", side: s });
		}
	}

	/** 山札から特技を1枚引き、そのコストを変える（山札に特技がなければ何もしない） */
	drawSpell(s: Side, costDelta = 0): void {
		const p = this.p[s];
		const i = p.deck.findIndex((id) => card(id).type === "spell");
		if (i < 0) return;
		const [id] = p.deck.splice(i, 1);
		if (p.hand.length >= HAND_MAX) {
			this.ev({ k: "burn", side: s, id });
			this.say(`手札がいっぱいで${card(id).name}が燃えた`);
			return;
		}
		p.hand.push({ id, cost: Math.max(0, card(id).cost + costDelta) });
		this.ev({ k: "draw", side: s });
	}

	/** 武器を装備する（いま持っている武器はそのまま捨てる） */
	equip(s: Side, id: string): void {
		const d = card(id);
		this.p[s].weapon = { id, atk: d.atk ?? 0, dur: d.dur ?? 1 };
		this.ev({ k: "weapon", side: s, id });
	}

	/** 武器が壊れる（死亡時の効果が起きる） */
	breakWeapon(s: Side): void {
		const w = this.p[s].weapon;
		if (!w) return;
		this.p[s].weapon = null;
		this.source = w.id;
		card(w.id).death?.(this, { side: s });
	}

	giveHand(s: Side, id: string, costDelta = 0, from?: "deck" | "hand"): void {
		const p = this.p[s];
		if (p.hand.length >= HAND_MAX) return;
		p.hand.push({ id, cost: Math.max(0, card(id).cost + costDelta) });
		this.ev({ k: "give", side: s, id, from });
	}

	/** ぬすむ：相手の山札のランダムなカード1枚のコピーを手札に加える */
	steal(s: Side): void {
		const id = this.pick(this.p[other(s)].deck);
		if (id) this.giveHand(s, id, 0, "deck");
	}

	/** 相手の手札からランダムに1枚うばう */
	snatch(s: Side): void {
		const o = this.p[other(s)];
		if (!o.hand.length) return;
		const [h] = o.hand.splice(Math.floor(this.rand() * o.hand.length), 1);
		this.giveHand(s, h.id, 0, "hand");
	}

	/** このターンだけMPを増やす */
	gainMana(s: Side, n: number): void {
		const p = this.p[s];
		const got = Math.min(n, MAX_MANA - p.mana);
		if (got <= 0) return;
		p.mana += got;
		this.ev({ k: "mana", side: s, n: got, max: false });
	}

	/** 最大MPを増やす（ふえたMPは次のターンから使える） */
	rampMana(s: Side, n: number): void {
		const p = this.p[s];
		const got = Math.min(n, MAX_MANA - p.maxMana);
		if (got <= 0) return;
		p.maxMana += got;
		this.ev({ k: "mana", side: s, n: got, max: true });
	}

	/** 手札のカードのコストを下げる */
	discount(s: Side, n: number, ok: (d: CardDef) => boolean): void {
		let hit = false;
		for (const h of this.p[s].hand)
			if (h.cost > 0 && ok(card(h.id))) {
				h.cost = Math.max(0, h.cost - n);
				hit = true;
			}
		if (hit) this.ev({ k: "cost", side: s, n });
	}

	/** 効果でユニットを出す（slot を指定しなければ前列→後列の順）。cheat：山札・手札からの踏み倒し */
	summon(s: Side, id: string, slot?: number, cheat = false): Ref | null {
		const f = this.p[s].field;
		const at =
			slot !== undefined && !f[slot] ? slot : SUMMON_ORDER.find((i) => !f[i]);
		if (at === undefined) return null;
		f[at] = this.makeUnit(id);
		this.ev({ k: "summon", ref: { s, i: at }, id, hand: false, cheat });
		this.triggerSummon(s, at);
		return { s, i: at };
	}

	/** 山札から条件に合うユニットをランダムに1体出す（召喚時の効果は起きない） */
	summonFromDeck(s: Side, ok: (d: CardDef) => boolean = () => true): void {
		const p = this.p[s];
		if (!this.emptySlots(s).length) return;
		const idx = p.deck
			.map((id, i) => ({ d: card(id), i }))
			.filter((x) => x.d.type === "unit" && ok(x.d));
		const got = this.pick(idx);
		if (!got) return;
		p.deck.splice(got.i, 1);
		this.summon(s, got.d.id, undefined, true);
	}

	/** 手札のいちばんコストが高いユニットを出す（召喚時の効果は起きない） */
	summonFromHand(s: Side): void {
		const p = this.p[s];
		if (!this.emptySlots(s).length) return;
		let best = -1;
		p.hand.forEach((h, i) => {
			const d = card(h.id);
			if (d.type !== "unit") return;
			if (best < 0 || d.cost > card(p.hand[best].id).cost) best = i;
		});
		if (best < 0) return;
		const [h] = p.hand.splice(best, 1);
		this.summon(s, h.id, undefined, true);
	}

	/** ユニットを持ち主の手札に戻す（死亡時の効果は起きない。手札がいっぱいなら燃える） */
	bounce(r: Ref): void {
		const u = this.unitAt(r);
		if (!u) return;
		const p = this.p[r.s];
		p.field[r.i] = null;
		if (p.hand.length >= HAND_MAX) {
			this.ev({ k: "die", ref: r, id: u.id });
			this.ev({ k: "burn", side: r.s, id: u.id });
			return;
		}
		p.hand.push({ id: u.id, cost: card(u.id).cost });
		this.ev({ k: "bounce", ref: r, id: u.id });
	}

	/** ユニットを別のユニットに変える（同じマス。出したばかりかどうかはひきつぐ） */
	transform(r: Ref, id: string): void {
		const u = this.unitAt(r);
		if (!u) return;
		const n = this.makeUnit(id);
		n.sick = u.sick;
		this.p[r.s].field[r.i] = n;
		this.ev({ k: "transform", ref: r, id });
	}

	/** s の側の前列と後列のユニットを入れかえる */
	swapRows(s: Side): void {
		const f = this.p[s].field;
		for (let l = 0; l < 3; l++) [f[l], f[l + 3]] = [f[l + 3], f[l]];
		this.ev({ k: "swap", side: s });
	}

	/** r のユニットを、同じ列の前列と後列で入れかえる（もう片方のマスが空ならそこへ動く） */
	swapLane(r: Ref): void {
		const f = this.p[r.s].field;
		const l = laneOf(r.i);
		[f[l], f[l + 3]] = [f[l + 3], f[l]];
		this.ev({ k: "swap", side: r.s });
	}

	/** s の次のターンのMPを減らす */
	manaDown(s: Side, n: number): void {
		this.p[s].manaDown += n;
	}

	/** 正面の敵ユニット（前列がいれば前列、いなければ後列） */
	facing(s: Side, slot: number): Ref | null {
		const o = other(s);
		const l = laneOf(slot);
		if (this.p[o].field[l]) return { s: o, i: l };
		if (this.p[o].field[l + 3]) return { s: o, i: l + 3 };
		return null;
	}

	/** となりの列の味方ユニット（前列・後列とも） */
	neighbors(s: Side, slot: number): Ref[] {
		const l = laneOf(slot);
		return this.units(s).filter((r) => Math.abs(laneOf(r.i) - l) === 1);
	}

	/** 占い：どちらかがランダムで起きる */
	fortune(c: Ctx, a: Effect, b: Effect): void {
		const which = this.rand() < 0.5 ? 0 : 1;
		this.fortunes++;
		this.ev({ k: "fortune", side: c.side, which, id: this.source });
		this.say(`占い…${which === 0 ? "上" : "下"}の効果！`);
		(which === 0 ? a : b)(this, c);
	}

	/** 倒れたユニットを片づけ、死亡時の効果を起こす。勝ち負けもここできめる */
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
				if (card(d.u.id).death) this.ev({ k: "trig", side: d.s, id: d.u.id });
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
