/**
 * 音：効果音はその場で合成するか素材のファイルを鳴らし（shared/sfx.ts）、BGMは手書きのMMLを @onjmin/dtm で鳴らす。
 *
 * - AudioContext は1つだけ。スマホの自動再生の制限があるので、最初のキー／タップで作る（unlock）。
 *   それより前に bgm() が呼ばれたら曲を覚えておき、作れたところで鳴らす。
 * - ミュートは出口の音量を0にするだけ（曲は裏で進む）。localStorage に覚える。
 * - Claude のアプリの中のブラウザ（quiet）では、スピーカーの手前に音量計をはさみ、その先を0にする。
 *   鳴らす処理はふだんどおり動き、Claude は window.__heard() で出た音の大きさと鳴ったものを読む。
 * - dtm は重い（約800KB）ので、最初のBGMが要るまで動的 import で遅らせる。
 * - dtm のシーケンサは0.5秒以上止まる（タブ切り替え・画面ロック）と黙って再生をやめる。
 *   自分で止めたのではない停止は、見えていれば最後の位置から鳴らし直す（roguelike と同じ）。
 * - 楽器の音色（Voice）を渡すと、playMML の内蔵の矩形波のかわりに、こちらで弦やハープらしく鳴らす。
 * - bgm() に mp3 などのファイルの URL を渡すと、そのファイルをくり返し鳴らす（isBgmFile）。
 */

import type { MmlPlayback, PlayNoteEvent } from "@onjmin/dtm";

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
/** その曲のトラックごとの音色（なければ内蔵の矩形波） */
let wantVoices: Voice[] | undefined;
let reverbIn: GainNode | null = null;
let playing: Pick<MmlPlayback, "stop" | "isPlaying"> | null = null;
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
		if (quiet) {
			ear = ctx.createAnalyser();
			ear.fftSize = 2048;
			const silent = ctx.createGain();
			silent.gain.value = 0;
			master.connect(ear).connect(silent).connect(ctx.destination);
			listen(ctx, ear);
		} else master.connect(ctx.destination);
		sfxBus = ctx.createGain();
		sfxBus.gain.value = 0.45;
		sfxBus.connect(master);
		bgmBus = ctx.createGain();
		bgmBus.gain.value = 0.6;
		bgmBus.connect(master);
		noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
		const d = noiseBuf.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		for (const url of sampleBytes.keys()) decodeSample(url);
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

/** もう音を出せるか（ページを開いてから一度も触れていないと、ブラウザが音を止めている） */
export const audioReady = (): boolean => ctx !== null;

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

// ───────── Claude 用の耳（quiet） ─────────
// Claude のアプリの中のブラウザ（UA に "Claude/" が入る）では、PC のスピーカーから音を出さない。
// 出口（master）の先に音量計（ear）をはさみ、その先を音量0にする。<audio> のボイスもこの道に通す。
// 音量計は50msごとに読んで30秒ぶん覚え、鳴らしたファイル・BGMといっしょに window.__heard() で返す。

const quiet = /\bClaude\//.test(navigator.userAgent);
let ear: AnalyserNode | null = null;
/** 50msごとの音量（peak は振幅の最大、sq は2乗の平均） */
const ticks: { t: number; peak: number; sq: number }[] = [];
/** 鳴らしたもの（ファイル名・BGM） */
const heard: { t: number; what: string }[] = [];

const note = (what: string): void => {
	if (!quiet) return;
	let w = what;
	try {
		w = decodeURI(what);
	} catch {
		// そのまま覚える
	}
	heard.push({ t: performance.now(), what: w });
	if (heard.length > 200) heard.shift();
};

const listen = (c: AudioContext, an: AnalyserNode): void => {
	const buf = new Float32Array(an.fftSize);
	setInterval(() => {
		if (c.state !== "running") return;
		an.getFloatTimeDomainData(buf);
		let peak = 0;
		let sq = 0;
		for (const v of buf) {
			peak = Math.max(peak, Math.abs(v));
			sq += v * v;
		}
		ticks.push({ t: performance.now(), peak, sq: sq / buf.length });
		if (ticks.length > 600) ticks.shift();
	}, 50);
};

/** 直近 ms ミリ秒に出た音の大きさ（dBFS、無音は null）と、鳴らしたもの */
const heardLast = (ms = 3000) => {
	const from = performance.now() - ms;
	const ts = ticks.filter((k) => k.t >= from);
	const db = (x: number) =>
		x > 0 ? Math.round(200 * Math.log10(x)) / 10 : null;
	return {
		peak: db(Math.max(0, ...ts.map((k) => k.peak))),
		rms: db(Math.sqrt(ts.reduce((s, k) => s + k.sq, 0) / (ts.length || 1))),
		what: heard.filter((h) => h.t >= from).map((h) => h.what),
	};
};

if (quiet) {
	Object.assign(window, { __heard: heardLast });
	// <audio> は AudioContext に通して ear で聞く（できる前に鳴ったものは消音するだけ）
	const routed = new WeakSet<HTMLMediaElement>();
	const play = HTMLMediaElement.prototype.play;
	HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
		if (!routed.has(this)) {
			routed.add(this);
			try {
				if (!ctx || !master) throw 0;
				ctx.createMediaElementSource(this).connect(master);
			} catch {
				this.muted = true;
			}
		}
		note(this.currentSrc || this.src);
		return play.call(this);
	};
}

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

// ───────── 効果音（ファイル） ─────────
// mp3 などを先に取っておき、AudioContext ができたら解いておく（unlock のあと）。
// まだ解けていない・取れなかった音は playSample が false を返すので、呼ぶ側で合成の音にかえる。

const sampleBytes = new Map<string, Promise<ArrayBuffer | null>>();
const sampleBufs = new Map<string, AudioBuffer | null | Promise<void>>();

const fetchSample = (url: string): Promise<ArrayBuffer | null> => {
	let p = sampleBytes.get(url);
	if (!p) {
		p = fetch(url)
			.then((r) => (r.ok ? r.arrayBuffer() : null))
			.catch(() => null);
		sampleBytes.set(url, p);
	}
	return p;
};

const decodeSample = (url: string): void => {
	if (!ctx || sampleBufs.has(url)) return;
	const c = ctx;
	sampleBufs.set(
		url,
		fetchSample(url).then(async (bytes) => {
			let buf: AudioBuffer | null = null;
			if (bytes)
				try {
					buf = await c.decodeAudioData(bytes.slice(0));
				} catch {
					// 解けない音は合成の音にかえる
				}
			sampleBufs.set(url, buf);
		}),
	);
};

/** 効果音のファイルを先に取っておく（ページを開いたときに呼ぶ） */
export const preloadSamples = (urls: string[]): void => {
	for (const url of urls) {
		void fetchSample(url);
		decodeSample(url);
	}
};

/**
 * 効果音のファイルを鳴らす。gain は倍率、offset は飛ばす頭の秒数（無音）、rate は速さ（音の高さもかわる）。
 * 鳴らせなかったら false（まだ読みこみ中・取れなかった）。
 */
export const playSample = (
	url: string,
	gain = 1,
	offset = 0,
	rate = 1,
): boolean => {
	if (!ctx || !sfxBus) return false;
	const b = sampleBufs.get(url);
	if (!(b instanceof AudioBuffer)) {
		decodeSample(url);
		return false;
	}
	const src = ctx.createBufferSource();
	src.buffer = b;
	src.playbackRate.value = rate;
	const g = ctx.createGain();
	g.gain.value = gain;
	src.connect(g).connect(sfxBus);
	src.start(ctx.currentTime, Math.min(offset, b.duration));
	note(url);
	src.onended = () => {
		src.disconnect();
		g.disconnect();
	};
	return true;
};

// ───────── BGM（MML） ─────────

/** BGMの楽器の音色。トラック（@0, @1…）ごとに1つ */
export interface Voice {
	wave: OscillatorType;
	/** 立ち上がり（秒） */
	attack?: number;
	/** はじく音（ハープ・チェンバロ）：この時定数（秒）で減っていく */
	ring?: number;
	/** 高音を切る周波数（Hz） */
	cut?: number;
	/** ビブラートの深さ（セント） */
	vib?: number;
	/** 2つの音を少しずらして重ねる（セント）。合奏の厚み */
	chorus?: number;
	/** 音量の倍率（波形ごとの聞こえかたの差をならす） */
	gain?: number;
	/** 残響に送る量（0〜1） */
	rev?: number;
}

/** dtm がつけるトラックの名前（@0〜@3）。それ以降は t<n> */
const TRACK_IDS = ["melody", "submelody", "bass", "chord"];

/** 残響（雑音を減衰させた響きをたたみこむ） */
const makeReverb = (c: AudioContext, out: AudioNode): GainNode => {
	const sec = 2.4;
	const n = Math.floor(c.sampleRate * sec);
	const buf = c.createBuffer(2, n, c.sampleRate);
	for (let ch = 0; ch < 2; ch++) {
		const d = buf.getChannelData(ch);
		for (let i = 0; i < n; i++)
			d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
	}
	const conv = c.createConvolver();
	conv.buffer = buf;
	const send = c.createGain();
	send.gain.value = 0.32;
	send.connect(conv);
	conv.connect(out);
	return send;
};

/** 1音を鳴らす */
const playVoice = (
	c: AudioContext,
	e: PlayNoteEvent,
	v: Voice,
	hz: number,
	out: AudioNode,
	rev: AudioNode,
): void => {
	const t0 = c.currentTime + e.when;
	const end = t0 + e.duration;
	const peak = 0.09 * e.volume * (v.gain ?? 1);
	const g = c.createGain();
	g.gain.setValueAtTime(0.0001, t0);
	let stop: number;
	if (v.ring) {
		// はじいた音：すぐ立ち上がって減っていき、音の終わりで少し早く消える
		g.gain.linearRampToValueAtTime(peak, t0 + 0.004);
		g.gain.setTargetAtTime(0, t0 + 0.004, v.ring);
		g.gain.setTargetAtTime(0, end, v.ring / 3);
		stop = end + v.ring * 2;
	} else {
		const a = Math.min(v.attack ?? 0.02, e.duration * 0.5);
		g.gain.linearRampToValueAtTime(peak, t0 + a);
		g.gain.setValueAtTime(peak, end);
		g.gain.setTargetAtTime(0, end, 0.07);
		stop = end + 0.5;
	}
	const f = c.createBiquadFilter();
	f.type = "lowpass";
	f.frequency.value = v.cut ?? 8000;
	f.Q.value = 0.5;
	f.connect(g);
	g.connect(out);
	if (v.rev) {
		const s = c.createGain();
		s.gain.value = v.rev;
		g.connect(s);
		s.connect(rev);
	}
	// 長めの音だけ、少し遅れてビブラートをかける
	let lfo: OscillatorNode | null = null;
	let depth: GainNode | null = null;
	if (v.vib && e.duration > 0.25) {
		lfo = c.createOscillator();
		lfo.frequency.value = 5.3;
		depth = c.createGain();
		depth.gain.setValueAtTime(0, t0);
		depth.gain.linearRampToValueAtTime(v.vib, t0 + Math.min(0.4, e.duration));
		lfo.connect(depth);
		lfo.start(t0);
		lfo.stop(stop);
	}
	const detunes = v.chorus ? [-v.chorus, v.chorus] : [0];
	for (const dt of detunes) {
		const o = c.createOscillator();
		o.type = v.wave;
		o.frequency.value = hz;
		o.detune.value = dt;
		if (depth) depth.connect(o.detune);
		o.connect(f);
		o.start(t0);
		o.stop(stop);
		o.onended = () => {
			o.disconnect();
			f.disconnect();
			g.disconnect();
			lfo?.disconnect();
			depth?.disconnect();
		};
	}
};

/** 曲を鳴らす（同じ曲ならそのまま）。null で止める。voices を渡すと楽器の音色で鳴らす */
export const bgm = (mml: string | null, voices?: Voice[]): void => {
	if (mml === wantBgm && (playing?.isPlaying() || !ctx)) return;
	wantBgm = mml;
	wantVoices = voices;
	lastStep = 0;
	stopPlaying();
	if (mml) note(`BGM ${isBgmFile(mml) ? mml : `${mml.slice(0, 30)}…`}`);
	if (mml && ctx) void startBgm(mml, 0);
};

const stopPlaying = (): void => {
	token++;
	playing?.stop();
	playing = null;
	playingMml = null;
};

/** BGM がファイル（mp3 など）の URL か */
const isBgmFile = (s: string): boolean => /\.(mp3|ogg|opus|m4a|wav)$/i.test(s);

/** ファイルの BGM をくり返し鳴らす（頭に少しフェードイン） */
const startBgmFile = async (url: string): Promise<void> => {
	if (!ctx || !bgmBus) return;
	stopPlaying();
	const my = token;
	const c = ctx;
	const out = bgmBus;
	const bytes = await fetchSample(url);
	if (!bytes || my !== token || wantBgm !== url) return;
	let buf: AudioBuffer;
	try {
		buf = await c.decodeAudioData(bytes.slice(0));
	} catch (e) {
		console.warn("[audio] BGMを解けませんでした", url, e);
		return;
	}
	if (my !== token || wantBgm !== url) return;
	const src = c.createBufferSource();
	src.buffer = buf;
	src.loop = true;
	const g = c.createGain();
	g.gain.setValueAtTime(0, c.currentTime);
	g.gain.linearRampToValueAtTime(1, c.currentTime + 0.4);
	src.connect(g).connect(out);
	src.start();
	let on = true;
	playing = {
		stop: () => {
			if (!on) return;
			on = false;
			const t = c.currentTime;
			g.gain.cancelScheduledValues(t);
			g.gain.setValueAtTime(g.gain.value, t);
			g.gain.linearRampToValueAtTime(0, t + 0.25);
			src.stop(t + 0.3);
			src.onended = () => {
				src.disconnect();
				g.disconnect();
			};
		},
		isPlaying: () => on,
	};
	playingMml = url;
};

/** BGM のファイルを先に取っておく（場面がかわってすぐ鳴るように） */
export const preloadBgm = (urls: string[]): void => {
	for (const url of urls) void fetchSample(url);
};

const startBgm = async (mml: string, startStep: number): Promise<void> => {
	if (!ctx || !bgmBus) return;
	if (isBgmFile(mml)) return startBgmFile(mml);
	stopPlaying();
	const my = token;
	try {
		const dtm = await loadDtm();
		if (my !== token || wantBgm !== mml) return;
		const voices = wantVoices;
		const c = ctx;
		const out = bgmBus;
		if (voices) reverbIn ??= makeReverb(c, out);
		const rev = reverbIn;
		playing = dtm.playMML(mml, {
			loop: true,
			audioContext: ctx,
			destination: bgmBus,
			pauseWhenHidden: false,
			synth: !voices,
			onPlayNote:
				voices && rev
					? (e) => {
							const i = TRACK_IDS.indexOf(e.trackId);
							const v =
								voices[i >= 0 ? i : Number(e.trackId.slice(1))] ?? voices[0];
							if (v)
								playVoice(c, e, v, dtm.freqFromPitch(e.pitchUnits), out, rev);
						}
					: undefined,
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
