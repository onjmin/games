// 効果音（その場で合成）。

import { jingle, noise, tone } from "../shared/audio";

let lastShot = 0;
let lastHurt = 0;

export const se = {
	/** 自分の発射（重ならないように間引く） */
	shot: (big: boolean) => {
		const now = performance.now();
		if (now - lastShot < 55) return;
		lastShot = now;
		if (big) {
			noise({ dur: 0.22, freq: 500, to: 120, vol: 0.32 });
			tone({ freq: 120, to: 45, dur: 0.2, type: "sine", vol: 0.3 });
		} else noise({ dur: 0.06, freq: 1800, to: 700, q: 1.4, vol: 0.09 });
	},
	hurt: () => {
		const now = performance.now();
		if (now - lastHurt < 120) return;
		lastHurt = now;
		noise({ dur: 0.12, freq: 600, to: 200, vol: 0.22 });
		tone({ freq: 160, to: 70, dur: 0.1, type: "square", vol: 0.05 });
	},
	pop: (big: boolean) => {
		tone({
			freq: big ? 520 : 880,
			to: big ? 1040 : 1320,
			dur: 0.07,
			type: "triangle",
			vol: 0.1,
		});
	},
	kill: () =>
		jingle(["e5", "g5", "c6"], 0.06, { type: "square", vol: 0.06, hold: 4 }),
	level: () =>
		jingle(["c5", "e5", "g5"], 0.05, { type: "triangle", vol: 0.12 }),
	evolve: () =>
		jingle(["g4", "c5", "e5", "g5", "c6"], 0.055, {
			type: "square",
			vol: 0.07,
			hold: 6,
		}),
	stat: () =>
		tone({ freq: 660, to: 990, dur: 0.06, type: "triangle", vol: 0.1 }),
	die: () => {
		noise({ dur: 0.5, freq: 900, to: 80, vol: 0.35 });
		tone({ freq: 300, to: 50, dur: 0.5, type: "sawtooth", vol: 0.08 });
	},
	click: () => tone({ freq: 900, dur: 0.03, type: "triangle", vol: 0.08 }),
};
