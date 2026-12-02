// 星札デュエルのCPU同士（ふつう）の総当たりで、職業ごとの勝率を出す。
//   pnpm hoshifuda-sim [1組あたりの対戦数（ふつうは200）]
import { chooseAction, chooseMulligan } from "../src/hoshifuda/ai";
import { DECKS } from "../src/hoshifuda/cards";
import { type Cls, Game } from "../src/hoshifuda/engine";

const N = Number(process.argv[2] ?? 200);
const cls = Object.keys(DECKS) as Cls[];
const win = Object.fromEntries(cls.map((c) => [c, 0])) as Record<Cls, number>;
const tot = Object.fromEntries(cls.map((c) => [c, 0])) as Record<Cls, number>;
let seed = 1;
for (let i = 0; i < cls.length; i++)
	for (let j = i + 1; j < cls.length; j++)
		for (let k = 0; k < N; k++) {
			const a = cls[i];
			const b = cls[j];
			const g = new Game(a, [...DECKS[a]], b, [...DECKS[b]], seed++ * 7919);
			g.setup((k % 2) as 0 | 1);
			for (const s of [0, 1] as const) g.mulligan(s, chooseMulligan(g, s));
			g.start();
			for (let n = 0; g.winner === null && n < 3000; n++)
				g.apply(chooseAction(g, 1));
			tot[a]++;
			tot[b]++;
			if (g.winner === 0) win[a]++;
			else if (g.winner === 1) win[b]++;
			else {
				win[a] += 0.5;
				win[b] += 0.5;
			}
		}
for (const c of cls) console.log(c, ((100 * win[c]) / tot[c]).toFixed(1));
