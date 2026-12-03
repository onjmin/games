// Nokoribi のCPUだけを走らせて、ちゃんと暮らせているか（死因・道具・拠点）を見る。
//   node --experimental-transform-types --no-warnings --import ./scripts/ts-resolve.mjs scripts/nokoribi-sim.ts [分] [サーバー名]

import { brainOf } from "../src/nokoribi/bot";
import { Room, SERVERS } from "../src/nokoribi/room";

const minutes = Number(process.argv[2] ?? 20);
const server = SERVERS.find((s) => s.name === process.argv[3]) ?? SERVERS[0];

const room = new Room(server, server.bots);
const w = room.world;
const deaths: Record<string, number> = {};
const where: Record<string, number> = {};
room.onDeath = (t, by, cause) => {
	// どこで何をしていて死んだか（TRACE=1）
	if (!by && process.env.TRACE) {
		const a = brainOf(t).act;
		const g =
			a.k === "use"
				? `use:${a.tgt.type === "node" || a.tgt.type === "build" ? a.tgt.kind : a.tgt.type}`
				: a.k;
		const k = `${cause} biome${w.biomeAt(t.x, t.y)}${w.ruinAt(t.x, t.y) ? " 廃墟の中" : ""} ${g}`;
		where[k] = (where[k] ?? 0) + 1;
	}
	const k = by ? "player" : cause;
	deaths[k] = (deaths[k] ?? 0) + 1;
};

const t0 = performance.now();
for (let f = 0; f < minutes * 3600; f++) room.step();
const ms = performance.now() - t0;

console.log(
	`${server.name} ${minutes}分 Day ${w.day}  1フレーム ${(ms / (minutes * 3600)).toFixed(3)}ms`,
);
console.log("死因", deaths);
if (process.env.TRACE) console.log(where);
const SK = ["Casual", "Skilled", "Expert"];
for (let s = 0; s < 3; s++) {
	const g = room.bots.filter((t) => brainOf(t).skill === s);
	if (!g.length) continue;
	const avg = (f: (t: (typeof g)[0]) => number) =>
		(g.reduce((a, t) => a + f(t), 0) / g.length).toFixed(2);
	console.log(
		`${SK[s]} ${g.length}人  スコア ${avg((t) => t.score)}  斧 ${avg((t) => +(t.count("axe") + t.count("iaxe") > 0))}  槍 ${avg((t) => +(t.count("spear") + t.count("sword") > 0))}  作業台 ${avg((t) => +!!brainOf(t).bench)}  寝床 ${avg((t) => +!!w.bedOf(t))}  服 ${avg((t) => +t.coat)}  炉 ${avg((t) => +!!brainOf(t).furnace)}  剣 ${avg((t) => t.count("sword"))}  銃 ${avg((t) => t.count("pistol") + t.count("shotgun") + t.count("rifle"))}  Lv ${avg((t) => t.level)}`,
	);
}
const kinds: Record<string, number> = {};
for (const b of w.builds) kinds[b.kind] = (kinds[b.kind] ?? 0) + 1;
console.log(
	"建てもの",
	kinds,
	"廃墟",
	w.ruins.length,
	"動物",
	w.animals.length,
	"袋",
	w.bags.length,
);
const top = [...room.bots].sort((a, b) => b.score - a.score).slice(0, 5);
console.log("上位", top.map((t) => `${t.name}:${t.score}`).join("  "));
