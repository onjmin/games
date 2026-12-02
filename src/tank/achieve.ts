// 実績（原作wikiの53個と同じ条件）。名前と説明はこのゲームのもの。端末に保存する。

import { STATS } from "./stats";
import { TANK } from "./tanks";

export interface Ach {
	id: string;
	name: string;
	desc: string;
}

const tk = (id: string) => TANK[id]?.name ?? id;
const up = (id: string, name: string): Ach => ({
	id: `up-${id}`,
	name,
	desc: `Upgrade to ${tk(id)}`,
});
const statMax = (i: number, name: string): Ach => ({
	id: `max-${STATS[i].id}`,
	name,
	desc: `Max out ${STATS[i].name}`,
});

export const ACHS: Ach[] = [
	{ id: "tank1", name: "First Takedown", desc: "Destroy your first tank" },
	{ id: "tank10", name: "Getting the Hang of It", desc: "Destroy 10 tanks" },
	{ id: "tank100", name: "Hunter's Instinct", desc: "Destroy 100 tanks" },
	{ id: "tank1000", name: "Legend of the Arena", desc: "Destroy 1000 tanks" },
	{ id: "thing1", name: "Pop!", desc: "Destroy something" },
	{ id: "thing500", name: "Busy Hands", desc: "Destroy 500 things" },
	{
		id: "thing10000",
		name: "Nothing Left Standing",
		desc: "Destroy 10000 things",
	},
	{ id: "sq10", name: "Warming Up", desc: "Destroy 10 squares" },
	{ id: "sq500", name: "Box Breaker", desc: "Destroy 500 squares" },
	{ id: "sq10000", name: "No More Boxes", desc: "Destroy 10000 squares" },
	up("twin", "Double Trouble"),
	up("machine", "Hold the Trigger"),
	up("sniper", "Long Shot"),
	up("flank", "Eyes in the Back"),
	{
		id: "sniper100",
		name: "Creature of Habit",
		desc: `Upgrade to ${tk("sniper")} 100 times`,
	},
	{ id: "boss1", name: "Giant Slayer", desc: "Destroy a boss" },
	{ id: "boss10", name: "Big Game Hunter", desc: "Destroy 10 bosses" },
	{ id: "pts1k", name: "On the Board", desc: "Reach 1k points" },
	{ id: "pts10k", name: "Climbing", desc: "Reach 10k points" },
	{ id: "pts100k", name: "Serious Contender", desc: "Reach 100k points" },
	{ id: "pts1m", name: "Unstoppable", desc: "Reach 1m points" },
	{
		id: "jackpot",
		name: "Big Payday",
		desc: "Get 20k points in a single kill",
	},
	// 原作は通信の遅れ1000ms。ここは通信がないので、画面のこま数で
	{ id: "lag", name: "Slideshow", desc: "Play below 15 fps" },
	up("triple", "Three Wide"),
	up("triangle", "Full Throttle"),
	up("destroyer", "Heavy Artillery"),
	up("overseer", "Swarm Commander"),
	up("quad", "Four Corners"),
	{
		id: "overseer100",
		name: "Drone Devotee",
		desc: `Upgrade to ${tk("overseer")} 100 times`,
	},
	{ id: "shiny", name: "Lucky Find", desc: "Destroy a green shape" },
	{
		id: "basic45",
		name: "Back to Basics",
		desc: `Reach level 45 as ${tk("basic")}`,
	},
	{ id: "ram1", name: "Bump", desc: "Ram into something" },
	{ id: "ram100", name: "Bumper Car", desc: "Ram into 100 things" },
	{ id: "ram3000", name: "Wrecking Ball", desc: "Ram into 3000 things" },
	{
		id: "minion100",
		name: "Factory Recall",
		desc: `Destroy 100 ${tk("factory")} minions`,
	},
	up("twinflank", "Covered on All Sides"),
	up("assassin", "Out of Sight"),
	up("hunter", "On the Hunt"),
	up("gunner", "Bullet Storm"),
	up("trapper", "Fortify"),
	up("auto3", "Hands Free"),
	up("smasher", "Who Needs Guns"),
	statMax(7, "Speed Demon"),
	statMax(6, "Trigger Happy"),
	statMax(5, "Heavy Hitter"),
	statMax(4, "Piercing"),
	statMax(3, "Bullet Train"),
	statMax(2, "Spiky Personality"),
	statMax(1, "Iron Hide"),
	statMax(0, "Patched Up"),
	up("shotgun", "Spread the Love"),
	{
		id: "spike250k",
		name: "Porcupine",
		desc: `Reach 250k points as ${tk("spike")}`,
	},
	{
		id: "necro50",
		name: "Square Revenge",
		desc: `Destroy 50 ${tk("overlord")}s as ${tk("necro")}`,
	},
];

const KEY = "games:tank:ach";

/** 取った実績と、数えている回数 */
export class Achievements {
	done = new Set<string>();
	counts: Record<string, number> = {};
	onUnlock: (a: Ach) => void = () => {};

	constructor() {
		try {
			const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
			this.done = new Set(s.done ?? []);
			this.counts = s.counts ?? {};
		} catch {
			// 読めなければ空から
		}
	}

	store(): void {
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({ done: [...this.done], counts: this.counts }),
			);
		} catch {
			// 保存できなくても遊べる
		}
	}

	/** 実績を取る */
	get(id: string): void {
		if (this.done.has(id)) return;
		const a = ACHS.find((o) => o.id === id);
		if (!a) return;
		this.done.add(id);
		this.store();
		this.onUnlock(a);
	}

	/** 回数を足し、しきい値をこえた実績を取る */
	add(key: string, n: number, steps: [number, string][]): void {
		const v = (this.counts[key] ?? 0) + n;
		this.counts[key] = v;
		for (const [k, id] of steps) if (v >= k) this.get(id);
		// 毎回は保存しない（ふえるたびに書くと重い）
		if (v % 10 === 0 || v < 10) this.store();
	}
}
