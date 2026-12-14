// 星札デュエルのカード1枚ずつの強さを、勝率の上がり方で測る。
//   pnpm hoshifuda-power [1組あたりの対戦数（ふつうは150）] [カードid,カードid,...]
// カードを職業デッキ（cards.ts の DECKS）に2枚入れ（コストの近いカードと入れかえ）、
// ほかの7職業のデッキと戦わせて、入れる前のデッキからの勝率の差（%）を出す。共通のカードは戦士と魔法使いの平均。
// id を渡さなければ、基本デッキに入っていない拡張パック（set のあるカード）を全部測る。
// 同じカードとデッキなら何度測っても同じ結果になる。ただし対戦数ぶんのブレはあり、150 で ±4 くらい（出力の1行目）。
// +5 をこえるカードは強すぎ、−5 を下まわるカードは弱すぎを疑い、400 くらいで測りなおす。
// CPUが使いこなせない効果（道具・武器など）は低く出るので、目安として見る。
import { fork } from "node:child_process";
import { cpus } from "node:os";
import { chooseAction, chooseMulligan } from "../src/hoshifuda/ai";
import { CARD_LIST, CARDS, DECKS } from "../src/hoshifuda/cards";
import { type Cls, Game } from "../src/hoshifuda/engine";

const N = Number(process.argv[2] ?? 150);
const only = process.argv[3]?.split(",");
const cls = Object.keys(DECKS) as Cls[];
const NEUTRAL_IN: Cls[] = ["sw", "mg"];

// CPUの先読みは Math.random を使うので、対戦ごとに種を決めて同じ結果が出るようにする
let rs = 1;
Math.random = () => {
	rs = (rs + 0x6d2b79f5) | 0;
	let t = Math.imul(rs ^ (rs >>> 15), 1 | rs);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** me のデッキで、ほかの職業の用意したデッキと戦ったときの勝率 */
const rate = (me: Cls, deck: string[]): number => {
	let w = 0;
	let n = 0;
	for (const op of cls) {
		if (op === me) continue;
		for (let k = 0; k < N; k++) {
			const seed = (k + 1) * 7919 + cls.indexOf(op) * 104729;
			rs = seed;
			const g = new Game(me, [...deck], op, [...DECKS[op]], seed);
			g.setup((k % 2) as 0 | 1);
			for (const s of [0, 1] as const) g.mulligan(s, chooseMulligan(g, s));
			g.start();
			for (let t = 0; g.winner === null && t < 3000; t++)
				g.apply(chooseAction(g, 1));
			w += g.winner === 0 ? 1 : g.winner === 1 ? 0 : 0.5;
			n++;
		}
	}
	return w / n;
};

/** カードを2枚入れたデッキ（コストのいちばん近いカードと入れかえる） */
const withCard = (me: Cls, id: string): string[] => {
	const cost = CARDS[id].cost;
	const deck = [...DECKS[me]];
	for (let r = 0; r < 2; r++) {
		let best = -1;
		for (let i = 0; i < deck.length; i++) {
			if (deck[i] === id) continue;
			const d = Math.abs(CARDS[deck[i]].cost - cost);
			if (best < 0 || d < Math.abs(CARDS[deck[best]].cost - cost)) best = i;
		}
		deck[best] = id;
	}
	return deck;
};

/** [カードid（素のデッキは null）, 職業] */
const jobs: [string | null, Cls][] = cls.map((c) => [null, c]);
for (const d of CARD_LIST) {
	if (d.token) continue;
	if (only ? !only.includes(d.id) : !d.set) continue;
	for (const c of d.cls === "neutral" ? NEUTRAL_IN : [d.cls as Cls])
		jobs.push([d.id, c]);
}

type Res = { i: number; rate: number };
if (process.env.POWER_SHARD) {
	// 子プロセス：受けもちの組だけ測って親に返す
	const [s, n] = process.env.POWER_SHARD.split("/").map(Number);
	jobs.forEach(([id, c], i) => {
		if (i % n !== s) return;
		process.send?.({ i, rate: rate(c, id ? withCard(c, id) : [...DECKS[c]]) });
	});
	process.exit(0);
}

const P = Math.max(1, Math.min(jobs.length, cpus().length - 1));
const got: number[] = [];
let done = 0;
await Promise.all(
	Array.from(
		{ length: P },
		(_, s) =>
			new Promise<void>((ok, ng) => {
				const ch = fork(process.argv[1], process.argv.slice(2), {
					execArgv: process.execArgv,
					env: { ...process.env, POWER_SHARD: `${s}/${P}` },
				});
				ch.on("message", (m: Res) => {
					got[m.i] = m.rate;
					process.stderr.write(`\r${++done}/${jobs.length}`);
				});
				ch.on("exit", (code) =>
					code ? ng(new Error(`子プロセスが ${code} で終わった`)) : ok(),
				);
			}),
	),
);
process.stderr.write("\n");

const base = Object.fromEntries(cls.map((c, i) => [c, got[i]])) as Record<
	Cls,
	number
>;
const diffs = new Map<string, number[]>();
jobs.forEach(([id, c], i) => {
	if (!id) return;
	diffs.set(id, [...(diffs.get(id) ?? []), 100 * (got[i] - base[c])]);
});
const rows = [...diffs]
	.map(([id, ds]) => ({ id, d: ds.reduce((a, b) => a + b, 0) / ds.length }))
	.sort((a, b) => b.d - a.d);

console.log(
	`素のデッキの勝率  ${cls.map((c) => `${c} ${(100 * base[c]).toFixed(1)}`).join("  ")}`,
);
// 2つの勝率の差のブレ（95%）。共通のカードは2職業の平均なので √2 で割る
const err = 196 * Math.sqrt((2 * 0.25) / (7 * N));
console.log(
	`ブレ（95%）  職業のカード ±${err.toFixed(1)}  共通のカード ±${(err / Math.SQRT2).toFixed(1)}`,
);
console.log("\n勝率の差  コスト 職業 レア 数字 名前：効果");
for (const { id, d } of rows) {
	const c = CARDS[id];
	const st = c.type === "unit" ? `${c.atk}/${c.hp}` : c.type;
	const kw = c.kw?.length ? ` ${c.kw.join(",")}` : "";
	const sign = d >= 0 ? "+" : "";
	console.log(
		`${`${sign}${d.toFixed(1)}`.padStart(6)}  ${c.cost} ${c.cls} ${c.rarity} ${st}${kw} ${c.name}：${c.text ?? ""}`,
	);
}
