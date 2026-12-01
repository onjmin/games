// 効果音（その場で 合成。ファイルは 使わない）。

import { jingle, noise, tone } from "../shared/audio";

export const se = {
	pick: () => tone({ freq: 880, dur: 0.04, type: "triangle", vol: 0.12 }),
	play: () => {
		tone({ freq: 420, to: 640, dur: 0.1, type: "triangle", vol: 0.2 });
		noise({ dur: 0.08, freq: 1800, vol: 0.06 });
	},
	spell: () =>
		jingle(["g5", "c6", "e6"], 0.05, { type: "triangle", vol: 0.12 }),
	hit: () => noise({ dur: 0.12, freq: 1400, to: 300, vol: 0.25 }),
	big: () => {
		noise({ dur: 0.25, freq: 800, to: 120, vol: 0.3 });
		tone({ freq: 160, to: 60, dur: 0.25, type: "sawtooth", vol: 0.12 });
	},
	die: () => tone({ freq: 500, to: 90, dur: 0.3, type: "square", vol: 0.08 }),
	heal: () => jingle(["e5", "g5", "c6"], 0.06, { type: "triangle", vol: 0.18 }),
	shield: () =>
		tone({ freq: 1600, to: 900, dur: 0.15, type: "triangle", vol: 0.15 }),
	tension: () =>
		tone({ freq: 300, to: 900, dur: 0.2, type: "square", vol: 0.08 }),
	skill: () =>
		jingle(["c5", "e5", "g5", "c6", "e6"], 0.06, {
			type: "square",
			vol: 0.08,
			hold: 6,
		}),
	turn: () => jingle(["c5", "g5"], 0.08, { type: "triangle", vol: 0.15 }),
	fortune: () => jingle(["a5", "e6", "a6"], 0.07, { type: "sine", vol: 0.15 }),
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
