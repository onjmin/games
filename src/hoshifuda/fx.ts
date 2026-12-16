/**
 * 演出の道具。画面いっぱいの透明な層（#fx）に絵を出して Web Animations で動かす。
 * 盤面（#board）は出来事ごとに描きなおすので、描きなおしをまたぐ動きはこの層に写し（ゴースト）を置いて動かす。
 *
 * 召喚のカットインは rpgen.org/dq/?map=3569（ライバルズの召喚の動きをまねたもの）の手順を写した：
 *   1. 右の画面外から一直線にすべりこむ（1歩約27ms × 10歩・等速）
 *   2. 左へゆっくりずれながら、右へ分かれる残像が45%→0にうすれる（20歩）
 *   3. そのまま左へずれつつ90%→0に消える（10歩）
 *   ずれの大きさはすべりこむ距離の1/10→2/10。
 */

import { gi } from "./icons";

export let speed = 1;
export const setSpeed = (s: number): void => {
	speed = s;
};
/** 「とばす」を押されたら一時的に速く */
export let rush = false;
export const setRush = (r: boolean): void => {
	rush = r;
};
const k = () => speed * (rush ? 0.3 : 1);
export const ms = (t: number): number => t * k();
export const wait = (t: number): Promise<void> =>
	new Promise((r) => setTimeout(r, ms(t)));

let layer: HTMLElement | null = null;
export const fxLayer = (): HTMLElement => {
	if (!layer?.isConnected) {
		layer = document.createElement("div");
		layer.id = "fx";
		document.body.appendChild(layer);
	}
	return layer;
};
export const clearFx = (): void => {
	if (layer) layer.innerHTML = "";
};

const div = (cls: string, html = ""): HTMLElement => {
	const d = document.createElement("div");
	d.className = cls;
	d.innerHTML = html;
	fxLayer().appendChild(d);
	return d;
};

export interface Pt {
	x: number;
	y: number;
}
export const center = (el: Element): Pt => {
	const r = el.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const anim = (
	el: Element,
	frames: Keyframe[],
	dur: number,
	opts: KeyframeAnimationOptions = {},
): Animation =>
	el.animate(frames, { duration: ms(dur), fill: "both", ...opts });

const done = (a: Animation): Promise<void> =>
	a.finished.then(
		() => undefined,
		() => undefined,
	);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ───────── 粒 ─────────

export interface Burst {
	n?: number;
	colors?: string[];
	/** 文字やアイコン（gi）の粒。色は colors。なければ四角 */
	chars?: string[];
	speed?: [number, number];
	size?: [number, number];
	gravity?: number;
	dur?: number;
	/** 上向きにふきだす（回復・強化） */
	rise?: boolean;
	spread?: number;
}

export const burst = (p: Pt, o: Burst = {}): void => {
	const n = o.n ?? 14;
	const colors = o.colors ?? ["#fff", "#ffe14c", "#ff9a3c"];
	for (let i = 0; i < n; i++) {
		const ch = o.chars ? o.chars[i % o.chars.length] : "";
		const d = div(ch ? "pt pt-ch" : "pt", ch);
		const size = rnd(...(o.size ?? [4, 9]));
		const color = colors[i % colors.length];
		d.style.left = `${p.x + (o.spread ? rnd(-o.spread, o.spread) : 0)}px`;
		d.style.top = `${p.y + (o.spread ? rnd(-o.spread / 2, o.spread / 2) : 0)}px`;
		if (ch) {
			d.style.fontSize = `${size * 2}px`;
			d.style.color = color;
		} else {
			d.style.width = `${size}px`;
			d.style.height = `${size}px`;
			d.style.background = color;
		}
		const ang = o.rise
			? rnd(-Math.PI * 0.85, -Math.PI * 0.15)
			: rnd(0, Math.PI * 2);
		const v = rnd(...(o.speed ?? [40, 110]));
		const dx = Math.cos(ang) * v;
		const dy = Math.sin(ang) * v;
		const g = o.gravity ?? 60;
		const dur = (o.dur ?? 650) * rnd(0.75, 1.15);
		const a = anim(
			d,
			[
				{ transform: "translate(-50%,-50%) scale(1) rotate(0deg)", opacity: 1 },
				{
					transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.7 + g * 0.3}px)) scale(.9) rotate(${rnd(-120, 120)}deg)`,
					opacity: 1,
					offset: 0.5,
				},
				{
					transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + g}px)) scale(.4) rotate(${rnd(-240, 240)}deg)`,
					opacity: 0,
				},
			],
			dur,
			{ easing: "cubic-bezier(.2,.7,.4,1)" },
		);
		void done(a).then(() => d.remove());
	}
};

/** 広がる輪 */
export const ring = (p: Pt, color = "#fff", size = 90, dur = 420): void => {
	const d = div("ring");
	d.style.left = `${p.x}px`;
	d.style.top = `${p.y}px`;
	d.style.borderColor = color;
	d.style.width = d.style.height = `${size}px`;
	const a = anim(
		d,
		[
			{
				transform: "translate(-50%,-50%) scale(.15)",
				opacity: 0.95,
				borderWidth: "8px",
			},
			{
				transform: "translate(-50%,-50%) scale(1)",
				opacity: 0,
				borderWidth: "1px",
			},
		],
		dur,
		{ easing: "cubic-bezier(.1,.8,.3,1)" },
	);
	void done(a).then(() => d.remove());
};

/** 紙ふぶき（画面の上からひらひら落ちる） */
export const confetti = (
	n = 60,
	colors = ["#ffd76a", "#ff7ad9", "#6cc4ff", "#6bff8a", "#fff"],
): void => {
	const w = window.innerWidth;
	const h = window.innerHeight;
	for (let i = 0; i < n; i++) {
		const d = div("pt");
		d.style.left = `${rnd(0, w)}px`;
		d.style.top = "-16px";
		d.style.width = `${rnd(6, 10)}px`;
		d.style.height = `${rnd(9, 15)}px`;
		d.style.background = colors[i % colors.length];
		const sway = rnd(30, 70) * (Math.random() < 0.5 ? -1 : 1);
		const spin = rnd(300, 900);
		const flip = rnd(540, 1440);
		const fall = h + 40;
		const a = anim(
			d,
			[0, 0.25, 0.5, 0.75, 1].map((t, k) => ({
				transform: `translate(${k % 2 ? sway : -sway / 3}px, ${fall * t}px) rotate(${spin * t}deg) rotateX(${flip * t}deg)`,
				opacity: t < 0.85 ? 1 : 0.6,
			})),
			rnd(2200, 3600),
			{ delay: ms(rnd(0, 700)), easing: "linear" },
		);
		void done(a).then(() => d.remove());
	}
};

/** 飛ぶ数字・ことば */
export const floatText = (
	p: Pt,
	text: string,
	cls: string,
	delay = 0,
): void => {
	const d = div(`ftext ${cls}`, text);
	d.style.left = `${p.x}px`;
	d.style.top = `${p.y}px`;
	const a = anim(
		d,
		[
			{ transform: "translate(-50%,-50%) scale(2.4)", opacity: 0 },
			{ transform: "translate(-50%,-50%) scale(.9)", opacity: 1, offset: 0.12 },
			{
				transform: "translate(-50%,-60%) scale(1.1)",
				opacity: 1,
				offset: 0.22,
			},
			{ transform: "translate(-50%,-80%) scale(1)", opacity: 1, offset: 0.7 },
			{ transform: "translate(-50%,-150%) scale(.9)", opacity: 0 },
		],
		1100,
		{ delay: ms(delay), easing: "ease-out" },
	);
	void done(a).then(() => d.remove());
};

/** ゆれる（盤面ぜんたいなど） */
export const shake = (el: Element | null, power = 6, dur = 320): void => {
	if (!el) return;
	const f: Keyframe[] = [];
	for (let i = 0; i <= 8; i++) {
		const p = power * (1 - i / 8);
		f.push({
			transform:
				i === 8 ? "none" : `translate(${rnd(-p, p)}px, ${rnd(-p, p)}px)`,
		});
	}
	el.animate(f, { duration: ms(dur) });
};

/** 要素をぱっと光らせる */
export const flashEl = (
	el: Element | null,
	color = "#fff",
	dur = 300,
): void => {
	if (!el) return;
	el.animate(
		[
			{ filter: `brightness(2.6) drop-shadow(0 0 10px ${color})` },
			{ filter: "none" },
		],
		{ duration: ms(dur), easing: "ease-out" },
	);
};

/** 画面ぜんたいの光 */
export const screenFlash = (color = "#fff", dur = 300, peak = 0.7): void => {
	const d = div("sflash");
	d.style.background = color;
	const a = anim(d, [{ opacity: peak }, { opacity: 0 }], dur, {
		easing: "ease-out",
	});
	void done(a).then(() => d.remove());
};

/** 光の玉がとぶ */
export const projectile = async (
	from: Pt,
	to: Pt,
	color = "#ffd76a",
	dur = 300,
	char = "",
): Promise<void> => {
	const d = div(char ? "orb orb-ch" : "orb", char);
	d.style.left = `${from.x}px`;
	d.style.top = `${from.y}px`;
	d.style.setProperty("--oc", color);
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const lift = -Math.min(120, Math.hypot(dx, dy) * 0.3);
	const a = anim(
		d,
		[
			{ transform: "translate(-50%,-50%) scale(.6)" },
			{
				transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 + lift}px)) scale(1.2)`,
				offset: 0.5,
			},
			{
				transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`,
			},
		],
		dur,
		{ easing: "cubic-bezier(.4,0,.8,.6)" },
	);
	// 尾
	const tail = setInterval(() => {
		const r = d.getBoundingClientRect();
		burst(
			{ x: r.left + r.width / 2, y: r.top + r.height / 2 },
			{
				n: 2,
				colors: [color, "#fff"],
				speed: [5, 20],
				gravity: 0,
				dur: 300,
				size: [3, 6],
			},
		);
	}, 30);
	await done(a);
	clearInterval(tail);
	d.remove();
};

/** 天から落ちる雷 */
export const bolt = (p: Pt, color = "#fffbe0"): void => {
	const d = div("bolt");
	d.style.left = `${p.x}px`;
	d.style.height = `${p.y}px`;
	d.style.setProperty("--bc", color);
	const a = anim(
		d,
		[
			{ opacity: 0, transform: "translateX(-50%) scaleX(.2)" },
			{ opacity: 1, transform: "translateX(-50%) scaleX(1.4)", offset: 0.15 },
			{ opacity: 0.6, transform: "translateX(-50%) scaleX(.8)", offset: 0.4 },
			{ opacity: 0, transform: "translateX(-50%) scaleX(.1)" },
		],
		450,
	);
	void done(a).then(() => d.remove());
};

/** 太いビーム（マスタースパーク）。from から to へ、画面をつらぬく光の帯 */
export const beam = async (
	from: Pt,
	to: Pt,
	color = "#ffe14a",
): Promise<void> => {
	const d = div("beam");
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const len =
		Math.hypot(dx, dy) + Math.max(window.innerWidth, window.innerHeight);
	d.style.left = `${from.x}px`;
	d.style.top = `${from.y}px`;
	d.style.width = `${len}px`;
	d.style.setProperty("--bc", color);
	d.style.setProperty("--ang", `${Math.atan2(dy, dx)}rad`);
	const a = anim(
		d,
		[
			{ opacity: 0, transform: "rotate(var(--ang)) scaleY(.05) scaleX(.2)" },
			{
				opacity: 1,
				transform: "rotate(var(--ang)) scaleY(1.15) scaleX(1)",
				offset: 0.14,
			},
			{
				opacity: 1,
				transform: "rotate(var(--ang)) scaleY(.9) scaleX(1)",
				offset: 0.3,
			},
			{
				opacity: 1,
				transform: "rotate(var(--ang)) scaleY(1.1) scaleX(1)",
				offset: 0.5,
			},
			{
				opacity: 1,
				transform: "rotate(var(--ang)) scaleY(.95) scaleX(1)",
				offset: 0.7,
			},
			{ opacity: 0, transform: "rotate(var(--ang)) scaleY(.05) scaleX(1)" },
		],
		1000,
	);
	screenFlash(color, 500, 0.55);
	shake(document.body, 10, 700);
	for (let k = 0; k < 4; k++)
		setTimeout(
			() => {
				const t = k / 4;
				burst(
					{
						x: from.x + dx * (0.4 + t * 0.6),
						y: from.y + dy * (0.4 + t * 0.6),
					},
					{
						n: 18,
						chars: ["★", "✦"],
						colors: [color, "#fff", "#7ef"],
						speed: [140, 380],
						gravity: 0,
						dur: 700,
						size: [8, 16],
					},
				);
			},
			ms(120 + k * 140),
		);
	await done(a);
	d.remove();
};

/** 連打の拳（迫真空手）。to のまわりで衝撃がつづく */
export const punches = async (to: Pt, color = "#ff4c4c"): Promise<void> => {
	for (let k = 0; k < 6; k++) {
		const p = {
			x: to.x + (Math.random() - 0.5) * 60,
			y: to.y + (Math.random() - 0.5) * 50,
		};
		ring(p, k % 2 ? "#fff" : color, 70 + k * 10, 260);
		burst(p, {
			n: 8,
			chars: [gi("bright-explosion"), gi("fist")],
			colors: [color, "#fff"],
			speed: [80, 220],
			gravity: 0,
			dur: 420,
			size: [12, 20],
		});
		await wait(90);
	}
	screenFlash(color, 260, 0.3);
};

// ───────── ゴースト（描きなおしをまたぐ動き） ─────────

/** 要素の写しを同じ場所に置く */
export const ghost = (el: Element): HTMLElement => {
	const r = el.getBoundingClientRect();
	const g = el.cloneNode(true) as HTMLElement;
	g.classList.add("ghost");
	g.style.position = "fixed";
	g.style.left = `${r.left}px`;
	g.style.top = `${r.top}px`;
	g.style.width = `${r.width}px`;
	g.style.height = `${r.height}px`;
	g.style.margin = "0";
	fxLayer().appendChild(g);
	return g;
};

/** ユニットがくだける */
export const shatter = async (g: HTMLElement, color: string): Promise<void> => {
	const c = center(g);
	const tilt = rnd(-14, 14);
	const a = anim(
		g,
		[
			{ filter: "brightness(1)", transform: "none", opacity: 1 },
			{
				filter: "brightness(3) saturate(0)",
				transform: "scale(1.06)",
				opacity: 1,
				offset: 0.2,
			},
			{
				filter: "brightness(1.5) grayscale(1) blur(1px)",
				transform: `translateY(6px) rotate(${tilt}deg) scale(.9)`,
				opacity: 0.8,
				offset: 0.45,
			},
			{
				filter: "grayscale(1) blur(4px)",
				transform: `translateY(18px) rotate(${tilt * 1.6}deg) scale(.55)`,
				opacity: 0,
			},
		],
		560,
		{ easing: "ease-in" },
	);
	setTimeout(() => {
		burst(c, {
			n: 18,
			colors: [color, "#fff", "#8a86a8"],
			speed: [50, 140],
			gravity: 120,
			dur: 700,
			size: [4, 10],
		});
		ring(c, color, 110, 380);
	}, ms(120));
	await done(a);
	g.remove();
};

/**
 * こうげき：とびかかってもどる。ぶつかるときに onHit。
 * 本体はかくして写しを動かす（onHit で盤面を描きなおしても動きが切れない）。
 * 描きなおしたあとの本体をかくす／もどすのは呼ぶ側のしごと。
 */
export const lunge = async (
	el: HTMLElement,
	to: Pt,
	onHit: () => void,
): Promise<void> => {
	const from = center(el);
	const dx = (to.x - from.x) * 0.8;
	const dy = (to.y - from.y) * 0.8;
	const g = ghost(el);
	g.style.zIndex = "5";
	el.style.visibility = "hidden";
	const a = anim(
		g,
		[
			{ transform: "none", offset: 0 },
			{
				transform: `translate(${-dx * 0.08}px, ${-dy * 0.08}px) scale(1.14) rotate(${dx > 0 ? -4 : 4}deg)`,
				offset: 0.28,
				easing: "cubic-bezier(.6,0,1,.6)",
			},
			{
				transform: `translate(${dx}px, ${dy}px) scale(1.2)`,
				offset: 0.5,
				easing: "cubic-bezier(.2,.6,.4,1)",
			},
			{ transform: "none", offset: 1 },
		],
		560,
	);
	setTimeout(onHit, ms(280));
	await done(a);
	g.remove();
};

/** 攻撃のねらいを示す矢印（しばらく出して消える） */
export const aimArrow = (
	from: Pt,
	to: Pt,
	color = "#ff4c4c",
	dur = 500,
): void => {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "aim");
	const mx = (from.x + to.x) / 2;
	const my =
		(from.y + to.y) / 2 - Math.min(80, Math.abs(to.x - from.x) * 0.3 + 30);
	svg.innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${color}"/></marker></defs>
		<path d="M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}" stroke="${color}" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="14 8" marker-end="url(#ah)"/>`;
	fxLayer().appendChild(svg);
	const a = anim(
		svg,
		[
			{ opacity: 0 },
			{ opacity: 1, offset: 0.2 },
			{ opacity: 1, offset: 0.8 },
			{ opacity: 0 },
		],
		dur,
	);
	void done(a).then(() => svg.remove());
};

// ───────── 召喚 ─────────

/** 召喚のカットイン（rpgen の手順を写した動き）。stats は名前の下の行 */
export const summonCutin = async (
	art: string,
	name: string,
	stats: string,
	color: string,
	yCenter: number,
	legend: boolean,
): Promise<void> => {
	const W = window.innerWidth;
	const box = div(`cutin${legend ? " legend" : ""}`);
	box.style.top = `${yCenter}px`;
	box.style.setProperty("--cc", color);
	const band = document.createElement("div");
	band.className = "cutin-band";
	box.appendChild(band);
	const mk = (cls: string) => {
		const p = document.createElement("div");
		p.className = `cutin-art ${cls}`;
		p.innerHTML = `<span class="ca-icon">${art}</span><span class="ca-name">${name}</span><span class="ca-stats">${stats}</span>`;
		box.appendChild(p);
		return p;
	};
	const after = mk("after");
	const main = mk("main");
	// すべりこむ距離とずれ（もとは495px →0→-50→-100）
	const D = W * 0.62;
	const s1 = 10 * 27;
	const s2 = 20 * 27;
	const s3 = 10 * 27;
	const total = s1 + s2 + s3;
	const o1 = s1 / total;
	const o2 = (s1 + s2) / total;
	const x = (v: number) => `translate(calc(-50% + ${v}px), -50%)`;
	const bandA = anim(
		band,
		[
			{ opacity: 0, transform: "scaleY(.2)" },
			{ opacity: 1, transform: "scaleY(1)", offset: 0.12 },
			{ opacity: 1, transform: "scaleY(1)", offset: o2 },
			{ opacity: 0, transform: "scaleY(.6)" },
		],
		total,
		{ easing: "linear" },
	);
	const mainA = anim(
		main,
		[
			{ transform: x(D), opacity: 1, offset: 0 },
			{ transform: x(0), opacity: 1, offset: o1 },
			{ transform: x(-D * 0.1), opacity: 1, offset: o2 },
			{ transform: x(-D * 0.1), opacity: 0.9, offset: o2 + 0.001 },
			{ transform: x(-D * 0.2), opacity: 0, offset: 1 },
		],
		total,
		{ easing: "linear" },
	);
	anim(
		after,
		[
			{ transform: x(0), opacity: 0, offset: 0 },
			{ transform: x(0), opacity: 0, offset: o1 },
			{ transform: x(D * 0.01), opacity: 0.45, offset: o1 + 0.001 },
			{ transform: x(D * 0.1), opacity: 0, offset: o2 },
			{ transform: x(D * 0.1), opacity: 0, offset: 1 },
		],
		total,
		{ easing: "linear" },
	);
	// すべりこみが止まる瞬間に光る
	setTimeout(() => {
		const c = { x: W / 2, y: yCenter };
		burst(c, {
			n: legend ? 26 : 12,
			colors: legend ? ["#ffd76a", "#fff", color] : [color, "#fff"],
			speed: [80, 220],
			gravity: 0,
			dur: 600,
			spread: 60,
		});
		if (legend) screenFlash("#ffd76a", 260, 0.35);
	}, ms(s1));
	await Promise.all([done(bandA), done(mainA)]);
	box.remove();
};

/** マスへ降りる（着地で土けむりと輪） */
export const landUnit = async (
	el: HTMLElement,
	color: string,
	heavy: boolean,
): Promise<void> => {
	const a = anim(
		el,
		[
			{
				transform: "translateY(-46px) scale(1.5)",
				opacity: 0,
				filter: "brightness(2.5)",
			},
			{
				transform: "translateY(-10px) scale(1.18)",
				opacity: 1,
				offset: 0.45,
				filter: "brightness(1.8)",
			},
			{
				transform: "translateY(2px) scale(.9, .86)",
				opacity: 1,
				offset: 0.62,
				filter: "brightness(1.3)",
			},
			{ transform: "translateY(-3px) scale(1.06)", offset: 0.8 },
			{ transform: "none", opacity: 1, filter: "none" },
		],
		420,
		{ easing: "cubic-bezier(.5,0,.6,1)", fill: "none" },
	);
	setTimeout(() => {
		const r = el.getBoundingClientRect();
		const c = { x: r.left + r.width / 2, y: r.bottom - 6 };
		ring(c, color, r.width * 1.5, 420);
		burst(c, {
			n: heavy ? 16 : 9,
			colors: ["#d8c8a8", "#a89878", "#fff"],
			speed: [30, 90],
			gravity: -10,
			dur: 520,
			size: [5, 11],
			spread: r.width * 0.4,
		});
		if (heavy) shake(document.querySelector("#board"), 7, 300);
	}, ms(260));
	await done(a);
};

/** 石垣の1段の高さと、狭間の凸の幅（style.css の .w-ring・.w-top とそろえる） */
const COURSE = 8;
const MERLON = 12;

/**
 * におうだちの石垣を組み上げる（w は .u-wall）。
 * 1. 石垣を下から1段ずつ積む（段ごとに左右へ石が落ちてくる）
 * 2. 上のふちに狭間の石を1つずつ落としてのせる
 * 3. できあがったら光って土けむりが立ち、「におうだち」と出る
 * 音は呼ぶ側から（stone：石を置く音・rate で高さ、done：できあがり）
 */
export const buildWall = async (
	w: HTMLElement,
	sfx: { stone: (rate: number) => void; done: () => void },
): Promise<void> => {
	const ringEl = w.querySelector<HTMLElement>(".w-ring");
	const topEl = w.querySelector<HTMLElement>(".w-top");
	w.classList.remove("w-pend");
	const r = w.getBoundingClientRect();
	if (!ringEl || !topEl || !r.width) return;
	const h = r.height;

	// 1. 下から1段ずつ（見えている高さを段の目地にそろえる）
	const cuts: number[] = [h];
	for (
		let y = Math.floor((h - COURSE - 1) / COURSE) * COURSE;
		y >= 0;
		y -= COURSE
	)
		cuts.push(y);
	const n = cuts.length - 1;
	const step = Math.max(26, Math.min(40, 400 / n));
	topEl.style.visibility = "hidden";
	w.classList.add("w-build");
	// 段 k は、その段に落とした石が着くとき（STONE_LAND 後）に見せる
	const rise = anim(
		ringEl,
		cuts.map((y, k) => ({
			clipPath: `inset(${y}px 0 0 0)`,
			offset: k / n,
			easing: "steps(1, start)",
		})),
		step * n,
		{ fill: "backwards", delay: ms(STONE_LAND) },
	);
	for (let k = 1; k <= n; k++) {
		const y = r.top + cuts[k];
		setTimeout(
			() => {
				for (const x of [r.left + 4, r.right - 4])
					dropStone(x, y + COURSE / 2, 10, 7);
				if (k % 2 || k === n) sfx.stone(1.5 + (k / n) * 0.6);
			},
			ms(step * (k - 1)),
		);
	}
	await done(rise);
	w.classList.remove("w-build");

	// 2. 狭間の石を外から順にのせる（ならびは background-repeat: space とおなじ）
	const m = Math.max(1, Math.floor(r.width / MERLON));
	const gap = m > 1 ? (r.width - m * MERLON) / (m - 1) : 0;
	const order = Array.from({ length: m }, (_, i) => i).sort(
		(a, b) => Math.min(a, m - 1 - a) - Math.min(b, m - 1 - b),
	);
	const fly: HTMLElement[] = [];
	const drops = order.map((i, k) => {
		const d = div("w-fly");
		d.style.left = `${r.left + i * (MERLON + gap)}px`;
		d.style.top = `${r.top + topEl.offsetTop}px`;
		fly.push(d);
		const at = Math.floor(k / 2) * 38;
		if (k % 2 === 0) setTimeout(() => sfx.stone(2.1), ms(at + 150));
		return done(
			anim(
				d,
				[
					{ transform: "translateY(-34px) rotate(-14deg)", opacity: 0 },
					{
						transform: "translateY(-12px) rotate(-6deg)",
						opacity: 1,
						offset: 0.5,
					},
					{ transform: "translateY(1px) scale(1.08,.85)", offset: 0.82 },
					{ transform: "none", opacity: 1 },
				],
				190,
				{ delay: ms(at), easing: "cubic-bezier(.5,0,.8,.6)" },
			),
		);
	});
	await Promise.all(drops);
	topEl.style.visibility = "";
	for (const d of fly) d.remove();

	// 3. できあがり：光る・土けむり・「におうだち」
	sfx.done();
	const c = center(w);
	anim(
		w,
		[
			{ filter: "brightness(2.2) drop-shadow(0 0 6px #ffd36a)" },
			{ filter: "brightness(1.2) drop-shadow(0 0 10px #ffd36a)", offset: 0.35 },
			{ filter: "none" },
		],
		520,
		{ easing: "ease-out", fill: "none" },
	);
	shake(w.parentElement, 3, 220);
	ring(c, "#ffd36a", r.width * 1.7, 520);
	burst(
		{ x: c.x, y: r.bottom - 2 },
		{
			n: 14,
			colors: ["#b8b4c0", "#8f8b98", "#d8c8a8"],
			speed: [30, 80],
			gravity: -10,
			dur: 560,
			size: [4, 9],
			spread: r.width * 0.5,
		},
	);
	floatText({ x: c.x, y: r.top + 6 }, `${gi("shield")}におうだち`, "taunt");
	await wait(260);
};

/** 石を落としてから着くまで（dropStone の 200ms の 55%） */
const STONE_LAND = 110;
/** 石を1つ上から落として置く（石垣を積むときの石。置いたら消える） */
const dropStone = (x: number, y: number, w: number, h: number): void => {
	const d = div("w-chip");
	d.style.left = `${x - w / 2}px`;
	d.style.top = `${y - h / 2}px`;
	d.style.width = `${w}px`;
	d.style.height = `${h}px`;
	const a = anim(
		d,
		[
			{ transform: `translateY(-18px) rotate(${rnd(-25, 25)}deg)`, opacity: 0 },
			{ transform: "translateY(0) rotate(0deg)", opacity: 1, offset: 0.55 },
			{ transform: "translateY(0) scale(1.1,.8)", opacity: 1, offset: 0.7 },
			{ transform: "none", opacity: 0 },
		],
		200,
		{ easing: "ease-in" },
	);
	void done(a).then(() => d.remove());
};

// ───────── カードの見せ場 ─────────

/** 大きく見せるカード（相手の特技など）。html はカードの中身 */
export const showCard = async (
	html: string,
	from: Pt | null,
	hold: number,
	to: Pt | null,
): Promise<void> => {
	const d = div("bigcard", html);
	const W = window.innerWidth;
	const H = window.innerHeight;
	const cx = W / 2;
	const cy = H * 0.45;
	const start = from ?? { x: cx, y: cy - 40 };
	const tr = (p: Pt, s: number, r = 0) =>
		`translate(calc(-50% + ${p.x - cx}px), calc(-50% + ${p.y - cy}px)) scale(${s}) rotate(${r}deg)`;
	d.style.left = `${cx}px`;
	d.style.top = `${cy}px`;
	await done(
		anim(
			d,
			[
				{ transform: tr(start, 0.4, -8), opacity: 0 },
				{ transform: tr({ x: cx, y: cy }, 1.08), opacity: 1, offset: 0.7 },
				{ transform: tr({ x: cx, y: cy }, 1), opacity: 1 },
			],
			300,
			{ easing: "cubic-bezier(.2,.8,.3,1.2)" },
		),
	);
	await wait(hold);
	if (to) {
		await done(
			anim(
				d,
				[
					{
						transform: tr({ x: cx, y: cy }, 1),
						opacity: 1,
						filter: "brightness(1)",
					},
					{ transform: tr(to, 0.25, 10), opacity: 0, filter: "brightness(3)" },
				],
				260,
				{ easing: "cubic-bezier(.6,0,.9,.5)" },
			),
		);
	} else {
		await done(
			anim(
				d,
				[
					{
						transform: tr({ x: cx, y: cy }, 1),
						opacity: 1,
						filter: "brightness(1)",
					},
					{
						transform: tr({ x: cx, y: cy }, 1.3),
						opacity: 0,
						filter: "brightness(3) blur(2px)",
					},
				],
				240,
			),
		);
		burst(
			{ x: cx, y: cy },
			{
				n: 14,
				colors: ["#fff", "#ffe8a0"],
				speed: [60, 160],
				gravity: 0,
				dur: 500,
			},
		);
	}
	d.remove();
};

/** 手札からとびだす（自分のカード） */
export const flyCard = async (
	el: Element,
	to: Pt,
	dur = 260,
): Promise<void> => {
	const g = ghost(el);
	const c = center(el);
	await done(
		anim(
			g,
			[
				{ transform: "none", opacity: 1 },
				{
					transform: `translate(${(to.x - c.x) * 0.5}px, ${(to.y - c.y) * 0.5 - 30}px) scale(1.25)`,
					opacity: 1,
					offset: 0.5,
				},
				{
					transform: `translate(${to.x - c.x}px, ${to.y - c.y}px) scale(.5)`,
					opacity: 0,
					filter: "brightness(2.5)",
				},
			],
			dur,
			{ easing: "ease-in" },
		),
	);
	g.remove();
};

/** 山札から手札へ引く */
export const drawCard = async (el: Element, from: Pt): Promise<void> => {
	const c = center(el);
	await done(
		anim(
			el,
			[
				{
					transform: `translate(${from.x - c.x}px, ${from.y - c.y}px) scale(.4) rotateY(180deg)`,
					opacity: 0,
				},
				{
					transform: `translate(${(from.x - c.x) * 0.3}px, ${(from.y - c.y) * 0.3 - 30}px) scale(1.1) rotateY(90deg)`,
					opacity: 1,
					offset: 0.5,
				},
				{ transform: "none", opacity: 1 },
			],
			360,
			{ easing: "cubic-bezier(.3,.6,.4,1)", fill: "none" },
		),
	);
};

// ───────── 帯・カットイン ─────────

/** ターンのはじまりなどの帯 */
export const bannerFx = async (
	text: string,
	color: string,
	sub = "",
): Promise<void> => {
	const d = div(
		"bannerfx",
		`<div class="bf-band"></div><div class="bf-text">${text}</div>${sub ? `<div class="bf-sub">${sub}</div>` : ""}`,
	);
	d.style.setProperty("--bc", color);
	const band = d.querySelector(".bf-band") as HTMLElement;
	const t = d.querySelector(".bf-text") as HTMLElement;
	anim(
		band,
		[
			{ transform: "scaleX(0)", opacity: 0 },
			{ transform: "scaleX(1)", opacity: 1, offset: 0.18 },
			{ transform: "scaleX(1)", opacity: 1, offset: 0.8 },
			{ transform: "scaleX(1.1)", opacity: 0 },
		],
		1100,
		{ easing: "ease-out" },
	);
	const sub2 = d.querySelector(".bf-sub");
	if (sub2)
		anim(
			sub2,
			[
				{ opacity: 0 },
				{ opacity: 1, offset: 0.3 },
				{ opacity: 1, offset: 0.8 },
				{ opacity: 0 },
			],
			1100,
		);
	await done(
		anim(
			t,
			[
				{ transform: "translateX(-60vw) skewX(-20deg)", opacity: 0 },
				{
					transform: "translateX(0) skewX(0)",
					opacity: 1,
					offset: 0.22,
					easing: "cubic-bezier(.2,.9,.3,1)",
				},
				{
					transform: "translateX(12px)",
					opacity: 1,
					offset: 0.78,
					easing: "ease-in",
				},
				{ transform: "translateX(60vw) skewX(20deg)", opacity: 0 },
			],
			1100,
		),
	);
	d.remove();
};

/** テンションスキルのカットイン */
export const skillCutin = async (
	icon: string,
	who: string,
	name: string,
	color: string,
	mine: boolean,
): Promise<void> => {
	const d = div(
		`skillcut ${mine ? "mine" : "theirs"}`,
		`
		<div class="sc-dim"></div>
		<div class="sc-band"><div class="sc-lines"></div></div>
		<div class="sc-icon">${icon}</div>
		<div class="sc-who">${who}</div>
		<div class="sc-name">${name}</div>`,
	);
	d.style.setProperty("--sc", color);
	const dir = mine ? 1 : -1;
	const q = (s: string) => d.querySelector(s) as HTMLElement;
	anim(
		q(".sc-dim"),
		[
			{ opacity: 0 },
			{ opacity: 1, offset: 0.15 },
			{ opacity: 1, offset: 0.85 },
			{ opacity: 0 },
		],
		1300,
	);
	anim(
		q(".sc-band"),
		[
			{ transform: `skewY(-8deg) translateX(${-100 * dir}%)` },
			{
				transform: "skewY(-8deg) translateX(0)",
				offset: 0.14,
				easing: "cubic-bezier(.2,.9,.3,1)",
			},
			{ transform: "skewY(-8deg) translateX(0)", offset: 0.85 },
			{ transform: `skewY(-8deg) translateX(${100 * dir}%)` },
		],
		1300,
	);
	anim(
		q(".sc-icon"),
		[
			{ transform: `translate(${-70 * dir}vw, -50%) scale(1.6)`, opacity: 0 },
			{
				transform: "translate(0, -50%) scale(1)",
				opacity: 1,
				offset: 0.2,
				easing: "cubic-bezier(.2,.9,.3,1)",
			},
			{
				transform: `translate(${-3 * dir}vw, -50%) scale(1.05)`,
				opacity: 1,
				offset: 0.85,
			},
			{ transform: `translate(${-6 * dir}vw, -50%) scale(1.2)`, opacity: 0 },
		],
		1300,
	);
	anim(
		q(".sc-who"),
		[
			{ opacity: 0 },
			{ opacity: 0, offset: 0.2 },
			{ opacity: 1, offset: 0.3 },
			{ opacity: 1, offset: 0.85 },
			{ opacity: 0 },
		],
		1300,
	);
	setTimeout(() => {
		screenFlash(color, 280, 0.5);
		burst(
			{ x: window.innerWidth / 2, y: window.innerHeight * 0.45 },
			{
				n: 24,
				colors: [color, "#fff", "#ffd76a"],
				speed: [100, 260],
				gravity: 0,
				dur: 700,
				spread: 100,
			},
		);
	}, ms(340));
	await done(
		anim(
			q(".sc-name"),
			[
				{ transform: `translate(${70 * dir}vw, -50%) scale(2)`, opacity: 0 },
				{
					transform: `translate(${70 * dir}vw, -50%) scale(2)`,
					opacity: 0,
					offset: 0.18,
				},
				{
					transform: "translate(0, -50%) scale(1)",
					opacity: 1,
					offset: 0.3,
					easing: "cubic-bezier(.2,.9,.3,1.3)",
				},
				{
					transform: "translate(0, -50%) scale(1.04)",
					opacity: 1,
					offset: 0.85,
				},
				{ transform: "translate(0, -50%) scale(1.3)", opacity: 0 },
			],
			1300,
		),
	);
	d.remove();
};

/** 占い：2つの効果を行ったり来たりして1つに止まる */
export const fortuneFx = async (
	a: string,
	b: string,
	which: 0 | 1,
): Promise<void> => {
	const d = div(
		"fortunefx",
		`
		<div class="ff-ball">${gi("crystal-ball")}</div>
		<div class="ff-opts"><div class="ff-opt">${a}</div><div class="ff-opt">${b}</div></div>`,
	);
	const opts = [...d.querySelectorAll(".ff-opt")] as HTMLElement[];
	anim(
		d,
		[
			{ opacity: 0, transform: "translate(-50%,-50%) scale(.8)" },
			{ opacity: 1, transform: "translate(-50%,-50%) scale(1)" },
		],
		160,
	);
	const steps = [70, 70, 80, 90, 105, 125, 150, 185, 230];
	// 9回光らせて（偶数回切りかえて）最後に which で止まる
	let cur: number = which;
	for (const st of steps) {
		opts.forEach((o, i) => {
			o.classList.toggle("on", i === cur);
		});
		document.dispatchEvent(new CustomEvent("fx:tick"));
		await wait(st);
		cur = 1 - cur;
	}
	opts.forEach((o, i) => {
		o.classList.toggle("on", i === which);
	});
	opts[which].classList.add("won");
	burst(center(opts[which]), {
		n: 14,
		colors: ["#e0b0ff", "#fff", "#ffd76a"],
		speed: [50, 140],
		gravity: 0,
		dur: 550,
	});
	await wait(520);
	await done(anim(d, [{ opacity: 1 }, { opacity: 0 }], 200));
	d.remove();
};

/** 勝ち負けの決め手：リーダーがくだける */
export const leaderBreak = async (
	el: HTMLElement,
	color: string,
): Promise<void> => {
	const c = center(el);
	const g = ghost(el);
	el.style.visibility = "hidden";
	const f: Keyframe[] = [];
	for (let i = 0; i < 12; i++)
		f.push({
			transform: `translate(${rnd(-6, 6)}px, ${rnd(-6, 6)}px)`,
			filter: `brightness(${i % 2 ? 2.5 : 1}) sepia(${i / 12}) hue-rotate(-40deg)`,
		});
	await done(anim(g, f, 900));
	screenFlash("#fff", 500, 0.9);
	shake(document.querySelector("#board"), 14, 600);
	burst(c, {
		n: 40,
		colors: [color, "#fff", "#ffd76a", "#ff5c4c"],
		speed: [100, 320],
		gravity: 160,
		dur: 1100,
		size: [6, 14],
	});
	ring(c, "#fff", 260, 600);
	ring(c, color, 180, 500);
	await done(
		anim(
			g,
			[
				{ transform: "scale(1)", opacity: 1 },
				{
					transform: "scale(1.8)",
					opacity: 0,
					filter: "brightness(4) blur(6px)",
				},
			],
			380,
		),
	);
	g.remove();
	await wait(500);
};
