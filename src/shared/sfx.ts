// 効果音のファイル（RPGEN の素材など）を、測った大きさから目標の大きさにそろえて鳴らす。
// 取れないときと、読みこみが終わる前は、その場で合成した音にかえる。
//
// ■ 大きさ（ラウドネス）
// 素材のままだと大きさが 20 LU 近くばらつく。そこで素材ごとに測った大きさ（loud）から、
// 区分ごとの目標（target。最終出力の LUFS。BGM は -23）になるよう倍率をかける
// （roguelike の data/audio/loudness.ts と同じ考え。Sony ASWG-R001・EBU R128）。
// - L：48kHz・ステレオ（モノラルは L=R）にして測った M-max（400 ms 窓の最大）。400 ms より短い音は、
//   鳴っている時間（10 ms ごとに -50 dBFS を超えるか。200〜400 ms に丸める）で 10·log10(400/有音 ms) を足す。
// - true peak が -1 dBTP を超えないよう、倍率をおさえる。補正は -24〜+12 dB に収める。
// - head：頭の無音（ms）。鳴らすときはとばす（押してからの遅れをなくす）。
// 素材を足したり替えたりしたら `node scripts/se-loudness.mjs <ソフトのid>` で測りなおす。

import { playSample, preloadSamples } from "./audio";

/** shared/audio.ts の効果音の音量（0.45）の dB */
const BUS_DB = 20 * Math.log10(0.45);
const PEAK_MAX = -1;

/** 測った大きさ [L（LUFS）, true peak（dBTP）, 頭の無音（ms）] */
export type Loud = [number, number, number];

export interface SfxOpts {
	/** 同じ音を続けて鳴らすときの最短の間（秒）。続けて呼ばれる音が重なって大きくなりすぎないように */
	gap?: number;
}

/**
 * 素材の音を作る関数を返す。dir は public/ の下の置き場所（"pom/se"）。
 * 作った音は、ページを開いたときにまとめて先読みする。
 * 鳴らすときに rate（速さ。音の高さもかわる）を渡せる。合成の音にも同じ rate を渡す。
 */
export const sampleSfx = <K extends string>(
	dir: string,
	target: Record<K, number>,
	loud: Record<string, Loud>,
) => {
	return (
		id: string,
		kind: K,
		synth: (rate: number) => void,
		opts: SfxOpts = {},
	): ((rate?: number) => void) => {
		const url = `${import.meta.env.BASE_URL}${dir}/${id}.mp3`;
		const [l, tp, head] = loud[id] ?? [target[kind] - BUS_DB, -20, 0];
		let db = target[kind] - l - BUS_DB;
		db = Math.min(db, PEAK_MAX - tp - BUS_DB);
		db = Math.max(-24, Math.min(12, db));
		const gain = 10 ** (db / 20);
		const gapMs = (opts.gap ?? 0) * 1000;
		let last = -Infinity;
		preloadSamples([url]);
		return (rate = 1) => {
			const now = performance.now();
			if (now - last < gapMs) return;
			last = now;
			if (!playSample(url, gain, head / 1000, rate)) synth(rate);
		};
	};
};
