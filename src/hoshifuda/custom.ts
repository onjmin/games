// オリカ作成（デバッグ用）。開発サーバー（pnpm dev）のときだけ main.ts から読みこまれ、ビルドには入らない。
// カードは JSON で書く。絵と音声は外部URL・PCのファイルのパス・data: URI（ファイルを選ぶと埋めこめる）。
// PCのファイルは開発サーバーの /__localfile から読む（vite-local-file.ts）。
// 反映した JSON は localStorage に保存し、起動のたびにカードとして登録する。

import "./custom.css";
import { CARD_LIST, CARDS, DECKS, LEADERS, leaderOf } from "./cards";
import {
	type CardDef,
	type Cls,
	type Ctx,
	type Effect,
	type Game,
	KW_NAME,
	type Kw,
	type Rarity,
	type Ref,
	type Side,
	type TargetKind,
} from "./engine";
import type { TestRun } from "./main";
import { DECK_SIZE, maxCopies, type Profile } from "./save";
import { se } from "./sound";
import { bigCardHtml, esc } from "./view";

export interface CustomHost {
	app: HTMLElement;
	prof: Profile;
	save: () => void;
	back: () => void;
	test: (t: TestRun) => void;
}

const KEY = "hoshifuda:custom";
const DRAFT_KEY = "hoshifuda:custom-draft";
/** オリカのidにつける頭（もとのカードとかぶらないように） */
const PREFIX = "x_";

// ───────── JSON の形 ─────────

interface Step {
	do?: string;
	to?: string;
	n?: number;
	atk?: number;
	hp?: number;
	kw?: string;
	id?: string;
	side?: string;
	minCost?: number;
	only?: string;
}

const TRIGGERS = [
	"play",
	"death",
	"turnStart",
	"turnEnd",
	"attack",
	"spell",
] as const;
type Trigger = (typeof TRIGGERS)[number];

const TRIGGER_LABEL: Record<Trigger, string> = {
	play: "召喚時：",
	death: "死亡時：",
	turnStart: "自分のターン開始時：",
	turnEnd: "自分のターン終了時：",
	attack: "攻撃時：",
	spell: "自分が特技を使うたび：",
};

const TARGET_NAME: Record<TargetKind, string> = {
	enemy: "敵1体",
	enemyUnit: "敵ユニット1体",
	enemyFrontUnit: "敵の前列のユニット1体",
	frontUnit: "前列のユニット1体",
	damagedEnemyUnit: "ダメージを受けた敵ユニット1体",
	ally: "味方1体",
	allyUnit: "味方ユニット1体",
	anyUnit: "ユニット1体",
	any: "だれか1体",
	betAlly: "BETをもつ味方ユニット1体",
};

const opp = (s: Side): Side => (s === 0 ? 1 : 0);
const leader = (s: Side): Ref => ({ s, i: -1 });

/** to に書けるもの（名前は説明文につかう） */
const TO: Record<
	string,
	{ name: string; unitOnly?: boolean; refs: (g: Game, c: Ctx) => Ref[] }
> = {
	target: { name: "", refs: (_g, c) => (c.target ? [c.target] : []) },
	self: {
		name: "自分",
		unitOnly: true,
		refs: (g, c) => {
			const r = c.uid !== undefined ? g.findUid(c.uid) : null;
			return r ? [r] : [];
		},
	},
	myLeader: { name: "自分のリーダー", refs: (_g, c) => [leader(c.side)] },
	enemyLeader: { name: "敵リーダー", refs: (_g, c) => [leader(opp(c.side))] },
	enemyUnits: { name: "敵ユニット全員", refs: (g, c) => g.units(opp(c.side)) },
	allyUnits: { name: "味方ユニット全員", refs: (g, c) => g.units(c.side) },
	otherAllies: {
		name: "ほかの味方ユニット全員",
		refs: (g, c) => g.units(c.side).filter((r) => g.unitAt(r)?.uid !== c.uid),
	},
	allUnits: {
		name: "すべてのユニット",
		refs: (g, c) => [...g.units(c.side), ...g.units(opp(c.side))],
	},
	enemies: {
		name: "敵全員",
		refs: (g, c) => [...g.units(opp(c.side)), leader(opp(c.side))],
	},
	randomEnemy: {
		name: "ランダムな敵1体",
		refs: (g, c) => {
			const r = g.pick([...g.units(opp(c.side)), leader(opp(c.side))]);
			return r ? [r] : [];
		},
	},
	randomEnemyUnit: {
		name: "ランダムな敵ユニット1体",
		refs: (g, c) => {
			const r = g.pick(g.units(opp(c.side)));
			return r ? [r] : [];
		},
	},
	randomAllyUnit: {
		name: "ランダムな味方ユニット1体",
		refs: (g, c) => {
			const r = g.pick(g.units(c.side));
			return r ? [r] : [];
		},
	},
	facing: {
		name: "正面の敵ユニット",
		unitOnly: true,
		refs: (g, c) => {
			const r = c.slot !== undefined ? g.facing(c.side, c.slot) : null;
			return r ? [r] : [];
		},
	},
	neighbors: {
		name: "両隣の味方ユニット",
		unitOnly: true,
		refs: (g, c) => (c.slot !== undefined ? g.neighbors(c.side, c.slot) : []),
	},
};

const ACTS = [
	"dmg",
	"heal",
	"buff",
	"kw",
	"freeze",
	"sleep",
	"silence",
	"kill",
	"draw",
	"summon",
	"hand",
	"mana",
	"maxMana",
	"steal",
	"deckSummon",
	"discount",
] as const;
type Act = (typeof ACTS)[number];
/** 相手をえらぶ命令（to がいる） */
const NEEDS_TO: Act[] = [
	"dmg",
	"heal",
	"buff",
	"kw",
	"freeze",
	"sleep",
	"silence",
	"kill",
];

const KW_BY_NAME: Record<string, Kw> = Object.fromEntries(
	(Object.keys(KW_NAME) as Kw[]).flatMap((k) => [
		[k, k],
		[KW_NAME[k], k],
	]),
);
const TYPES: Record<string, CardDef["type"]> = {
	unit: "unit",
	spell: "spell",
	weapon: "weapon",
	ユニット: "unit",
	特技: "spell",
	武器: "weapon",
};
const CLASSES: Record<string, Cls | "neutral"> = {
	neutral: "neutral",
	共通: "neutral",
	...Object.fromEntries(
		LEADERS.flatMap((l) => [
			[l.cls, l.cls],
			[l.job, l.cls],
		]),
	),
};
const RARITIES: Rarity[] = ["N", "R", "SR", "LR"];

/** 自分の項目だけ引く（"constructor" などをはじく） */
const get = <T>(o: Record<string, T>, k: unknown): T | undefined =>
	Object.hasOwn(o, String(k)) ? o[String(k)] : undefined;
const isObj = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, lo: number, hi: number): v is number =>
	typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** PCのファイルのパス（C:\… ・ C:/… ・ \\サーバー\… ・ file:///…）なら、開発サーバーから読むURLにする */
const localUrl = (v: string): string | null => {
	let p: string | null = null;
	if (/^file:\/\//i.test(v)) {
		p = decodeURIComponent(v.replace(/^file:\/\/(localhost)?/i, ""));
		if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1);
	} else if (/^[A-Za-z]:[\\/]/.test(v) || v.startsWith("\\\\")) p = v;
	return p ? `/__localfile?p=${encodeURIComponent(p)}` : null;
};

const IMAGE_RE = /^(https?:\/\/|data:image\/|blob:|\/|\.\.?\/)/;
const AUDIO_RE = /^(https?:\/\/|data:audio\/|blob:|\/|\.\.?\/)/;

/** 絵がないときの絵（アイコンを大きく） */
const fallbackArt = (icon: string, color: string): string =>
	`data:image/svg+xml,${encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs><radialGradient id="g" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#14112a"/></radialGradient></defs><rect width="256" height="256" fill="url(#g)"/><text x="128" y="168" font-size="128" text-anchor="middle">${esc(icon)}</text></svg>`,
	)}`;

/** JSON の中身をカードの配列としてとり出す（配列・{cards:[...]}・1枚だけ のどれでもよい） */
const rawList = (data: unknown): unknown[] =>
	Array.isArray(data)
		? data
		: isObj(data) && Array.isArray(data.cards)
			? data.cards
			: [data];

// ───────── 読みこみ ─────────

export interface Parsed {
	cards: CardDef[];
	errors: string[];
	/** PCのファイルを指しているところ（あるかどうかを反映のあとで確かめる） */
	files: { label: string; path: string; url: string }[];
}

export const parse = (src: string): Parsed => {
	let data: unknown;
	try {
		data = JSON.parse(src);
	} catch (e) {
		// "C:\Users…" のように \ を1つで書くと JSON として読めない
		const hint = /"[A-Za-z]:\\(?!\\)/.test(src)
			? `。パスの \\ は \\\\ と2つ重ねるか、/ で書く（例："C:/Users/me/a.png"）`
			: "";
		return {
			cards: [],
			errors: [`JSONとして読めない：${(e as Error).message}${hint}`],
			files: [],
		};
	}
	const raws = rawList(data);
	const errors: string[] = [];
	const cards: CardDef[] = [];
	const files: Parsed["files"] = [];

	// 先に id と名前を決める（召喚・手札に加えるで、ほかのオリカを指せるように）
	const ids = raws.map((r, i) => {
		const id = isObj(r) && typeof r.id === "string" && r.id ? r.id : `${i + 1}`;
		return id.startsWith(PREFIX) ? id : PREFIX + id;
	});
	const names = raws.map((r) => (isObj(r) ? String(r.name ?? "") : ""));
	/** id か名前からカードを探す（オリカ→もとのカードの順） */
	const findCard = (
		key: string,
	): { id: string; name: string; type?: string } | null => {
		const ci = ids.findIndex((x) => x === key || x === PREFIX + key);
		if (ci >= 0) {
			const r = raws[ci];
			return {
				id: ids[ci],
				name: names[ci],
				type: isObj(r) ? get(TYPES, r.type ?? "unit") : undefined,
			};
		}
		const ni = names.indexOf(key);
		if (ni >= 0) return findCard(ids[ni]);
		const d =
			(CARDS[key] && !key.startsWith(PREFIX) ? CARDS[key] : null) ??
			CARD_LIST.find((x) => x.name === key && !x.id.startsWith(PREFIX));
		return d ? { id: d.id, name: d.name, type: d.type } : null;
	};

	for (const [i, raw] of raws.entries()) {
		const where = `${i + 1}枚目${names[i] ? `（${names[i]}）` : ""}`;
		const err = (m: string) => errors.push(`${where}：${m}`);
		if (!isObj(raw)) {
			err("{ } で書く");
			continue;
		}
		const id = ids[i];
		if (!/^[\w-]+$/.test(id)) err("id は半角英数字・_・- だけ");
		if (ids.indexOf(id) !== i) err(`id「${id}」がほかのオリカとかぶっている`);
		const name = typeof raw.name === "string" ? raw.name.trim() : "";
		if (!name) err("name（名前）がない");
		const type = get(TYPES, raw.type ?? "unit");
		if (!type) err("type は unit・spell・weapon のどれか");
		const cls = get(CLASSES, raw.cls ?? "neutral");
		if (!cls)
			err(
				`cls は neutral・${LEADERS.map((l) => `${l.cls}（${l.job}）`).join("・")} のどれか`,
			);
		const token = raw.token === true;
		const rarity = String(raw.rarity ?? "N") as Rarity;
		if (!RARITIES.includes(rarity)) err("rarity は N・R・SR・LR のどれか");
		if (!isInt(raw.cost, 0, 10)) err("cost は 0〜10 の整数");
		if (type === "unit" || type === "weapon") {
			if (!isInt(raw.atk, 0, 99)) err("atk は 0〜99 の整数");
		}
		if (type === "unit" && !isInt(raw.hp, 1, 99)) err("hp は 1〜99 の整数");
		if (type === "weapon" && !isInt(raw.dur, 1, 9))
			err("dur（使える回数）は 1〜9 の整数");
		const kws: Kw[] = [];
		if (raw.kw !== undefined) {
			if (!Array.isArray(raw.kw)) err("kw は [ ] で書く");
			else
				for (const k of raw.kw) {
					const kw = get(KW_BY_NAME, k);
					if (kw) kws.push(kw);
					else err(`kw「${k}」はない`);
				}
			if (kws.length && type !== "unit") err("kw はユニットだけ");
		}
		let target: TargetKind | undefined;
		if (raw.target !== undefined) {
			target = String(raw.target) as TargetKind;
			if (!get(TARGET_NAME, target))
				err(`target は ${Object.keys(TARGET_NAME).join("・")} のどれか`);
		}
		const media = (key: string, re: RegExp, what: string) => {
			const v = raw[key];
			if (v === undefined || v === "") return undefined;
			const local = typeof v === "string" ? localUrl(v) : null;
			if (local && typeof v === "string") {
				files.push({ label: `${where}の${key}`, path: v, url: local });
				return local;
			}
			if (typeof v !== "string" || !re.test(v)) {
				err(`${key} は${what}`);
				return undefined;
			}
			return v;
		};
		const image = media(
			"image",
			IMAGE_RE,
			"画像のURL・PCのファイルのパス・data:image/… のどれか",
		);
		const bigImage = media(
			"bigImage",
			IMAGE_RE,
			"画像のURL・PCのファイルのパス・data:image/… のどれか",
		);
		const voice = media(
			"voice",
			AUDIO_RE,
			"音声のURL・PCのファイルのパス・data:audio/… のどれか",
		);

		// 効果
		const effects: Partial<Record<Trigger, Effect>> = {};
		const lines: string[] = [];
		for (const tr of TRIGGERS) {
			const steps = raw[tr];
			if (steps === undefined) continue;
			if (!Array.isArray(steps)) {
				err(`${tr} は [ ] で書く`);
				continue;
			}
			if (tr !== "play" && type !== "unit") err(`${tr} はユニットだけ`);
			const fns: Effect[] = [];
			const phrases: string[] = [];
			for (const [si, st] of (steps as unknown[]).entries()) {
				const e = (m: string) => err(`${tr} の${si + 1}つめ：${m}`);
				if (!isObj(st)) {
					e("{ } で書く");
					continue;
				}
				const s = st as Step;
				const act = s.do as Act;
				if (!ACTS.includes(act)) {
					e(`do は ${ACTS.join("・")} のどれか`);
					continue;
				}
				let toName = "";
				let refs: ((g: Game, c: Ctx) => Ref[]) | null = null;
				let unitsOnly = false;
				if (NEEDS_TO.includes(act)) {
					const to = get(TO, s.to);
					if (!to) {
						e(`to は ${Object.keys(TO).join("・")} のどれか`);
						continue;
					}
					if (to.unitOnly && type !== "unit") {
						e(`to「${s.to}」はユニットだけ`);
						continue;
					}
					if (s.to === "target") {
						if (tr === "attack") toName = "攻撃した相手";
						else if (tr === "play" && target) toName = TARGET_NAME[target];
						else {
							e(
								"to「target」は、カードに target を書いたときの play か、attack でつかう",
							);
							continue;
						}
					} else toName = to.name;
					refs = to.refs;
					unitsOnly = !["dmg", "heal"].includes(act);
				}
				const side = s.side === "enemy" ? "enemy" : "me";
				const sideOf = (c: Ctx): Side => (side === "me" ? c.side : opp(c.side));
				const each =
					(f: (g: Game, r: Ref) => void): Effect =>
					(g, c) => {
						for (const r of refs?.(g, c) ?? [])
							if (!unitsOnly || (r.i >= 0 && g.unitAt(r))) f(g, r);
					};
				switch (act) {
					case "dmg":
					case "heal": {
						if (!isInt(s.n, 1, 99)) {
							e("n は 1〜99 の整数");
							continue;
						}
						const n = s.n;
						fns.push(
							each((g, r) => (act === "dmg" ? g.dmg(r, n) : g.heal(r, n))),
						);
						phrases.push(
							act === "dmg" ? `${toName}に${n}ダメージ` : `${toName}を${n}回復`,
						);
						break;
					}
					case "buff": {
						const a = s.atk ?? 0;
						const h = s.hp ?? 0;
						if (!isInt(a, -99, 99) || !isInt(h, -99, 99) || (!a && !h)) {
							e("atk か hp に整数を書く");
							continue;
						}
						fns.push(each((g, r) => g.buff(r, a, h)));
						phrases.push(`${toName}に${sgn(a)}/${sgn(h)}`);
						break;
					}
					case "kw": {
						const k = get(KW_BY_NAME, s.kw);
						if (!k) {
							e(`kw「${s.kw}」はない`);
							continue;
						}
						fns.push(each((g, r) => g.addKw(r, k)));
						phrases.push(`${toName}が${KW_NAME[k]}を得る`);
						break;
					}
					case "freeze":
						fns.push(each((g, r) => g.freeze(r)));
						phrases.push(`${toName}を次のターン攻撃不能にする`);
						break;
					case "sleep":
						fns.push(each((g, r) => g.sleep(r)));
						phrases.push(`${toName}を眠らせる`);
						break;
					case "silence":
						fns.push(each((g, r) => g.silence(r)));
						phrases.push(`${toName}を封印する`);
						break;
					case "kill":
						fns.push(each((g, r) => g.kill(r)));
						phrases.push(`${toName}を倒す`);
						break;
					case "draw": {
						const n = s.n ?? 1;
						if (!isInt(n, 1, 9)) {
							e("n は 1〜9 の整数");
							continue;
						}
						fns.push((g, c) => g.draw(sideOf(c), n));
						phrases.push(
							`${side === "enemy" ? "相手は" : ""}カードを${n}枚引く`,
						);
						break;
					}
					case "summon":
					case "hand": {
						const f = findCard(String(s.id ?? ""));
						if (!f) {
							e(`id「${s.id ?? ""}」のカードがない`);
							continue;
						}
						if (act === "summon" && f.type !== "unit") {
							e("summon で出せるのはユニットだけ");
							continue;
						}
						const n = s.n ?? 1;
						if (!isInt(n, 1, 6)) {
							e("n は 1〜6 の整数");
							continue;
						}
						const cid = f.id;
						fns.push((g, c) => {
							for (let k = 0; k < n; k++)
								if (act === "summon") g.summon(sideOf(c), cid);
								else g.giveHand(sideOf(c), cid);
						});
						const count = n > 1 ? `${n}${act === "summon" ? "体" : "枚"}` : "";
						phrases.push(
							act === "summon"
								? `${side === "enemy" ? "相手の場に" : ""}「${f.name}」を${count}出す`
								: `${side === "enemy" ? "相手の" : ""}手札に「${f.name}」を${count}加える`,
						);
						break;
					}
					case "mana":
					case "maxMana":
					case "steal": {
						const n = s.n ?? 1;
						if (!isInt(n, 1, 9)) {
							e("n は 1〜9 の整数");
							continue;
						}
						fns.push((g, c) => {
							if (act === "mana") g.gainMana(c.side, n);
							else if (act === "maxMana") g.rampMana(c.side, n);
							else for (let k = 0; k < n; k++) g.steal(c.side);
						});
						phrases.push(
							act === "mana"
								? `このターン、MP+${n}`
								: act === "maxMana"
									? `最大MP+${n}`
									: n > 1
										? `ぬすむを${n}回`
										: "ぬすむ",
						);
						break;
					}
					case "deckSummon": {
						const min = s.minCost ?? 0;
						if (!isInt(min, 0, 10)) {
							e("minCost は 0〜10 の整数");
							continue;
						}
						fns.push((g, c) => g.summonFromDeck(c.side, (d) => d.cost >= min));
						phrases.push(
							`山札からランダムな${min ? `コスト${min}以上の` : ""}ユニット1体を出す`,
						);
						break;
					}
					case "discount": {
						const n = s.n ?? 1;
						const only = s.only ?? "all";
						if (!isInt(n, 1, 9)) {
							e("n は 1〜9 の整数");
							continue;
						}
						if (!["all", "unit", "spell"].includes(only)) {
							e("only は all・unit・spell のどれか");
							continue;
						}
						fns.push((g, c) =>
							g.discount(c.side, n, (d) => only === "all" || d.type === only),
						);
						const what =
							only === "unit"
								? "ユニット"
								: only === "spell"
									? "特技"
									: "カード";
						phrases.push(`手札の${what}すべてのコスト-${n}`);
						break;
					}
				}
			}
			if (fns.length) {
				effects[tr] = (g, c) => {
					for (const f of fns) f(g, c);
				};
				const label =
					tr === "play"
						? type === "unit"
							? TRIGGER_LABEL.play
							: type === "weapon"
								? "装備時："
								: ""
						: TRIGGER_LABEL[tr];
				lines.push(label + phrases.join("、"));
			}
		}
		if (raw.aiValue !== undefined && typeof raw.aiValue !== "number")
			err("aiValue は数");

		const icon = typeof raw.icon === "string" && raw.icon ? raw.icon : "⭐";
		const color = !cls || cls === "neutral" ? "#9aa0b4" : leaderOf(cls).color;
		const d: CardDef = {
			id,
			name,
			cls: cls ?? "neutral",
			type: type ?? "unit",
			cost: Number(raw.cost) || 0,
			icon,
			text:
				typeof raw.text === "string" ? raw.text : lines.join("。") || undefined,
			art: image ?? fallbackArt(icon, color),
			bigArt: bigImage,
			voice,
			target,
			play: effects.play,
			death: effects.death,
			turnStart: effects.turnStart,
			turnEnd: effects.turnEnd,
			onAttack: effects.attack,
			onSpell: effects.spell,
			aiValue: typeof raw.aiValue === "number" ? raw.aiValue : undefined,
		};
		if (token) d.token = true;
		else d.rarity = rarity;
		d.legend = !token && rarity === "LR";
		if (type === "unit") {
			d.atk = Number(raw.atk) || 0;
			d.hp = Number(raw.hp) || 1;
			if (kws.length) d.kw = kws;
		}
		if (type === "weapon") {
			d.atk = Number(raw.atk) || 0;
			d.dur = Number(raw.dur) || 1;
		}
		if (type === "spell" && !d.play) err("特技には play を書く");
		cards.push(d);
	}
	return { cards, errors, files };
};

// ───────── 登録 ─────────

let installed: string[] = [];

/** オリカをカード表に入れる（前に入れたものは外す） */
const install = (cards: CardDef[]) => {
	for (const id of installed) {
		delete CARDS[id];
		const i = CARD_LIST.findIndex((d) => d.id === id);
		if (i >= 0) CARD_LIST.splice(i, 1);
	}
	for (const d of cards) {
		CARDS[d.id] = d;
		CARD_LIST.push(d);
	}
	installed = cards.map((d) => d.id);
};

/** 持っている枚数とデッキをオリカに合わせる（オリカは最大枚数持っていることにする） */
const syncProfile = (prof: Profile, save: () => void) => {
	for (const id of Object.keys(prof.coll))
		if (id.startsWith(PREFIX) && !CARDS[id]) delete prof.coll[id];
	for (const id of installed) {
		const d = CARDS[id];
		if (!d.token) prof.coll[id] = maxCopies(d);
	}
	for (const dk of prof.decks)
		if (dk) dk.cards = dk.cards.filter((id) => CARDS[id]);
	prof.fresh = prof.fresh.filter((id) => CARDS[id]);
	save();
};

const read = (k: string): string | null => {
	try {
		return localStorage.getItem(k);
	} catch {
		return null;
	}
};
const write = (k: string, v: string): boolean => {
	try {
		localStorage.setItem(k, v);
		return true;
	} catch {
		return false;
	}
};

/** 起動時：保存したオリカを登録する */
export const initCustom = (prof: Profile, save: () => void): void => {
	const src = read(KEY);
	const r = src ? parse(src) : { cards: [], errors: [], files: [] };
	install(r.errors.length ? [] : r.cards);
	syncProfile(prof, save);
};

// ───────── 画面 ─────────

const SAMPLE = `[
  {
    "id": "apprentice",
    "name": "見習い魔法使い",
    "type": "unit",
    "cls": "neutral",
    "rarity": "LR",
    "cost": 4,
    "atk": 3,
    "hp": 4,
    "kw": ["速攻"],
    "target": "enemyUnit",
    "play": [{ "do": "dmg", "to": "target", "n": 2 }],
    "icon": "🧙",
    "image": "",
    "voice": ""
  },
  {
    "id": "firewall",
    "name": "炎の壁",
    "type": "spell",
    "rarity": "R",
    "cost": 3,
    "play": [
      { "do": "dmg", "to": "enemyUnits", "n": 1 },
      { "do": "summon", "id": "apprentice" }
    ],
    "icon": "🔥"
  }
]`;

const HELP = `
<h3>書き方</h3>
<p>カードの配列を書いて「反映」を押す。反映したオリカは、デッキ編成・図鑑・テスト対戦で使える（持っている枚数は最大）。</p>
<p>絵と音声は外部URL（CDNなど）・PCのファイルのパス・data: URI のどれか。各カードの「画像を埋めこむ」「音声を埋めこむ」でファイルを選ぶと、JSONに直接入る。</p>
<p>パスは "C:/Users/me/a.png" のように / で書くか、"C:\\\\Users\\\\me\\\\a.png" のように \\ を2つ重ねる。file:/// でもよい。使える形式は png・jpg・gif・webp・svg と mp3・wav・ogg・m4a など。</p>
<p>この画面は開発サーバー（pnpm dev）でだけ出る。公開ページ（Pages）のビルドには入らない。</p>
<h3>カードの項目</h3>
<dl class="kw-list">
<dt>id</dt><dd>半角英数字。保存では頭に x_ がつく</dd>
<dt>name</dt><dd>名前（必須）</dd>
<dt>type</dt><dd>unit（ユニット）・spell（特技）・weapon（武器）</dd>
<dt>cls</dt><dd>neutral（共通）・sw・mg・pr・bt・mk・mc・th・as（日本語の職業名でもよい）</dd>
<dt>rarity</dt><dd>N・R・SR・LR。LRは召喚時にカットインが入る</dd>
<dt>cost / atk / hp / dur</dt><dd>MP・攻撃力・HP・武器の使える回数</dd>
<dt>kw</dt><dd>キーワード。におうだち・速攻・貫通・ねらい撃ち・2回攻撃・ステルス・毒・メタルボディ</dd>
<dt>target</dt><dd>使うときに選ぶ相手。enemy・enemyUnit・enemyFrontUnit・damagedEnemyUnit・ally・allyUnit・anyUnit・any</dd>
<dt>play / death / turnStart / turnEnd / attack / spell</dt><dd>召喚時（特技は使ったとき）・死亡時・自分のターン開始時・自分のターン終了時・攻撃時・自分が特技を使うたびの効果。命令の配列</dd>
<dt>text</dt><dd>説明文。書かなければ効果から作る</dd>
<dt>icon</dt><dd>絵がないときに出る絵文字</dd>
<dt>image / bigImage</dt><dd>カードの絵・カットインの大きな絵</dd>
<dt>voice</dt><dd>召喚したとき（特技・武器は使ったとき）に鳴る音声</dd>
<dt>token</dt><dd>true にすると山札に入らず、効果で出すだけのカードになる</dd>
<dt>aiValue</dt><dd>CPUがこのユニットを高く見るぶん（毎ターン効果があるときなど）</dd>
</dl>
<h3>命令（do）</h3>
<dl class="kw-list">
<dt>dmg / heal</dt><dd>to に n ダメージ／n 回復</dd>
<dt>buff</dt><dd>to に +atk/+hp</dd>
<dt>kw</dt><dd>to にキーワード kw をつける</dd>
<dt>freeze / sleep / silence / kill</dt><dd>to を次のターン攻撃不能にする／眠らせる（ダメージで目を覚ます）／封印する／倒す</dd>
<dt>draw</dt><dd>カードを n 枚引く（side: "enemy" で相手）</dd>
<dt>summon</dt><dd>id のユニットを n 体出す（id はオリカのidか、カード名）</dd>
<dt>hand</dt><dd>id のカードを手札に n 枚加える</dd>
<dt>mana / maxMana</dt><dd>このターンのMPを n 増やす／最大MPを n 増やす</dd>
<dt>steal</dt><dd>ぬすむ（相手の山札のランダムなカード1枚のコピーを手札に加える）を n 回</dd>
<dt>deckSummon</dt><dd>山札からランダムなユニット1体を出す（召喚時の効果は起きない）。minCost でコストの下限</dd>
<dt>discount</dt><dd>手札のカードのコストを n 下げる。only: "unit"・"spell" でしぼる</dd>
</dl>
<h3>相手（to）</h3>
<p>${Object.entries(TO)
	.filter(([k]) => k !== "target")
	.map(([k, v]) => `${k}（${v.name}）`)
	.join("・")}・target（target で選んだ相手。attack では攻撃した相手）</p>`;

export const renderCustom = (host: CustomHost): void => {
	const { app, prof, save, back } = host;
	let tab: "edit" | "help" = "edit";
	let src = read(DRAFT_KEY) ?? read(KEY) ?? SAMPLE;
	let msg = "";
	let bad = false;
	let testCls: Cls = "sw";

	const mine = () => installed.map((id) => CARDS[id]);

	/** テスト対戦のデッキ：オリカを入れられるだけ入れ、残りはそのリーダーの完成デッキから */
	const testRun = (): TestRun => {
		const ok = mine().filter(
			(d) => !d.token && (d.cls === "neutral" || d.cls === testCls),
		);
		const deck: string[] = [];
		for (const d of ok) for (let k = 0; k < maxCopies(d); k++) deck.push(d.id);
		for (const id of DECKS[testCls]) {
			if (deck.length >= DECK_SIZE) break;
			deck.push(id);
		}
		return { cls: testCls, deck, hand: ok.map((d) => d.id) };
	};

	const apply = () => {
		write(DRAFT_KEY, src);
		const r = parse(src);
		if (r.errors.length) {
			bad = true;
			msg = r.errors.map((e) => `・${esc(e)}`).join("<br>");
			draw();
			return;
		}
		install(r.cards);
		syncProfile(prof, save);
		bad = false;
		msg = write(KEY, src)
			? `${r.cards.length}枚を反映した`
			: `${r.cards.length}枚を反映した。ただし保存できなかった（容量オーバー）。画像や音声を外部URLかPCのファイルのパスにするか、小さくする`;
		se.pick();
		draw();
		void checkFiles(r.files);
	};

	/** PCのファイルがあるか確かめ、ないものを知らせる */
	const checkFiles = async (files: Parsed["files"]) => {
		const miss = (
			await Promise.all(
				files.map((f) =>
					fetch(f.url, { method: "HEAD" }).then(
						(res) => (res.ok ? null : f),
						() => f,
					),
				),
			)
		).filter((f) => f !== null);
		if (!miss.length) return;
		bad = true;
		msg += `<br>${miss.map((f) => `・${esc(f.label)}：ファイルが見つからない（${esc(f.path)}）`).join("<br>")}`;
		draw();
	};

	/** i 枚目のカードの項目を書きかえる */
	const patch = (i: number, key: string, value: string) => {
		let data: unknown;
		try {
			data = JSON.parse(src);
		} catch {
			bad = true;
			msg = "JSONを直してから選ぶ";
			draw();
			return;
		}
		const raw = rawList(data)[i];
		if (!isObj(raw)) return;
		raw[key] = value;
		src = JSON.stringify(data, null, 2);
		apply();
	};

	/** 画像は長い辺を512pxまでに縮めて WebP にする */
	const embedImage = async (file: File): Promise<string> => {
		const bmp = await createImageBitmap(file);
		const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
		const cv = document.createElement("canvas");
		cv.width = Math.round(bmp.width * k);
		cv.height = Math.round(bmp.height * k);
		cv.getContext("2d")?.drawImage(bmp, 0, 0, cv.width, cv.height);
		return cv.toDataURL("image/webp", 0.85);
	};
	const readUrl = (file: File): Promise<string> =>
		new Promise((ok, ng) => {
			const fr = new FileReader();
			fr.onload = () => ok(String(fr.result));
			fr.onerror = () => ng(fr.error);
			fr.readAsDataURL(file);
		});
	const pickFile = (accept: string, then: (f: File) => void) => {
		const inp = document.createElement("input");
		inp.type = "file";
		inp.accept = accept;
		inp.onchange = () => {
			const f = inp.files?.[0];
			if (f) then(f);
		};
		inp.click();
	};

	const editHtml = () => `
		<textarea id="cu-src" spellcheck="false" wrap="off">${esc(src)}</textarea>
		<div class="row">
			<button class="btn go" id="cu-apply">反映</button>
			<button class="btn" id="cu-open">JSONを開く</button>
			<button class="btn" id="cu-dl">書き出す</button>
			<button class="btn" id="cu-sample">見本に戻す</button>
		</div>
		${msg ? `<p class="cu-msg${bad ? " bad" : ""}">${msg}</p>` : ""}
		<div class="cu-cards">${mine()
			.map(
				(d, i) => `<div class="cu-card">
			${bigCardHtml(d)}
			<small class="cu-id">${esc(d.id)}${d.token ? "・効果で出る" : ""}</small>
			<div class="cu-ops">
				<button class="mini" data-img="${i}">画像を埋めこむ</button>
				<button class="mini" data-voice="${i}">音声を埋めこむ</button>
				${d.voice ? `<button class="mini" data-play="${i}">▶ 音声</button>` : ""}
			</div>
		</div>`,
			)
			.join("")}</div>
		${
			mine().length
				? `<div class="cu-test">
			<label>リーダー <select id="cu-cls">${LEADERS.map((l) => `<option value="${l.cls}"${l.cls === testCls ? " selected" : ""}>${l.job}</option>`).join("")}</select></label>
			<button class="big-btn" id="cu-test">テスト対戦</button>
			<small>オリカを入れたデッキで対戦する。オリカは最初の手札に入る</small>
		</div>`
				: ""
		}`;

	const draw = () => {
		app.innerHTML = `<div class="wiki custom">
			<div class="wiki-head">
				<button class="mini" id="cu-back">← 戻る</button>
				<h2>オリカ作成 <small>ローカル専用</small></h2>
			</div>
			<nav class="tabs">
				<button class="tab${tab === "edit" ? " on" : ""}" data-t="edit">編集</button>
				<button class="tab${tab === "help" ? " on" : ""}" data-t="help">書き方</button>
			</nav>
			<div class="wiki-body">${tab === "edit" ? editHtml() : HELP}</div>
		</div>`;
		const q = <T extends HTMLElement>(s: string) =>
			app.querySelector(s) as T | null;
		q("#cu-back")?.addEventListener("click", back);
		app.querySelectorAll<HTMLElement>("[data-t]").forEach((b) => {
			b.onclick = () => {
				tab = b.dataset.t as typeof tab;
				draw();
			};
		});
		if (tab !== "edit") return;
		const ta = q<HTMLTextAreaElement>("#cu-src");
		if (ta)
			ta.oninput = () => {
				src = ta.value;
				write(DRAFT_KEY, src);
			};
		const on = (s: string, f: () => void) => {
			const el = q(s);
			if (el) el.onclick = f;
		};
		on("#cu-apply", apply);
		on("#cu-sample", () => {
			src = SAMPLE;
			msg = "";
			draw();
		});
		on("#cu-open", () =>
			pickFile(".json,application/json", (f) => {
				void f.text().then((t) => {
					src = t;
					apply();
				});
			}),
		);
		on("#cu-dl", () => {
			const a = document.createElement("a");
			a.href = URL.createObjectURL(
				new Blob([src], { type: "application/json" }),
			);
			a.download = "hoshifuda-orika.json";
			a.click();
			setTimeout(() => URL.revokeObjectURL(a.href), 1000);
		});
		app.querySelectorAll<HTMLElement>("[data-img]").forEach((b) => {
			b.onclick = () =>
				pickFile("image/*", (f) => {
					void embedImage(f).then((u) =>
						patch(Number(b.dataset.img), "image", u),
					);
				});
		});
		app.querySelectorAll<HTMLElement>("[data-voice]").forEach((b) => {
			b.onclick = () =>
				pickFile("audio/*", (f) => {
					void readUrl(f).then((u) => {
						patch(Number(b.dataset.voice), "voice", u);
						if (f.size > 1_500_000) {
							msg += "。音声が大きいので、保存できないことがある";
							draw();
						}
					});
				});
		});
		app.querySelectorAll<HTMLElement>("[data-play]").forEach((b) => {
			b.onclick = () => {
				const v = mine()[Number(b.dataset.play)]?.voice;
				if (v) new Audio(v).play().catch(() => {});
			};
		});
		const sel = q<HTMLSelectElement>("#cu-cls");
		if (sel)
			sel.onchange = () => {
				testCls = sel.value as Cls;
			};
		on("#cu-test", () => host.test(testRun()));
	};

	// 見本や下書きをひらいたら、すぐ反映して見られるようにする
	if (!installed.length) {
		const r = parse(src);
		if (!r.errors.length) apply();
		else draw();
	} else draw();
};
