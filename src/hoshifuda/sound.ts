// 効果音（その場で 合成。ファイルは 使わない）。

import { jingle, noise, tone } from "../shared/audio";

export const se = {
	pick: () => tone({ freq: 880, dur: 0.04, type: "triangle", vol: 0.12 }),
	draw: () => noise({ dur: 0.12, freq: 2600, to: 5200, q: 1.5, vol: 0.08 }),
	play: () => {
		tone({ freq: 420, to: 640, dur: 0.1, type: "triangle", vol: 0.2 });
		noise({ dur: 0.08, freq: 1800, vol: 0.06 });
	},
	/** カットインが すべりこむ */
	whoosh: () => {
		noise({ dur: 0.28, freq: 600, to: 3200, q: 1.2, vol: 0.18 });
		tone({ freq: 220, to: 660, dur: 0.22, type: "sawtooth", vol: 0.04 });
	},
	/** カットインが 止まる 瞬間 */
	cutStop: () => {
		tone({ freq: 1320, dur: 0.06, type: "square", vol: 0.05 });
		tone({ freq: 1980, dur: 0.14, type: "triangle", vol: 0.08, at: 0.04 });
	},
	legend: () =>
		jingle(["c5/g5", "e5/c6", "g5/e6", "c6/g6"], 0.07, {
			type: "square",
			vol: 0.07,
			hold: 8,
		}),
	land: () => {
		noise({ dur: 0.18, freq: 420, to: 90, vol: 0.3 });
		tone({ freq: 130, to: 50, dur: 0.18, type: "sine", vol: 0.35 });
	},
	reveal: () => jingle(["e5", "b5"], 0.05, { type: "triangle", vol: 0.12 }),
	spell: () =>
		jingle(["g5", "c6", "e6", "g6"], 0.045, { type: "triangle", vol: 0.12 }),
	swing: () => noise({ dur: 0.16, freq: 900, to: 2600, q: 2, vol: 0.14 }),
	hit: () => {
		noise({ dur: 0.12, freq: 1400, to: 300, vol: 0.28 });
		tone({ freq: 180, to: 80, dur: 0.1, type: "square", vol: 0.06 });
	},
	big: () => {
		noise({ dur: 0.3, freq: 800, to: 100, vol: 0.34 });
		tone({ freq: 160, to: 45, dur: 0.3, type: "sawtooth", vol: 0.14 });
	},
	die: () => {
		noise({ dur: 0.35, freq: 2400, to: 300, q: 0.8, vol: 0.16 });
		tone({ freq: 500, to: 90, dur: 0.32, type: "square", vol: 0.07 });
	},
	heal: () =>
		jingle(["e5", "g5", "c6", "e6"], 0.055, { type: "triangle", vol: 0.16 }),
	buff: () => jingle(["c5", "g5", "c6"], 0.05, { type: "square", vol: 0.06 }),
	shield: () =>
		tone({ freq: 1600, to: 900, dur: 0.15, type: "triangle", vol: 0.15 }),
	glass: () => {
		noise({ dur: 0.2, freq: 5200, q: 3, vol: 0.12 });
		tone({ freq: 2400, to: 1200, dur: 0.18, type: "triangle", vol: 0.08 });
	},
	freeze: () => {
		noise({ dur: 0.3, freq: 6000, to: 2000, q: 4, vol: 0.12 });
		tone({ freq: 1800, to: 2600, dur: 0.2, type: "sine", vol: 0.08 });
	},
	seal: () => tone({ freq: 300, to: 150, dur: 0.3, type: "square", vol: 0.08 }),
	bolt: () => {
		noise({ dur: 0.4, freq: 3000, to: 200, vol: 0.34 });
		tone({ freq: 90, to: 40, dur: 0.35, type: "sawtooth", vol: 0.16 });
	},
	clang: () => {
		tone({ freq: 1250, dur: 0.25, type: "square", vol: 0.06 });
		tone({ freq: 1870, dur: 0.2, type: "triangle", vol: 0.1, at: 0.01 });
		noise({ dur: 0.08, freq: 4000, vol: 0.1 });
	},
	tension: () =>
		tone({ freq: 300, to: 900, dur: 0.2, type: "square", vol: 0.08 }),
	tensionMax: () =>
		jingle(["c6", "e6", "g6"], 0.05, { type: "square", vol: 0.07, hold: 5 }),
	skill: () => {
		noise({ dur: 0.5, freq: 400, to: 3000, q: 1, vol: 0.2 });
		jingle(["c5", "e5", "g5", "c6", "e6", "g6"], 0.05, {
			type: "square",
			vol: 0.08,
			hold: 8,
		});
	},
	turn: () => jingle(["c5", "g5", "c6"], 0.07, { type: "triangle", vol: 0.15 }),
	enemyTurn: () => jingle(["a4", "e5"], 0.09, { type: "square", vol: 0.06 }),
	tick: () => tone({ freq: 1500, dur: 0.03, type: "square", vol: 0.04 }),
	fortune: () => jingle(["a5", "e6", "a6"], 0.07, { type: "sine", vol: 0.15 }),
	burn: () => noise({ dur: 0.5, freq: 600, to: 200, q: 0.6, vol: 0.2 }),
	coin: () => {
		for (let i = 0; i < 6; i++)
			tone({ freq: 2200, dur: 0.03, type: "square", vol: 0.03, at: i * 0.12 });
	},
	slam: () => {
		noise({ dur: 0.4, freq: 300, to: 60, vol: 0.4 });
		tone({ freq: 70, to: 35, dur: 0.4, type: "sawtooth", vol: 0.2 });
	},
	win: () =>
		jingle(["c5", "e5", "g5", "c6", "r", "g5", "c6"], 0.11, {
			type: "square",
			vol: 0.1,
			hold: 8,
		}),
	lose: () =>
		jingle(["g4", "f4", "e-4", "c4"], 0.18, {
			type: "triangle",
			vol: 0.18,
			hold: 6,
		}),
	ng: () => tone({ freq: 200, dur: 0.1, type: "square", vol: 0.06 }),
};
