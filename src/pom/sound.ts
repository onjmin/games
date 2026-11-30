// 効果音（その場で 合成。ファイルは 使わない）。名前で 引く。

import { jingle, noise, tone } from "../shared/audio";

export const se = {
	jump: () => tone({ freq: 380, to: 760, dur: 0.1, vol: 0.1 }),
	puff: () =>
		tone({ freq: 540, to: 360, dur: 0.09, type: "triangle", vol: 0.22 }),
	exhale: () => noise({ dur: 0.18, freq: 1400, to: 500, vol: 0.22 }),
	inhale: () => noise({ dur: 0.24, freq: 500, to: 2400, q: 2, vol: 0.16 }),
	gulp: () => tone({ freq: 240, to: 110, dur: 0.12, vol: 0.14 }),
	spit: () => {
		tone({ freq: 900, to: 300, dur: 0.14, vol: 0.12 });
		noise({ dur: 0.12, freq: 2200, vol: 0.1 });
	},
	swallow: () =>
		tone({ freq: 330, to: 140, dur: 0.22, type: "triangle", vol: 0.3 }),
	copy: () => jingle(["c5", "e5", "g5", "c6"], 0.06, { vol: 0.1, hold: 5 }),
	drop: () =>
		tone({ freq: 760, to: 300, dur: 0.25, type: "triangle", vol: 0.2 }),
	hit: () => noise({ dur: 0.1, freq: 1500, to: 400, vol: 0.22 }),
	defeat: () => {
		noise({ dur: 0.2, freq: 900, to: 200, vol: 0.22 });
		tone({ freq: 600, to: 1200, dur: 0.08, vol: 0.06 });
	},
	hurt: () =>
		tone({ freq: 520, to: 130, dur: 0.3, type: "sawtooth", vol: 0.14 }),
	star: () => {
		tone({ freq: 1320, dur: 0.06, vol: 0.06 });
		tone({ freq: 1760, dur: 0.12, vol: 0.06, at: 0.05 });
	},
	heal: () => jingle(["e5", "g5", "c6"], 0.07, { type: "triangle", vol: 0.25 }),
	land: () => noise({ dur: 0.06, freq: 300, vol: 0.1 }),
	fire: () => noise({ dur: 0.2, freq: 500, to: 260, q: 0.7, vol: 0.18 }),
	cutter: () =>
		tone({ freq: 1400, to: 700, dur: 0.15, type: "triangle", vol: 0.18 }),
	spark: () => {
		noise({ dur: 0.08, freq: 4000, q: 3, vol: 0.1 });
		tone({ freq: 2200, to: 1800, dur: 0.05, vol: 0.03 });
	},
	block: () => noise({ dur: 0.14, freq: 700, to: 260, vol: 0.22 }),
	flag: () => jingle(["g5", "c6", "e6"], 0.07, { vol: 0.08 }),
	door: () =>
		tone({ freq: 300, to: 900, dur: 0.3, type: "triangle", vol: 0.2 }),
	roar: () => {
		noise({ dur: 0.9, freq: 200, to: 90, q: 0.8, vol: 0.4 });
		tone({ freq: 95, to: 60, dur: 0.9, type: "sawtooth", vol: 0.12 });
	},
	stomp: () => {
		noise({ dur: 0.25, freq: 140, to: 60, q: 0.7, vol: 0.45 });
		tone({ freq: 80, to: 40, dur: 0.25, type: "sine", vol: 0.4 });
	},
	throwRock: () => noise({ dur: 0.12, freq: 600, to: 1300, vol: 0.14 }),
	bossHit: () => {
		noise({ dur: 0.12, freq: 900, to: 300, vol: 0.28 });
		tone({ freq: 220, to: 120, dur: 0.12, vol: 0.1 });
	},
	boom: () => noise({ dur: 0.35, freq: 320, to: 80, q: 0.6, vol: 0.38 }),
	miss: () =>
		jingle(["c6", "g5", "e5", "c5", "r", "g4", "c4"], 0.1, {
			vol: 0.1,
			hold: 4,
		}),
	clear: () =>
		jingle(["g4", "c5", "e5", "g5", "r", "e5", "g5", "c6/e6"], 0.09, {
			vol: 0.1,
			hold: 8,
		}),
	bossDown: () =>
		jingle(["c5", "d5", "e5", "g5", "c6"], 0.08, {
			type: "triangle",
			vol: 0.25,
			hold: 6,
		}),
	dash: () => noise({ dur: 0.12, freq: 900, to: 2000, q: 1, vol: 0.12 }),
	slide: () => noise({ dur: 0.24, freq: 1800, to: 500, q: 0.8, vol: 0.16 }),
	summon: () =>
		jingle(["g5", "c6", "e6", "g6"], 0.05, { type: "triangle", vol: 0.22 }),
	recall: () =>
		jingle(["g6", "e6", "c6"], 0.05, { type: "triangle", vol: 0.2 }),
	helperHurt: () =>
		tone({ freq: 640, to: 220, dur: 0.18, type: "triangle", vol: 0.2 }),
	helperDown: () =>
		jingle(["e5", "c5", "a4"], 0.09, { type: "triangle", vol: 0.22 }),
	boing: () =>
		tone({ freq: 220, to: 880, dur: 0.18, type: "triangle", vol: 0.25 }),
	swim: () => noise({ dur: 0.1, freq: 700, to: 400, q: 1.5, vol: 0.08 }),
	splash: () => noise({ dur: 0.25, freq: 1200, to: 300, q: 0.8, vol: 0.18 }),
	water: () => noise({ dur: 0.1, freq: 1600, to: 900, q: 2, vol: 0.1 }),
	tide: () => noise({ dur: 1.2, freq: 300, to: 700, q: 0.6, vol: 0.12 }),
	freeze: () => {
		tone({ freq: 1800, to: 2600, dur: 0.12, type: "triangle", vol: 0.12 });
		noise({ dur: 0.15, freq: 5000, q: 4, vol: 0.06 });
	},
	icebreath: () => noise({ dur: 0.18, freq: 3000, to: 1800, q: 1.5, vol: 0.1 }),
	coldPuff: () => noise({ dur: 0.15, freq: 2600, to: 1600, q: 1.5, vol: 0.06 }),
	kick: () => tone({ freq: 300, to: 160, dur: 0.08, vol: 0.18 }),
	shatter: () => {
		noise({ dur: 0.14, freq: 4200, to: 2000, q: 2, vol: 0.14 });
		tone({ freq: 2400, to: 1800, dur: 0.06, vol: 0.05 });
	},
	crack: () => noise({ dur: 0.08, freq: 3000, q: 4, vol: 0.08 }),
	thud: () => {
		noise({ dur: 0.18, freq: 160, to: 70, q: 0.7, vol: 0.32 });
		tone({ freq: 90, to: 50, dur: 0.16, type: "sine", vol: 0.25 });
	},
	stoneOn: () =>
		tone({ freq: 160, to: 90, dur: 0.12, type: "square", vol: 0.08 }),
	hammer: () => noise({ dur: 0.1, freq: 900, to: 500, q: 1, vol: 0.18 }),
	whoosh: () => noise({ dur: 0.16, freq: 1600, to: 3000, q: 1, vol: 0.12 }),
	glide: () =>
		tone({ freq: 700, to: 900, dur: 0.08, type: "triangle", vol: 0.08 }),
	lava: () => {
		noise({ dur: 0.3, freq: 600, to: 200, q: 0.7, vol: 0.25 });
		tone({ freq: 400, to: 900, dur: 0.12, vol: 0.06 });
	},
	steam: () => noise({ dur: 0.4, freq: 2200, to: 800, q: 0.5, vol: 0.12 }),
	bubble: () =>
		tone({ freq: 300, to: 600, dur: 0.08, type: "sine", vol: 0.12 }),
	geyser: () => noise({ dur: 0.6, freq: 400, to: 1200, q: 0.6, vol: 0.28 }),
	crumble: () => noise({ dur: 0.2, freq: 500, to: 200, q: 1, vol: 0.14 }),
	windWarn: () => noise({ dur: 0.9, freq: 500, to: 1400, q: 1.2, vol: 0.08 }),
	gust: () => noise({ dur: 2.2, freq: 900, to: 600, q: 0.7, vol: 0.14 }),
	tick: () => tone({ freq: 1600, dur: 0.03, type: "square", vol: 0.04 }),
	tock: () => tone({ freq: 1000, dur: 0.05, type: "square", vol: 0.06 }),
	gateOpen: () =>
		jingle(["c5", "g5", "c6"], 0.05, { type: "triangle", vol: 0.18 }),
	gateClose: () =>
		tone({ freq: 200, to: 120, dur: 0.2, type: "square", vol: 0.1 }),
	seed: () =>
		jingle(["e6", "g6", "b6", "e7"], 0.06, {
			type: "triangle",
			vol: 0.2,
			hold: 4,
		}),
	oneUp: () =>
		jingle(["e5", "g5", "e6", "c6", "d6", "g6"], 0.07, { vol: 0.1, hold: 3 }),
	// ───── 技（剣・斧・ドラゴン・魔女・ユニコーン と ためわざ） ─────
	slash: () => noise({ dur: 0.09, freq: 3400, to: 1600, q: 1.4, vol: 0.14 }),
	slashBig: () => {
		noise({ dur: 0.18, freq: 2600, to: 900, q: 1, vol: 0.18 });
		tone({ freq: 1200, to: 500, dur: 0.12, type: "triangle", vol: 0.06 });
	},
	thrust: () => noise({ dur: 0.14, freq: 1200, to: 3600, q: 1.6, vol: 0.14 }),
	chop: () => {
		noise({ dur: 0.12, freq: 500, to: 250, q: 1, vol: 0.22 });
		tone({ freq: 180, to: 110, dur: 0.08, type: "square", vol: 0.05 });
	},
	axeSpin: () => noise({ dur: 0.08, freq: 1100, to: 1800, q: 2, vol: 0.06 }),
	quake: () => {
		noise({ dur: 0.3, freq: 200, to: 70, q: 0.6, vol: 0.32 });
		tone({ freq: 70, to: 40, dur: 0.25, type: "sine", vol: 0.28 });
	},
	spin: () => noise({ dur: 0.22, freq: 900, to: 2600, q: 1.2, vol: 0.1 }),
	wave: () =>
		tone({ freq: 500, to: 1600, dur: 0.18, type: "triangle", vol: 0.14 }),
	charge: () =>
		tone({ freq: 300, to: 700, dur: 0.25, type: "triangle", vol: 0.06 }),
	chargeReady: () =>
		jingle(["c6", "g6"], 0.04, { type: "triangle", vol: 0.12 }),
	flap: () => noise({ dur: 0.1, freq: 600, to: 300, q: 0.8, vol: 0.12 }),
	ember: () => noise({ dur: 0.12, freq: 700, to: 300, q: 0.8, vol: 0.1 }),
	fireball: () => {
		noise({ dur: 0.16, freq: 600, to: 250, q: 0.7, vol: 0.18 });
		tone({ freq: 300, to: 160, dur: 0.1, type: "sawtooth", vol: 0.04 });
	},
	pop: () => noise({ dur: 0.12, freq: 900, to: 300, q: 0.7, vol: 0.14 }),
	burn: () => noise({ dur: 0.4, freq: 800, to: 400, q: 0.5, vol: 0.1 }),
	magic: () => jingle(["e6", "b6"], 0.035, { type: "triangle", vol: 0.12 }),
	platform: () =>
		jingle(["c6", "e6", "g6"], 0.04, { type: "triangle", vol: 0.14 }),
	broom: () => noise({ dur: 0.3, freq: 1400, to: 2400, q: 1, vol: 0.1 }),
	bolt: () => {
		noise({ dur: 0.25, freq: 5000, to: 1500, q: 1.5, vol: 0.16 });
		tone({ freq: 1800, to: 300, dur: 0.2, type: "square", vol: 0.04 });
	},
	burst: () => {
		noise({ dur: 0.35, freq: 3000, to: 600, q: 0.8, vol: 0.2 });
		tone({ freq: 900, to: 1800, dur: 0.15, type: "triangle", vol: 0.06 });
	},
	gallop: () =>
		tone({ freq: 260, to: 200, dur: 0.05, type: "square", vol: 0.05 }),
	neigh: () =>
		tone({ freq: 900, to: 1400, dur: 0.22, type: "triangle", vol: 0.1 }),
	grind: () => noise({ dur: 0.45, freq: 300, to: 160, q: 2, vol: 0.18 }),
	swoop: () => noise({ dur: 0.3, freq: 900, to: 500, q: 1.2, vol: 0.12 }),
	chirp: () =>
		jingle(["a6", "e6", "a6"], 0.035, { type: "triangle", vol: 0.1 }),
	ink: () => noise({ dur: 0.18, freq: 500, to: 900, q: 2, vol: 0.12 }),
	select: () => tone({ freq: 880, dur: 0.05, vol: 0.06 }),
	confirm: () => jingle(["c6", "g6"], 0.05, { vol: 0.07 }),
	pause: () => jingle(["e6", "c6"], 0.05, { vol: 0.07 }),
};
