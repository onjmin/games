// 星札デュエルのCPU同士（ふつう）の総当たりで、職業ごとの勝率・相性・先攻の勝率を出す。
//   pnpm hoshifuda-sim [1組あたりの対戦数（ふつうは200）]
// CPUは人間と同じようには遊ばないので、目安として見る。
import { chooseAction, chooseMulligan } from "../src/hoshifuda/ai";
import { DECKS } from "../src/hoshifuda/cards";
import { type Cls, Game } from "../src/hoshifuda/engine";

const N = Number(process.argv[2] ?? 200);
const cls = Object.keys(DECKS) as Cls[];
const zero = () =>
	Object.fromEntries(cls.map((c) => [c, 0])) as Record<Cls, number>;
const win = zero();
const tot = zero();
/** vs[a][b]：a が b に勝った割合 */
const vs = Object.fromEntries(cls.map((c) => [c, zero()])) as Record<
	Cls,
	Record<Cls, number>
>;
let firstWin = 0;
let games = 0;
let seed = 1;
for (let i = 0; i < cls.length; i++)
	for (let j = i + 1; j < cls.length; j++)
		for (let k = 0; k < N; k++) {
			const a = cls[i];
			const b = cls[j];
			const g = new Game(a, [...DECKS[a]], b, [...DECKS[b]], seed++ * 7919);
			const first = (k % 2) as 0 | 1;
			g.setup(first);
			for (const s of [0, 1] as const) g.mulligan(s, chooseMulligan(g, s));
			g.start();
			for (let n = 0; g.winner === null && n < 3000; n++)
				g.apply(chooseAction(g, 1));
			const wa = g.winner === 0 ? 1 : g.winner === 1 ? 0 : 0.5;
			tot[a]++;
			tot[b]++;
			win[a] += wa;
			win[b] += 1 - wa;
			vs[a][b] += wa / N;
			vs[b][a] += (1 - wa) / N;
			games++;
			if (g.winner === first) firstWin++;
			else if (g.winner === 2 || g.winner === 3) firstWin += 0.5;
		}
const pct = (x: number) => `${Math.round(100 * x)}`.padStart(4);
console.log("勝率");
for (const c of cls) console.log(c, ((100 * win[c]) / tot[c]).toFixed(1));
console.log("\n相性（行の職業が列の職業に勝つ割合）");
console.log(`  ${cls.map((c) => c.padStart(4)).join("")}`);
for (const a of cls)
	console.log(a, cls.map((b) => (a === b ? "   -" : pct(vs[a][b]))).join(""));
console.log(`\n先攻の勝率 ${((100 * firstWin) / games).toFixed(1)}`);
