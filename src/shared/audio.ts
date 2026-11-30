/**
 * 音：効果音は その場で 合成（ファイルなし）、BGM は 手書きの MML を @onjmin/dtm で 鳴らす。
 *
 * - AudioContext は 1つだけ。スマホの 自動再生の 制限が あるので、最初の キー／タップで 作る（unlock）。
 *   それより 前に bgm() が 呼ばれたら 曲を 覚えておき、作れた ところで 鳴らす。
 * - ミュートは 出口の 音量を 0 に するだけ（曲は 裏で 進む）。localStorage に 覚える。
 * - dtm は 重い（約 800KB）ので、最初の BGM が 要るまで 動的 import で 遅らせる。
 * - dtm の シーケンサは 0.5 秒 以上 止まる（タブ 切りかえ・画面 ロック）と 黙って 再生を やめる。
 *   自分で 止めたのでは ない 停止は、見えて いれば 最後の 位置から 鳴らし直す（roguelike と 同じ）。
 */

import type { MmlPlayback } from "@onjmin/dtm";

type Dtm = typeof import("@onjmin/dtm");

const MUTE_KEY = "games:mute";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let bgmBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = readMute();

let dtmPromise: Promise<Dtm> | null = null;
const loadDtm = (): Promise<Dtm> => {
	dtmPromise ??= import("@onjmin/dtm");
	return dtmPromise;
};

/** 鳴らしたい 曲（null＝無音） */
let wantBgm: string | null = null;
let playing: MmlPlayback | null = null;
let playingMml: string | null = null;
let token = 0;
let lastStep = 0;

function readMute(): boolean {
	try {
		return localStorage.getItem(MUTE_KEY) === "1";
	} catch {
		return false;
	}
}

/** 最初の 入力で 呼ぶ（shared の 入力が 自動で 呼ぶ）。 */
export const unlockAudio = (): void => {
	if (!ctx) {
		const AC =
			window.AudioContext ??
			(window as unknown as { webkitAudioContext: typeof AudioContext })
				.webkitAudioContext;
		if (!AC) return;
		ctx = new AC();
		master = ctx.createGain();
		master.gain.value = muted ? 0 : 1;
		master.connect(ctx.destination);
		sfxBus = ctx.createGain();
		sfxBus.gain.value = 0.45;
		sfxBus.connect(master);
		bgmBus = ctx.createGain();
		bgmBus.gain.value = 0.6;
		bgmBus.connect(master);
		noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
		const d = noiseBuf.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		if (wantBgm) void startBgm(wantBgm, 0);
	}
	if (ctx.state === "suspended") void ctx.resume();
};

for (const ev of ["keydown", "pointerdown", "touchend"] as const)
	addEventListener(ev, unlockAudio, { capture: true, passive: true });

document.addEventListener("visibilitychange", () => {
	if (!ctx) return;
	if (document.visibilityState === "hidden") void ctx.suspend();
	else {
		void ctx.resume();
		// 隠れて いる あいだに 止まって いたら 続きから
		if (wantBgm && !playing?.isPlaying()) void startBgm(wantBgm, lastStep);
	}
});

export const isMuted = (): boolean => muted;

export const setMuted = (m: boolean): void => {
	muted = m;
	try {
		localStorage.setItem(MUTE_KEY, m ? "1" : "0");
	} catch {
		// 保存できなくても 鳴らしわけは できる
	}
	if (master && ctx)
		master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
};

// ───────── 効果音（合成） ─────────

export interface ToneOpts {
	freq: number;
	/** 終わりの 周波数（指数で 移る） */
	to?: number;
	dur: number;
	type?: OscillatorType;
	vol?: number;
	/** 何秒 あとに 鳴らすか */
	at?: number;
}

export const tone = (o: ToneOpts): void => {
	if (!ctx || !sfxBus) return;
	const t0 = ctx.currentTime + (o.at ?? 0);
	const osc = ctx.createOscillator();
	osc.type = o.type ?? "square";
	osc.frequency.setValueAtTime(o.freq, t0);
	if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
	const g = ctx.createGain();
	g.gain.setValueAtTime(0.0001, t0);
	g.gain.exponentialRampToValueAtTime(o.vol ?? 0.3, t0 + 0.005);
	g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
	osc.connect(g).connect(sfxBus);
	osc.start(t0);
	osc.stop(t0 + o.dur + 0.02);
};

export interface NoiseOpts {
	dur: number;
	/** 帯域フィルタの 中心（Hz） */
	freq?: number;
	to?: number;
	/** 帯域の 鋭さ */
	q?: number;
	vol?: number;
	at?: number;
}

export const noise = (o: NoiseOpts): void => {
	if (!ctx || !sfxBus || !noiseBuf) return;
	const t0 = ctx.currentTime + (o.at ?? 0);
	const src = ctx.createBufferSource();
	src.buffer = noiseBuf;
	const f = ctx.createBiquadFilter();
	f.type = "bandpass";
	f.Q.value = o.q ?? 1.2;
	f.frequency.setValueAtTime(o.freq ?? 1000, t0);
	if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
	const g = ctx.createGain();
	g.gain.setValueAtTime(o.vol ?? 0.3, t0);
	g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
	src.connect(f).connect(g).connect(sfxBus);
	src.start(t0, Math.random() * 0.5);
	src.stop(t0 + o.dur + 0.02);
};

/** 音名（"c5" "f+4" "b-3"）→ 周波数。ジングル用。 */
export const noteHz = (n: string): number => {
	const m = /^([a-g])([+-]?)(\d)$/.exec(n);
	if (!m) return 440;
	const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[
		m[1] as "c" | "d" | "e" | "f" | "g" | "a" | "b"
	];
	const semi =
		base + (m[2] === "+" ? 1 : m[2] === "-" ? -1 : 0) + (Number(m[3]) - 4) * 12;
	return 440 * 2 ** ((semi - 9) / 12);
};

/** 音名の 列を 順に 鳴らす（"r" は 休み）。step は 1音の 秒。 */
export const jingle = (
	notes: string[],
	step: number,
	opts: Omit<ToneOpts, "freq" | "dur" | "at"> & { hold?: number } = {},
): void => {
	notes.forEach((n, i) => {
		if (n === "r") return;
		for (const part of n.split("/"))
			tone({
				...opts,
				freq: noteHz(part),
				dur: step * (i === notes.length - 1 ? (opts.hold ?? 3) : 1.1),
				at: i * step,
			});
	});
};

// ───────── BGM（MML） ─────────

/** 曲を 鳴らす（同じ 曲なら そのまま）。null で 止める。 */
export const bgm = (mml: string | null): void => {
	if (mml === wantBgm && (playing?.isPlaying() || !ctx)) return;
	wantBgm = mml;
	lastStep = 0;
	stopPlaying();
	if (mml && ctx) void startBgm(mml, 0);
};

const stopPlaying = (): void => {
	token++;
	playing?.stop();
	playing = null;
	playingMml = null;
};

const startBgm = async (mml: string, startStep: number): Promise<void> => {
	if (!ctx || !bgmBus) return;
	stopPlaying();
	const my = token;
	try {
		const dtm = await loadDtm();
		if (my !== token || wantBgm !== mml) return;
		playing = dtm.playMML(mml, {
			loop: true,
			audioContext: ctx,
			destination: bgmBus,
			pauseWhenHidden: false,
			startStep: startStep || undefined,
			onTick: (s) => {
				if (my === token) lastStep = s;
			},
			onStop: () => {
				// 自分で 止めたのでは ない 停止（停滞）。見えて いれば 続きから
				if (my !== token || wantBgm !== mml) return;
				if (document.visibilityState === "visible")
					void startBgm(mml, lastStep);
			},
		});
		playingMml = mml;
	} catch (e) {
		console.warn("[audio] BGM を 鳴らせませんでした", e);
	}
};

/** いま 鳴って いる 曲（テスト用） */
export const currentBgm = (): string | null => playingMml;
