// 対戦のリプレイの記録（画面は channel.ts、再生は main.ts の watchReplay）。
// ライバルズのバトルチャンネル（ランクマッチのリプレイ観戦・デッキの確認とコピー・リプレイの共有・直近の自分の対戦）にならう。
//
// しくみ：ルール（engine.ts）は乱数の種と打った手だけで同じ対戦になるので、
// 種・両者のデッキ・最初の手札の交換・打った手の列を記録し、再生のときに同じ手をもう一度打つ（再生は main.ts の watchReplay）。
// カードの数字や効果が変わると同じ対戦にならないので、記録したときのカードのしるし（cardsHash）をのこし、
// 再生のとちゅうで打てない手が出たらそこで止める。
// 「みんなの対戦」は相手がいないので、CPU（つよい）同士の対戦をこの場で作って見せる（1時間ごとに入れかわる）。

import { chooseAction, chooseMulligan } from "./ai";
import { CARD_LIST, DECKS, LEADERS, leaderOf } from "./cards";
import {
	type Action,
	type Cls,
	card,
	Game,
	KW_NAME,
	MAX_TENSION,
	other,
	type Ref,
	type Side,
} from "./engine";
import { sortCards, TIERS } from "./save";

export type ReplayKind = "rank" | "free" | "arena" | "story" | "cpu";

export interface Replay {
	v: 1;
	id: string;
	/** 対戦がおわった時刻 */
	at: number;
	kind: ReplayKind;
	/** 0＝画面の下側（手札が見える側）・1＝上側 */
	cls: [Cls, Cls];
	decks: [string[], string[]];
	names: [string, string];
	/** 名前の下に出すランクなど（なければ空） */
	ranks: [string, string];
	/** ストーリーの敵の絵（カードのID） */
	foe?: string;
	seed: number;
	first: Side;
	/** 最初の手札の交換（もどした手札の番号） */
	mull: [number[], number[]];
	acts: Action[];
	/** 下側がこうさんしておわった */
	resign?: boolean;
	winner: 0 | 1 | 2 | 3;
	turns: number;
	/** 記録したときのカードのしるし（いまとちがえば、同じ対戦にならないかもしれない） */
	cards: string;
	/** コードから読みこんだ（ほかの人の）リプレイ */
	shared?: boolean;
}

export const KIND_NAME: Record<ReplayKind, string> = {
	rank: "ランクマッチ",
	free: "フリー対戦",
	arena: "闘技場",
	story: "ストーリー",
	cpu: "CPU同士",
};

/** カードの数字と文のしるし（変わったらリプレイがずれるかもしれない） */
let hashMemo = "";
export const cardsHash = (): string => {
	if (hashMemo) return hashMemo;
	let h = 2166136261;
	for (const d of CARD_LIST) {
		const s = `${d.id}|${d.cost}|${d.atk ?? ""}|${d.hp ?? ""}|${d.text ?? ""}`;
		for (let i = 0; i < s.length; i++)
			h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	}
	hashMemo = (h >>> 0).toString(36);
	return hashMemo;
};

const newId = (): string =>
	`${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 4).toString(36)}`;

/** 対戦のはじめに作る記録（手は対戦しながら足す。おわったら saveMine） */
export const newReplay = (
	init: Pick<
		Replay,
		"kind" | "cls" | "decks" | "names" | "ranks" | "foe" | "seed" | "first"
	>,
): Replay => ({
	v: 1,
	id: newId(),
	at: Date.now(),
	...init,
	decks: [[...init.decks[0]], [...init.decks[1]]],
	mull: [[], []],
	acts: [],
	winner: 2,
	turns: 0,
	cards: cardsHash(),
});

// ───────── 保存 ─────────

const KEY = "hoshifuda:replays";
/** のこす自分の対戦の数（古いものから消える） */
export const MINE_MAX = 20;
/** 職業ごとの「みんなの対戦」の数 */
const CPU_PER_CLS = 3;
export const HOUR_MS = 60 * 60 * 1000;

interface Store {
	mine: Replay[];
	/** みんなの対戦（slot の1時間だけ） */
	slot: number;
	cpu: Partial<Record<Cls, Replay[]>>;
}

const loadStore = (): Store => {
	try {
		const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null;
		if (s && Array.isArray(s.mine))
			return { mine: s.mine, slot: s.slot ?? 0, cpu: s.cpu ?? {} };
	} catch {
		// こわれていたら空から
	}
	return { mine: [], slot: 0, cpu: {} };
};

const saveStore = (s: Store): void => {
	try {
		localStorage.setItem(KEY, JSON.stringify(s));
	} catch {
		// いっぱいなら、みんなの対戦をすててもう一度
		try {
			localStorage.setItem(KEY, JSON.stringify({ ...s, cpu: {} }));
		} catch {
			// あきらめる
		}
	}
};

/** 自分の対戦（とコードから読みこんだリプレイ）を新しい順にのこす */
export const saveMine = (rp: Replay): void => {
	const s = loadStore();
	s.mine = [rp, ...s.mine.filter((x) => x.id !== rp.id)].slice(0, MINE_MAX);
	saveStore(s);
};

export const loadMine = (): Replay[] => loadStore().mine;

export const removeMine = (id: string): void => {
	const s = loadStore();
	s.mine = s.mine.filter((x) => x.id !== id);
	saveStore(s);
};

// ───────── 再生のたしかめ ─────────

const sameRef = (a?: Ref, b?: Ref): boolean =>
	(!a && !b) || (!!a && !!b && a.s === b.s && a.i === b.i);

/** 記録した手が、いまの盤面で打てるか（打てなければ、カードが変わってずれている） */
export const canApply = (g: Game, a: Action): boolean => {
	const hand = g.p[g.cur].hand;
	return g.legal().some((b) => {
		if (a.t !== b.t) return false;
		if (a.t === "play" && b.t === "play") {
			// legal() は同じカードを1つにまとめるので、手札の番号ではなく中身でくらべる
			const x = hand[a.h];
			const y = hand[b.h];
			return (
				!!x &&
				x.id === y.id &&
				x.cost === y.cost &&
				a.slot === b.slot &&
				sameRef(a.target, b.target)
			);
		}
		if (a.t === "attack" && b.t === "attack")
			return a.from === b.from && sameRef(a.to, b.to);
		if (a.t === "tension" && b.t === "tension")
			return sameRef(a.target, b.target);
		return true;
	});
};

// ───────── 共有コード ─────────

const CODE_HEAD = "HFR1.";

const pipe = async (
	bytes: Uint8Array,
	t: CompressionStream | DecompressionStream,
): Promise<Uint8Array> => {
	const out = new Response(
		new Blob([bytes as BlobPart]).stream().pipeThrough(t),
	);
	return new Uint8Array(await out.arrayBuffer());
};

/** リプレイを1行のコードにする（ほかの人にわたして読みこんでもらう） */
export const encodeReplay = async (rp: Replay): Promise<string> => {
	const { shared: _shared, ...rest } = rp;
	const raw = new TextEncoder().encode(JSON.stringify(rest));
	const z = await pipe(raw, new CompressionStream("deflate-raw"));
	let bin = "";
	for (const b of z) bin += String.fromCharCode(b);
	return (
		CODE_HEAD +
		btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
	);
};

const isInt = (x: unknown, lo: number, hi: number): x is number =>
	typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;

const cleanRef = (x: unknown): Ref | null => {
	const r = x as Ref | undefined;
	return r && isInt(r.s, 0, 1) && isInt(r.i, -1, 5)
		? { s: r.s as Side, i: r.i }
		: null;
};

/** 手を、きまった形のものだけ作りなおす（コードは人からもらうので、中身を信じない） */
const cleanAct = (x: unknown): Action | null => {
	const a = x as Record<string, unknown> | undefined;
	if (!a || typeof a !== "object") return null;
	const target = a.target === undefined ? undefined : cleanRef(a.target);
	if (target === null) return null;
	switch (a.t) {
		case "end":
			return { t: "end" };
		case "seisui":
			return { t: "seisui" };
		case "tension":
			return { t: "tension", ...(target && { target }) };
		case "attack": {
			const to = cleanRef(a.to);
			return to && isInt(a.from, -1, 5)
				? { t: "attack", from: a.from, to }
				: null;
		}
		case "play": {
			if (!isInt(a.h, 0, 20)) return null;
			if (a.slot !== undefined && !isInt(a.slot, 0, 5)) return null;
			return {
				t: "play",
				h: a.h,
				...(a.slot !== undefined && { slot: a.slot as number }),
				...(target && { target }),
			};
		}
	}
	return null;
};

const isCls = (x: unknown): x is Cls => LEADERS.some((l) => l.cls === x);
const cleanDeck = (x: unknown): string[] | null => {
	if (!Array.isArray(x) || x.length > 60) return null;
	for (const id of x) {
		if (typeof id !== "string") return null;
		try {
			card(id);
		} catch {
			return null;
		}
	}
	return [...x] as string[];
};
const cleanMull = (x: unknown): number[] | null =>
	Array.isArray(x) && x.length <= 3 && x.every((i) => isInt(i, 0, 2))
		? [...new Set(x as number[])]
		: null;
const text = (x: unknown, n: number): string =>
	typeof x === "string" ? x.slice(0, n) : "";

/** 読みこんだものを、きまった形のリプレイに作りなおす（だめなら null） */
export const cleanReplay = (x: unknown): Replay | null => {
	const o = x as Record<string, unknown> | null;
	if (!o || typeof o !== "object" || o.v !== 1) return null;
	const cls = o.cls as unknown[];
	const decks = o.decks as unknown[];
	const names = o.names as unknown[];
	const ranks = o.ranks as unknown[];
	const mull = o.mull as unknown[];
	if (
		![cls, decks, names, mull].every((a) => Array.isArray(a) && a.length === 2)
	)
		return null;
	if (!isCls(cls[0]) || !isCls(cls[1])) return null;
	const d0 = cleanDeck(decks[0]);
	const d1 = cleanDeck(decks[1]);
	const m0 = cleanMull(mull[0]);
	const m1 = cleanMull(mull[1]);
	if (!d0 || !d1 || !m0 || !m1) return null;
	if (!Array.isArray(o.acts) || o.acts.length > 3000) return null;
	const acts: Action[] = [];
	for (const a of o.acts) {
		const c = cleanAct(a);
		if (!c) return null;
		acts.push(c);
	}
	if (!isInt(o.seed, 0, 2 ** 32 - 1) || !isInt(o.first, 0, 1)) return null;
	if (!isInt(o.winner, 0, 3)) return null;
	const kind = (Object.keys(KIND_NAME) as ReplayKind[]).find(
		(k) => k === o.kind,
	);
	if (!kind) return null;
	let foe: string | undefined;
	if (typeof o.foe === "string") {
		try {
			foe = card(o.foe).id;
		} catch {
			foe = undefined;
		}
	}
	return {
		v: 1,
		id: /^[a-z0-9]{1,24}$/.test(String(o.id)) ? String(o.id) : newId(),
		at: isInt(o.at, 0, 1e14) ? o.at : Date.now(),
		kind,
		cls: [cls[0], cls[1]],
		decks: [d0, d1],
		names: [text(names[0], 16) || "プレイヤー", text(names[1], 16) || "CPU"],
		ranks: [text(ranks?.[0], 20), text(ranks?.[1], 20)],
		...(foe && { foe }),
		seed: o.seed,
		first: o.first as Side,
		mull: [m0, m1],
		acts,
		...(o.resign === true && { resign: true }),
		winner: o.winner as Replay["winner"],
		turns: isInt(o.turns, 0, 999) ? o.turns : 0,
		cards: text(o.cards, 12),
	};
};

/**
 * コードをリプレイにもどす（読めなければ null）。
 * 書き出したテキスト（replayText）をまるごとわたしてもよい：中の共有コードをさがして読む
 */
export const decodeReplay = async (code: string): Promise<Replay | null> => {
	if (code.length > 1_000_000) return null;
	const c = code.match(/HFR1\.[A-Za-z0-9_-]+/)?.[0] ?? "";
	if (!c || c.length > 200_000) return null;
	try {
		const bin = atob(
			c.slice(CODE_HEAD.length).replace(/-/g, "+").replace(/_/g, "/"),
		);
		const z = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
		const raw = await pipe(z, new DecompressionStream("deflate-raw"));
		if (raw.length > 400_000) return null;
		const rp = cleanReplay(JSON.parse(new TextDecoder().decode(raw)));
		if (!rp) return null;
		// 自分の対戦と区別する（「あなた」は読みこんだ人のことではない）
		rp.shared = true;
		if (rp.names[0] === "あなた") rp.names[0] = "プレイヤー";
		return rp;
	} catch {
		return null;
	}
};

// ───────── みんなの対戦（CPU同士） ─────────

const CPU_NAMES = [
	"名もなき旅人",
	"星を追う者",
	"夜ふかしの札使い",
	"通りすがりの勇者",
	"札の求道者",
	"うわさの新人",
	"山札の番人",
	"酒場の常連",
	"流れの決闘者",
	"星札の研究家",
];

const pickOf = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** CPU（つよい）同士で1戦して記録する。下側が cls */
export const simReplay = (cls: Cls): Replay => {
	const opp = pickOf(LEADERS.filter((l) => l.cls !== cls)).cls;
	const seed = (Math.random() * 2 ** 32) >>> 0;
	const g = new Game(cls, DECKS[cls], opp, DECKS[opp], seed);
	// 演出の出来事はいらない（試算とおなじく記録をへらす。結果はかわらない）
	g.quiet = true;
	g.setup();
	const n0 = pickOf(CPU_NAMES);
	const rp = newReplay({
		kind: "cpu",
		cls: [cls, opp],
		decks: [DECKS[cls], DECKS[opp]],
		names: [n0, pickOf(CPU_NAMES.filter((n) => n !== n0))],
		// 上のランクほどよく出るわけではなく、見た目のにぎやかし
		ranks: [pickOf(TIERS.slice(3)).name, pickOf(TIERS.slice(3)).name],
		seed,
		first: g.first,
	});
	// 交換の順は本番（main.ts の startMatch）とおなじ：上側→下側
	for (const s of [1, 0] as Side[]) {
		rp.mull[s] = chooseMulligan(g, s);
		g.mulligan(s, [...rp.mull[s]]);
	}
	g.start();
	for (let n = 0; g.winner === null && n < 3000; n++) {
		const a = structuredClone(chooseAction(g, 2));
		rp.acts.push(a);
		g.apply(a);
	}
	rp.winner = g.winner ?? 2;
	rp.turns = Math.ceil(g.turn / 2);
	rp.at = Date.now();
	return rp;
};

export const slotNow = (): number => Math.floor(Date.now() / HOUR_MS);

/** その職業の「みんなの対戦」。この1時間のぶんがまだなければ null（makeCpu で作る） */
export const cpuReplays = (cls: Cls): Replay[] | null => {
	const s = loadStore();
	if (s.slot !== slotNow()) return null;
	const list = s.cpu[cls];
	return list && list.length >= CPU_PER_CLS ? list : null;
};

/** 「みんなの対戦」を1戦ずつ作ってためる（作りおわったら true） */
export const makeCpu = (cls: Cls): boolean => {
	const s = loadStore();
	if (s.slot !== slotNow()) {
		s.slot = slotNow();
		s.cpu = {};
	}
	const list = s.cpu[cls] ?? [];
	if (list.length < CPU_PER_CLS) list.push(simReplay(cls));
	s.cpu[cls] = list;
	saveStore(s);
	return list.length >= CPU_PER_CLS;
};

// ───────── テキストに書き出す ─────────

const slotName = (i: number): string =>
	`${i < 3 ? "前列" : "後列"}${(i % 3) + 1}`;

/** デッキの中身（コストの順。同じカードは枚数をまとめる） */
const deckLines = (ids: string[]): string[] => {
	const cnt = new Map<string, number>();
	for (const id of sortCards(ids)) cnt.set(id, (cnt.get(id) ?? 0) + 1);
	return [...cnt].map(([id, n]) => {
		const d = card(id);
		return `  ${`${d.cost}`.padStart(2)}MP ×${n} ${d.name}`;
	});
};

/**
 * リプレイを、人が読めるテキストにする（対戦のあらまし・両者のデッキ・最初の手札・1手ずつの流れ・共有コード）。
 * 記録した手をもう一度打ち、ルールが出す出来事（Ev）から文を作る。
 * カードが変わっていて打てない手が出たら、そこまでを書いて止める。
 */
export const replayText = async (rp: Replay): Promise<string> => {
	const out: string[] = [];
	const who = (s: Side) => rp.names[s];
	const lead = (s: Side) => {
		const l = leaderOf(rp.cls[s]);
		return `${who(s)}（${l.job} ${l.name}）${rp.ranks[s] ? `・${rp.ranks[s]}` : ""}`;
	};
	const d = new Date(rp.at);
	const p2 = (n: number) => `${n}`.padStart(2, "0");
	const result =
		rp.winner === 2
			? "引き分け"
			: rp.winner === 3
				? "両者敗北"
				: `${who(rp.winner)}の勝ち${rp.resign ? `（${who(0)}がこうさん）` : ""}`;
	out.push(
		"星札デュエル 対戦リプレイ",
		`${KIND_NAME[rp.kind]}　${d.getFullYear()}/${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}　${rp.turns}ターン`,
		`先攻：${lead(rp.first)}`,
		`後攻：${lead(other(rp.first))}`,
		`結果：${result}`,
	);
	for (const s of [0, 1] as Side[])
		out.push(
			"",
			`【${who(s)}のデッキ】${rp.decks[s].length}枚`,
			...deckLines(rp.decks[s]),
		);

	const g = new Game(rp.cls[0], rp.decks[0], rp.cls[1], rp.decks[1], rp.seed);
	g.setup();
	const hands = (): string[] =>
		g.p.map((p) => p.hand.map((h) => card(h.id).name).join("・"));
	const before = hands();
	const back = ([0, 1] as Side[]).map((s) =>
		rp.mull[s].map((i) => card(g.p[s].hand[i]?.id ?? "").name),
	);
	for (const s of [1, 0] as Side[]) g.mulligan(s, [...rp.mull[s]]);
	const after = hands();
	out.push("", "【最初の手札】");
	for (const s of [0, 1] as Side[])
		out.push(
			`${who(s)}：${before[s]}`,
			back[s].length
				? `  交換：${back[s].join("・")} → ${after[s]}`
				: "  交換なし",
		);

	/** 出来事の前の盤面（倒れたユニットの名前はここから取る） */
	let prev = g.clone();
	const nameAt = (r: Ref, now: Game): string => {
		if (r.i < 0) return `${who(r.s)}のリーダー`;
		const u = prev.unitAt(r) ?? now.unitAt(r);
		return u ? card(u.id).name : "ユニット";
	};
	/** 打った手で起きた出来事を文にする */
	const flush = () => {
		for (const e of g.events.splice(0)) {
			const now = e.snap ?? g;
			const sub = (t: string) => out.push(`    └ ${t}`);
			switch (e.k) {
				case "turn": {
					const p = now.p[e.side];
					out.push(
						"",
						`■ ターン${Math.ceil(now.turn / 2)}　${who(e.side)}（MP${p.maxMana}）　HP ${who(0)} ${now.p[0].hp}・${who(1)} ${now.p[1].hp}`,
					);
					break;
				}
				case "draw": {
					const h = now.p[e.side].hand;
					if (h.length > prev.p[e.side].hand.length)
						sub(
							`${who(e.side)}がカードを引いた：${card(h[h.length - 1].id).name}`,
						);
					break;
				}
				case "dmg": {
					const u = e.ref.i < 0 ? null : now.unitAt(e.ref);
					const left = e.ref.i < 0 ? now.p[e.ref.s].hp : u?.hp;
					sub(
						`${nameAt(e.ref, now)}に${e.n}ダメージ${left !== undefined ? `（のこりHP${Math.max(0, left)}）` : ""}`,
					);
					break;
				}
				case "heal":
					sub(`${nameAt(e.ref, now)}のHPを${e.n}回復`);
					break;
				case "die":
					sub(`${card(e.id).name}が倒れた`);
					break;
				case "exile":
					sub(`${card(e.id).name}が消滅した`);
					break;
				case "summon":
					if (!e.hand)
						sub(
							`${who(e.ref.s)}の${slotName(e.ref.i)}に${card(e.id).name}が出た`,
						);
					break;
				case "give":
					sub(
						`${who(e.side)}の手札に${card(e.id).name}${e.from === "deck" ? "（相手の山札から）" : e.from === "hand" ? "（相手の手札から）" : ""}`,
					);
					break;
				case "burn":
					sub(`${who(e.side)}の手札がいっぱいで${card(e.id).name}が燃えた`);
					break;
				case "fatigue":
					sub(`${who(e.side)}は山札がなく${e.n}ダメージ`);
					break;
				case "buff":
					if (e.atk || e.hp)
						sub(
							`${nameAt(e.ref, now)}：攻撃${e.atk >= 0 ? "+" : ""}${e.atk}・HP${e.hp >= 0 ? "+" : ""}${e.hp}`,
						);
					break;
				case "kw":
					sub(`${nameAt(e.ref, now)}に「${KW_NAME[e.kw]}」`);
					break;
				case "freeze":
					sub(`${nameAt(e.ref, now)}がこおった`);
					break;
				case "sleep":
					sub(`${nameAt(e.ref, now)}が眠った`);
					break;
				case "silence":
					sub(`${nameAt(e.ref, now)}の効果が封じられた`);
					break;
				case "bounce":
					sub(`${card(e.id).name}が手札に戻った`);
					break;
				case "transform":
					sub(`${nameAt(e.ref, now)}が${card(e.id).name}に変わった`);
					break;
				case "weapon":
					sub(`${who(e.side)}が${card(e.id).name}を装備`);
					break;
				case "fortune":
					sub(`占い：${e.which === 0 ? "上" : "下"}の効果`);
					break;
				case "swap":
					sub(`${who(e.side)}の前列と後列が入れかわった`);
					break;
			}
			if (e.snap) prev = e.snap;
		}
	};
	/** これから打つ手の文（打つ前の盤面で名前を取る） */
	const actLine = (a: Action): string => {
		const s = g.cur;
		const p = g.p[s];
		if (a.t === "play") {
			const h = p.hand[a.h];
			const c = card(h.id);
			const to = a.target ? ` → ${nameAt(a.target, g)}` : "";
			return c.type === "unit"
				? `${c.name}（${g.costOf(s, h)}MP・${c.atk}/${c.hp}）を${a.slot !== undefined ? slotName(a.slot) : "場"}に出した${to}`
				: `${c.name}（${g.costOf(s, h)}MP）を使った${to}`;
		}
		if (a.t === "attack") {
			const from =
				a.from < 0 ? "リーダー" : card(p.field[a.from]?.id ?? "").name;
			return `${from}が${nameAt(a.to, g)}を攻撃`;
		}
		if (a.t === "tension")
			return p.tension >= MAX_TENSION
				? `テンションスキル「${g.skillOf(s).name}」${a.target ? ` → ${nameAt(a.target, g)}` : ""}`
				: "テンションをためた（1MP）";
		if (a.t === "seisui") return "まほうのせいすい（MP+1）";
		return "ターン終了";
	};

	g.start();
	flush();
	let broken = false;
	for (const a of rp.acts) {
		if (g.winner !== null) break;
		if (!canApply(g, a)) {
			broken = true;
			break;
		}
		prev = g.clone();
		try {
			out.push(`  ${who(g.cur)}：${actLine(a)}`);
			g.apply(a);
		} catch {
			broken = true;
			break;
		}
		flush();
	}
	out.push("");
	if (broken || (g.winner === null && !rp.resign))
		out.push(
			"（記録したあとでカードが変わったので、ここから先は書き出せない）",
		);
	else {
		if (g.winner === null) out.push(`  ${who(0)}：こうさん`);
		out.push(
			`■ 結果：${result}　HP ${who(0)} ${rp.resign ? 0 : Math.max(0, g.p[0].hp)}・${who(1)} ${Math.max(0, g.p[1].hp)}`,
		);
	}
	out.push(
		"",
		"【共有コード】バトルチャンネルの「読みこみ」で、このリプレイを見られる",
		await encodeReplay(rp),
	);
	return `${out.join("\r\n")}\r\n`;
};

/** 書き出すファイルの名前 */
export const replayFileName = (rp: Replay): string => {
	const d = new Date(rp.at);
	const p2 = (n: number) => `${n}`.padStart(2, "0");
	return `hoshifuda-replay-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.txt`;
};
