/**
 * 音：効果音はその場で合成（ファイルなし）、BGMは手書きのMMLを @onjmin/dtm で鳴らす。
 *
 * - AudioContext は1つだけ。スマホの自動再生の制限があるので、最初のキー／タップで作る（unlock）。
 *   それより前に bgm() が呼ばれたら曲を覚えておき、作れたところで鳴らす。
 * - ミュートは出口の音量を0にするだけ（曲は裏で進む）。localStorage に覚える。
 * - dtm は重い（約800KB）ので、最初のBGMが要るまで動的 import で遅らせる。
 * - dtm のシーケンサは0.5秒以上止まる（タブ切り替え・画面ロック）と黙って再生をやめる。
 *   自分で止めたのではない停止は、見えていれば最後の位置から鳴らし直す（roguelike と同じ）。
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

/** 鳴らしたい曲（null＝無音） */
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

/** 最初の入力で呼ぶ（shared の入力が自動で呼ぶ）。 */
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
		// 隠れている間に止まっていたら続きから
		if (wantBgm && !playing?.isPlaying()) void startBgm(wantBgm, lastStep);
	}
});

export const isMuted = (): boolean => muted;

export const setMuted = (m: boolean): void => {
	muted = m;
	try {
		localStorage.setItem(MUTE_KEY, m ? "1" : "0");
	} catch {
		// 保存できなくても鳴らし分けはできる
	}
	if (master && ctx)
		master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
};

// ───────── 効果音（合成） ─────────

export interface ToneOpts {
	freq: number;
	/** 終わりの周波数（指数で移る） */
	to?: number;
	dur: number;
	type?: OscillatorType;
	vol?: number;
	/** 何秒後に鳴らすか */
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
	/** 帯域フィルタの中心（Hz） */
	freq?: number;
	to?: number;
	/** 帯域の鋭さ */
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

/** 音名（"c5" "f+4" "b-3"）→周波数。ジングル用。 */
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

/** 音名の列を順に鳴らす（"r" は休み）。step は1音の秒数。 */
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

/** 曲を鳴らす（同じ曲ならそのまま）。null で止める。 */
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
				// 自分で止めたのではない停止（停滞）。見えていれば続きから
				if (my !== token || wantBgm !== mml) return;
				if (document.visibilityState === "visible")
					void startBgm(mml, lastStep);
			},
		});
		playingMml = mml;
	} catch (e) {
		console.warn("[audio] BGMを鳴らせませんでした", e);
	}
};

/** 今鳴っている曲（テスト用） */
export const currentBgm = (): string | null => playingMml;
