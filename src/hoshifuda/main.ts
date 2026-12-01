// 星札デュエル：画面（タイトル・対戦・図鑑）。ルールは engine.ts、CPU は ai.ts、演出の 道具は fx.ts。
// 操作は タップ（クリック）か ドラッグ：手札 → マス／ねらう 相手、ユニット → 攻撃する 相手。
//
// 演出の しくみ：engine が 出来事（Ev）ごとに その 直後の 状態（snap）を のこすので、
// play() が 1つずつ 盤面を 描きなおしながら 動きを つける（召喚の カットイン・とびかかり・くだける など）。
// 描いて いる 状態は vg（view game）。ふだんは 本物の g と 同じ。

import "./style.css";
import { bgm, isMuted, setMuted, unlockAudio } from "../shared/audio";
import { chooseAction, chooseMulligan, LEVEL_NAME, type Level } from "./ai";
import { artImg, bigArtUrl, leaderUrl, warmArt } from "./art";
import { CARD_LIST, DECKS, LEADERS, leaderOf, SKILLS } from "./cards";
import { renderDeck } from "./deck";
import {
	type Action,
	type CardDef,
	type Cls,
	card,
	type Ev,
	Game,
	KW_NAME,
	type Kw,
	MAX_TENSION,
	type Ref,
	type Side,
	START_HP,
	type Unit,
} from "./engine";
import * as fx from "./fx";
import { BATTLE_BGM, TITLE_BGM } from "./music";
import {
	applyRank,
	canFree,
	cpuFor,
	LEGEND_TIER,
	loadProfile,
	playDeck,
	type Rank,
	type RankResult,
	rankLabel,
	saveProfile,
	starterDeck,
	TIERS,
	WIN_GOLD,
} from "./save";
import { renderShop } from "./shop";
import { se } from "./sound";
import {
	bigCardHtml,
	cardHtml,
	cardText,
	clsColor,
	esc,
	typeName,
} from "./view";
import { renderWiki } from "./wiki";

const app = document.querySelector("#app") as HTMLElement;
const SETTINGS_KEY = "hoshifuda:settings";

interface Settings {
	me: Cls;
	cpu: Cls | "random";
	level: Level;
	/** 演出の 時間の 倍率（1＝ふつう・0.55＝はやい） */
	speed: number;
}
const loadJson = <T>(k: string, d: T): T => {
	try {
		const s = localStorage.getItem(k);
		return s ? { ...d, ...JSON.parse(s) } : d;
	} catch {
		return d;
	}
};
const saveJson = (k: string, v: unknown) => {
	try {
		localStorage.setItem(k, JSON.stringify(v));
	} catch {}
};
const settings = loadJson<Settings>(SETTINGS_KEY, {
	me: "sw",
	cpu: "random",
	level: 1,
	speed: 1,
});
// 演出の 速さは「ふつう（1）」と「はやい（0.55）」の 2つだけ。こわれた 値で 演出が 消えないように
settings.speed = settings.speed < 1 ? 0.55 : 1;
/** ゴールド・カード・デッキ・ランク（save.ts） */
const prof = loadProfile();
const saveProf = () => saveProfile(prof);

addEventListener("pointerdown", () => unlockAudio());

// ───────── カードの 説明 ─────────

const describe = (d: CardDef, cost = d.cost): string => {
	const stat =
		d.type === "unit"
			? ` ${d.atk}/${d.hp}`
			: d.type === "weapon"
				? ` 攻撃${d.atk}・${d.dur}回`
				: "";
	return `<b style="color:${clsColor(d)}">${esc(d.name)}</b> <small>${cost}MP ${typeName(d)}${stat}${d.legend ? " ★レジェンド" : ""}</small><br>${esc(cardText(d) || "（効果なし）")}`;
};

const describeUnit = (u: Unit): string => {
	const d = card(u.id);
	const kws = u.kw.map((k) => KW_NAME[k]).join("・");
	const text = u.silenced
		? "（封印されている）"
		: [kws, d.text].filter(Boolean).join("。");
	const st = [
		u.frozen ? "こおっている" : "",
		u.sick && !u.kw.includes("haste") ? "出たばかり" : "",
	]
		.filter(Boolean)
		.join("・");
	return `<b style="color:${clsColor(d)}">${esc(d.name)}</b> <small>${u.atk}/${Math.max(0, u.hp)}${u.hp < u.maxHp ? `（最大${u.maxHp}）` : ""}${st ? `　${st}` : ""}</small><br>${esc(text || "（効果なし）")}`;
};

// ───────── ホーム ─────────

/** ランクの しるし（盾と 宝石。レジェンドは 翼つき） */
const emblemHtml = (tier: number, extra = ""): string =>
	`<span class="emblem e${tier} ${extra}" style="--tc:${TIERS[tier].color}"><span class="em-wing l"></span><span class="em-wing r"></span><span class="em-body"><span class="em-gem"></span></span></span>`;

const starsHtml = (r: Rank): string => {
	if (r.tier >= LEGEND_TIER)
		return `<span class="rk-legend">★ レジェンド ${r.legendWins}勝</span>`;
	const n = TIERS[r.tier].stars;
	return `<span class="rk-stars">${Array.from({ length: n }, (_, k) => `<i class="${k < r.stars ? "on" : ""}">★</i>`).join("")}</span>`;
};

const moneyHtml = () =>
	`<span class="money"><i class="coin-ic"></i><b>${prof.gold}</b>G</span><span class="money"><i class="tk-ic"></i><b>${prof.tickets}</b>枚</span>`;

const LEGENDS = CARD_LIST.filter((d) => d.legend);
/** 効果で 出てくる カード（山札に 入らない） */
const TOKEN_IDS = CARD_LIST.filter((d) => d.token).map((d) => d.id);

const showHome = () => {
	matchId++;
	fx.clearFx();
	bgm(TITLE_BGM);
	const r = prof.rank;
	const hero = LEGENDS[Math.floor(Math.random() * LEGENDS.length)];
	const cpu = cpuFor(r);
	app.innerHTML = `
	<div class="home">
		<div class="home-bg" style="--hc:${clsColor(hero)}"><div class="hb-rays"></div><img class="hb-hero" src="${bigArtUrl(hero)}" alt=""><div class="hb-fade"></div></div>
		<header class="home-top">${moneyHtml()}<button class="mini" id="mute">${isMuted() ? "🔇" : "🔊"}</button></header>
		<h1 class="logo"><span>星札</span>デュエル</h1>
		<p class="hero-name">${esc(hero.name)}</p>
		<div class="rank-card" style="--tc:${TIERS[r.tier].color}">
			${emblemHtml(r.tier)}
			<div class="rk-info">
				<b class="rk-name">${rankLabel(r)}</b>
				${starsHtml(r)}
				<small>${r.streak >= 2 ? `${r.streak}連勝中・` : ""}${prof.win}勝 ${prof.lose}敗</small>
			</div>
		</div>
		<button class="big-btn" id="rank">ランクマッチ<small>あいて：CPU（${LEVEL_NAME[cpu.level]}）・勝つと ${WIN_GOLD.rank}G</small></button>
		<div class="home-grid">
			<button class="tile" id="shop"><span class="tile-ic">📖</span>カードパック${canFree(prof) ? `<i class="badge">無料</i>` : ""}</button>
			<button class="tile" id="deck"><span class="tile-ic">🃏</span>デッキ${prof.fresh.length ? `<i class="badge new">NEW</i>` : ""}</button>
			<button class="tile" id="free"><span class="tile-ic">⚔️</span>フリー対戦</button>
			<button class="tile" id="wiki"><span class="tile-ic">📜</span>図鑑・ルール</button>
		</div>
		<div class="row small">
			<label>演出 <select id="spd">
				<option value="1"${settings.speed >= 1 ? " selected" : ""}>ふつう</option>
				<option value="0.55"${settings.speed < 1 ? " selected" : ""}>はやい</option>
			</select></label>
			<a class="btn" href="${import.meta.env.BASE_URL}">ソフト棚へ</a>
		</div>
		<p class="credit">モンスター素材：<a href="https://xn--zckm7hwc3bw468bgeql23b.jp/" target="_blank" rel="noopener">無料モンスター素材屋 ～商用OKの敵キャラ立ち絵フリー素材～</a></p>
	</div>
	<div id="overlay"></div>`;
	const q = (s: string) => app.querySelector(s) as HTMLElement;
	q("#rank").onclick = () => pickLeader(true);
	q("#free").onclick = () => pickLeader(false);
	q("#shop").onclick = () => renderShop(app, prof, saveProf, showHome);
	q("#deck").onclick = () => renderDeck(app, prof, saveProf, showHome);
	q("#wiki").onclick = () => renderWiki(app, showHome);
	(q("#spd") as HTMLSelectElement).onchange = () => {
		settings.speed = Number((q("#spd") as HTMLSelectElement).value);
		saveJson(SETTINGS_KEY, settings);
	};
	q("#mute").onclick = () => {
		setMuted(!isMuted());
		q("#mute").textContent = isMuted() ? "🔇" : "🔊";
	};
};

/** 対戦の まえ：リーダー（デッキ）を えらぶ */
const pickLeader = (ranked: boolean) => {
	const ov = overlay();
	const draw = () => {
		const l = leaderOf(settings.me);
		const deck = playDeck(prof, settings.me);
		const legends = deck.filter((id) => card(id).legend).length;
		ov.innerHTML = `<div class="modal pick">
			<h2>${ranked ? "ランクマッチ" : "フリー対戦"}</h2>
			<div class="pick-leaders">${LEADERS.map(
				(x) =>
					`<button class="pl${x.cls === settings.me ? " on" : ""}" data-cls="${x.cls}" style="--lc:${x.color}"><img src="${leaderUrl(x.cls)}" alt="" draggable="false"><span>${x.job}</span><small>${x.name}</small></button>`,
			).join("")}</div>
			<p class="lp-style">${esc(l.style)}<br><small>テンションスキル「${esc(SKILLS[l.cls].name)}」：${esc(SKILLS[l.cls].text)}</small></p>
			<p class="deck-note">デッキ ${deck.length}枚・レジェンドレア ${legends}枚</p>
			${
				ranked
					? `<p class="deck-note">いま ${rankLabel(prof.rank)}：あいては CPU（${LEVEL_NAME[cpuFor(prof.rank).level]}）</p>`
					: `<div class="row">
				<label>あいて <select id="cpu">
					<option value="random">おまかせ</option>
					${LEADERS.map((x) => `<option value="${x.cls}"${settings.cpu === x.cls ? " selected" : ""}>${x.job} ${x.name}</option>`).join("")}
				</select></label>
				<label>つよさ <select id="lv">
					${LEVEL_NAME.map((n, i) => `<option value="${i}"${i === settings.level ? " selected" : ""}>${n}</option>`).join("")}
				</select></label>
			</div>`
			}
			<button class="big-btn" id="go">対戦スタート</button>
			<div class="row"><button class="btn" id="edit">デッキを 見る</button><button class="btn" id="close">もどる</button></div>
		</div>`;
		const q = (s: string) => ov.querySelector(s) as HTMLElement;
		ov.querySelectorAll<HTMLElement>(".pl").forEach((b) => {
			b.onclick = () => {
				settings.me = b.dataset.cls as Cls;
				se.pick();
				draw();
			};
		});
		const cpuSel = ov.querySelector("#cpu") as HTMLSelectElement | null;
		if (cpuSel)
			cpuSel.onchange = () => {
				settings.cpu = cpuSel.value as Cls | "random";
			};
		const lvSel = ov.querySelector("#lv") as HTMLSelectElement | null;
		if (lvSel)
			lvSel.onchange = () => {
				settings.level = Number(lvSel.value) as Level;
			};
		q("#go").onclick = () => {
			saveJson(SETTINGS_KEY, settings);
			saveProf();
			void startMatch(ranked);
		};
		q("#edit").onclick = () => {
			ov.innerHTML = "";
			renderDeck(app, prof, saveProf, showHome, settings.me);
		};
		q("#close").onclick = () => {
			ov.innerHTML = "";
		};
	};
	draw();
	ov.querySelector(".modal")?.animate(
		[
			{ transform: "translateY(30px) scale(.92)", opacity: 0 },
			{ transform: "none", opacity: 1 },
		],
		{ duration: 220, easing: "ease-out" },
	);
};

// ───────── 対戦の 状態 ─────────

type Mode =
	| { m: "idle" }
	| { m: "hand"; h: number }
	| { m: "place"; h: number; slot: number }
	| { m: "attack"; from: number }
	| { m: "skill" };

let g: Game;
/** 描いて いる 状態（演出中は 出来事ごとの snap） */
let vg: Game;
let level: Level = 1;
let mode: Mode = { m: "idle" };
let busy = false;
let info = "";
let cpuCls: Cls = "mg";
/** ランクマッチか（フリー対戦なら 星は うごかない） */
let ranked = false;
/** 対戦ごとに ふえる 番号（こうさん・やりなおしの あと、前の 対戦の 演出や CPU が 動かないように） */
let matchId = 0;
/** さいごに 描いた MP・HP・テンション（へった／ふえた ところだけ 動かす） */
const shown = {
	mana: [0, 0],
	hp: [START_HP, START_HP],
	tension: [0, 0],
};

const sameRef = (a: Ref, b: Ref) => a.s === b.s && a.i === b.i;
const overlay = () => document.querySelector("#overlay") as HTMLElement;
const boardEl = () => document.querySelector("#board") as HTMLElement | null;
const elOf = (r: Ref): HTMLElement | null =>
	document.querySelector(`#board [data-s="${r.s}"][data-i="${r.i}"]`);
const ptOf = (r: Ref): fx.Pt | null => {
	const el = elOf(r);
	return el ? fx.center(el) : null;
};

const randomCls = (): Cls =>
	LEADERS[Math.floor(Math.random() * LEADERS.length)].cls;

const startMatch = async (rk: boolean) => {
	matchId++;
	const my = matchId;
	ranked = rk;
	let cpuDeck: string[];
	if (rk) {
		// ランクが 上がるほど CPU が かしこく、デッキも 完成形に なる
		const c = cpuFor(prof.rank);
		cpuCls = randomCls();
		level = c.level as Level;
		cpuDeck = c.full ? DECKS[cpuCls] : starterDeck(cpuCls);
	} else {
		cpuCls = settings.cpu === "random" ? randomCls() : settings.cpu;
		level = settings.level;
		cpuDeck = DECKS[cpuCls];
	}
	const myDeck = playDeck(prof, settings.me);
	warmArt([...myDeck, ...cpuDeck, ...TOKEN_IDS]);
	fx.setSpeed(settings.speed);
	fx.setRush(false);
	fx.clearFx();
	g = new Game(
		settings.me,
		myDeck,
		cpuCls,
		cpuDeck,
		(Math.random() * 2 ** 32) >>> 0,
	);
	g.setup();
	g.mulligan(1, chooseMulligan(g, 1));
	vg = g;
	shown.mana = [0, 0];
	shown.hp = [START_HP, START_HP];
	shown.tension = [g.p[0].tension, g.p[1].tension];
	mode = { m: "idle" };
	busy = true;
	info = "";
	app.innerHTML = `<div class="board" id="board"></div><div id="overlay"></div>`;
	bgm(BATTLE_BGM);
	render();
	await vsIntro();
	if (my !== matchId) return;
	await coinToss();
	if (my !== matchId) return;
	showMulligan();
};

// ───────── 描く ─────────

/** いまの モードで ねらえる 相手（マスの 空き 含む） */
const currentTargets = (): { refs: Ref[]; slots: number[] } => {
	if (busy) return { refs: [], slots: [] };
	const me = g.p[0];
	switch (mode.m) {
		case "hand": {
			const h = me.hand[mode.h];
			if (!h || h.cost > me.mana) return { refs: [], slots: [] };
			const d = card(h.id);
			if (d.type === "unit") return { refs: [], slots: g.emptySlots(0) };
			if (d.target) return { refs: g.targets(0, d.target), slots: [] };
			return { refs: [], slots: [] };
		}
		case "place": {
			const d = card(me.hand[mode.h].id);
			return { refs: d.target ? g.targets(0, d.target) : [], slots: [] };
		}
		case "attack":
			return { refs: g.attackTargets(0, mode.from), slots: [] };
		case "skill": {
			const t = SKILLS[me.cls].target;
			return { refs: t ? g.targets(0, t) : [], slots: [] };
		}
		default:
			return { refs: [], slots: [] };
	}
};

const myLegal = (): Action[] => {
	if (g.cur !== 0 || busy) return [];
	return g.legal();
};
const playable = (h: number, acts: Action[]): boolean => {
	const hc = g.p[0].hand[h];
	if (!hc) return false;
	return acts.some(
		(a) =>
			a.t === "play" &&
			g.p[0].hand[a.h]?.id === hc.id &&
			g.p[0].hand[a.h]?.cost === hc.cost,
	);
};

const unitHtml = (
	s: Side,
	i: number,
	u: Unit | null,
	tgt: boolean,
	slotTgt: boolean,
): string => {
	const ref = `data-s="${s}" data-i="${i}"`;
	if (!u)
		return `<div class="slot${slotTgt ? " slot-tgt" : ""}${tgt ? " tgt" : ""}" ${ref}><span class="slot-mark">${i < 3 ? "前" : "後"}</span></div>`;
	const d = card(u.id);
	const has = (k: Kw) => !u.silenced && u.kw.includes(k);
	const live = !busy && g.cur === 0 && vg === g;
	const cls = [
		"slot",
		"unit",
		d.legend ? "legend" : "",
		has("taunt") && i < 3 ? "taunt" : "",
		has("taunt") && i >= 3 ? "taunt-off" : "",
		has("shield") ? "shielded" : "",
		has("stealth") ? "stealth" : "",
		has("poison") ? "poison" : "",
		u.frozen ? "frozen" : "",
		u.silenced ? "silenced" : "",
		vg.blocked(s, i) ? "blocked" : "",
		s === 0 && live && g.canUnitAttack(0, i) ? "ready" : "",
		mode.m === "attack" && mode.from === i && s === 0 ? "sel" : "",
		tgt ? "tgt" : "",
	]
		.filter(Boolean)
		.join(" ");
	const marks = u.kw
		.filter(
			(k) => !u.silenced && k !== "taunt" && k !== "shield" && k !== "stealth",
		)
		.map((k) => `<i>${KW_NAME[k]}</i>`)
		.join("");
	return `<div class="${cls}" ${ref} style="--cc:${clsColor(d)};--bob:${(i * 0.37) % 1}s">
		<span class="u-art">${artImg(u.id, "u-img")}</span>
		<span class="u-name">${esc(d.name)}</span>
		<span class="u-marks">${marks}</span>
		<span class="u-atk${u.atk > (d.atk ?? 0) ? " up" : ""}">${u.atk}</span>
		<span class="u-hp${u.hp < u.maxHp ? " hurt" : u.maxHp > (d.hp ?? 0) ? " up" : ""}">${Math.max(0, u.hp)}</span>
	</div>`;
};

const barHtml = (s: Side, tgt: boolean, acts: Action[]): string => {
	const p = vg.p[s];
	const l = leaderOf(p.cls);
	const atk = vg.leaderAtk(s);
	const live = !busy && g.cur === 0 && vg === g;
	const ready = s === 0 && live && g.canLeaderAttack(0);
	const sel = s === 0 && mode.m === "attack" && mode.from === -1;
	const pm = shown.mana[s];
	const gems = Array.from({ length: Math.max(p.maxMana, 1) }, (_, k) => {
		const on = k < p.mana;
		const anim =
			on && k >= pm
				? ` gain" style="animation-delay:${(k - pm) * 50}ms`
				: !on && k < pm
					? " spend"
					: "";
		return `<i class="${on ? "on" : ""}${anim}"></i>`;
	}).join("");
	const pt = shown.tension[s];
	const tens = Array.from({ length: MAX_TENSION }, (_, k) => {
		const on = k < p.tension;
		return `<i class="${on ? "on" : ""}${on && k >= pt ? " lit" : ""}${p.tension >= MAX_TENSION ? " max" : ""}"></i>`;
	}).join("");
	const hpCls = `${p.hp <= 10 ? " low" : ""}${p.hp !== shown.hp[s] ? (p.hp < shown.hp[s] ? " bump-d" : " bump-h") : ""}`;
	const wall = vg.wall(s)
		? `<span class="wall-badge" title="ウォール：リーダーは 攻撃されない">🧱</span>`
		: "";
	const leader = `<div class="leader${tgt ? " tgt" : ""}${ready ? " ready" : ""}${sel ? " sel" : ""}${p.tempAtk > 0 ? " fired" : ""}" data-s="${s}" data-i="-1" style="--lc:${l.color}">
		<span class="l-ring"></span>
		<span class="l-face c-${p.cls}"><img class="l-img" src="${leaderUrl(p.cls)}" alt="" draggable="false"></span>
		<span class="l-hp${hpCls}">${Math.max(0, p.hp)}</span>
		${atk > 0 ? `<span class="l-atk">${atk}</span>` : ""}
		${p.weapon ? `<span class="l-weapon" title="${esc(card(p.weapon.id).name)}">${artImg(p.weapon.id, "w-img")}<b>${p.weapon.dur}</b></span>` : ""}
	</div>`;
	const stats = `<div class="stats">
		<div class="who">${s === 0 ? "あなた" : "CPU"}　${l.job} ${l.name} ${wall}</div>
		<div class="mana"><span>MP ${p.mana}/${p.maxMana}</span>${gems}</div>
		<div class="tension${p.tension >= MAX_TENSION ? " full" : ""}"><span>テンション</span>${tens}</div>
	</div>
	<div class="deck" data-deck="${s}" title="山札"><span class="deck-back"></span><b>${p.deck.length}</b></div>`;
	let btns = "";
	if (s === 0) {
		const full = p.tension >= MAX_TENSION;
		const tOk = live && !p.tensionUsed && (full || p.mana >= 1);
		const nothing =
			live && !acts.some((a) => a.t === "play" || a.t === "attack");
		btns = `<div class="btns">
			<button class="t-btn${full ? " full" : ""}${mode.m === "skill" ? " sel" : ""}" id="tension" ${tOk ? "" : "disabled"}>
				${full ? `スキル<br><small>${esc(SKILLS[p.cls].name)}</small>` : "テンション<br><small>1MP</small>"}
			</button>
			<button class="end-btn${nothing ? " hint" : ""}" id="end" ${live ? "" : "disabled"}>ターン<br>終了</button>
		</div>`;
	}
	return `<div class="bar bar-${s}" style="--lc:${l.color}">${leader}${stats}${btns}</div>`;
};

const render = () => {
	const board = boardEl();
	if (!board) return;
	const acts = myLegal();
	const { refs, slots } = currentTargets();
	const isT = (s: Side, i: number) => refs.some((r) => r.s === s && r.i === i);
	const row = (s: Side, idx: number[]) =>
		`<div class="row-${idx[0] < 3 ? "front" : "back"}">${idx
			.map((i) =>
				unitHtml(
					s,
					i,
					vg.p[s].field[i],
					isT(s, i),
					s === 0 && slots.includes(i),
				),
			)
			.join("")}</div>`;
	const me = vg.p[0];
	const n = me.hand.length;
	const hand = me.hand
		.map((h, i) => {
			const sel = (mode.m === "hand" || mode.m === "place") && mode.h === i;
			const off = i - (n - 1) / 2;
			const style = `style="--rot:${(off * (n > 6 ? 2.2 : 3)).toFixed(1)}deg;--lift:${(Math.abs(off) ** 1.6 * 1.6).toFixed(1)}px"`;
			return cardHtml(
				card(h.id),
				h.cost,
				`${vg === g && playable(i, acts) ? "can" : ""}${sel ? " sel" : ""}`,
				`data-h="${i}" ${style}`,
			);
		})
		.join("");
	const cpuHand = Array.from(
		{ length: vg.p[1].hand.length },
		(_, i) => `<i data-ch="${i}"></i>`,
	).join("");
	let infoHtml = info;
	let infoBtns = "";
	let preview = "";
	if (mode.m !== "idle")
		infoBtns += `<button class="mini" id="cancel">やめる</button>`;
	if (mode.m === "hand" || mode.m === "place") {
		const h = g.p[0].hand[mode.h];
		const d = card(h.id);
		preview = `<div class="preview">${bigCardHtml(d, h.cost)}</div>`;
		if (mode.m === "place")
			infoHtml = `${esc(d.name)}：ねらう 相手を えらんでね`;
		else if (!playable(mode.h, acts))
			infoHtml =
				h.cost > g.p[0].mana
					? `MP が たりない（${h.cost}MP）`
					: "いまは つかえない";
		else if (d.type === "unit")
			infoHtml = "出す マスを えらんでね（光っている マス）";
		else if (d.target) infoHtml = "ねらう 相手を えらんでね";
		else {
			infoHtml = "もう一度 タップか「つかう」で つかう";
			infoBtns += `<button class="mini go" id="use">つかう</button>`;
		}
	}
	if (mode.m === "attack")
		infoHtml = "攻撃する 相手を えらんでね（光っている ところ）";
	if (mode.m === "skill")
		infoHtml = `「${esc(SKILLS[g.p[0].cls].name)}」：ねらう 相手を えらんでね`;
	if (busy && g?.cur === 1 && !fx.rush)
		infoBtns += `<span class="skip-hint">タップで はやおくり</span>`;
	board.innerHTML = `
		<div class="arena" style="--c0:${leaderOf(vg.p[0].cls).color};--c1:${leaderOf(vg.p[1].cls).color}"><span class="mote"></span><span class="mote"></span><span class="mote"></span><span class="mote"></span><span class="mote"></span><span class="mote"></span></div>
		<div class="top">
			<button class="mini" id="menu">≡</button>
			<div class="cpu-hand">${cpuHand}</div>
			<div class="turn-no">ターン ${Math.max(1, Math.ceil(vg.turn / 2))}</div>
		</div>
		${barHtml(1, isT(1, -1), acts)}
		<div class="field field-1">${row(1, [3, 4, 5])}${row(1, [0, 1, 2])}</div>
		<div class="info"><div class="info-text">${infoHtml}</div><div class="info-btns">${infoBtns}</div></div>
		<div class="field field-0">${row(0, [0, 1, 2])}${row(0, [3, 4, 5])}</div>
		${barHtml(0, isT(0, -1), acts)}
		<div class="hand" style="--n:${Math.max(2, n)}">${hand}</div>
		${preview}`;
	for (const s of [0, 1] as Side[]) {
		shown.mana[s] = vg.p[s].mana;
		shown.hp[s] = vg.p[s].hp;
		shown.tension[s] = vg.p[s].tension;
	}
	bind();
	updateAim();
};

// ───────── 自分の 操作 ─────────

const bind = () => {
	const board = boardEl() as HTMLElement;
	board.querySelectorAll<HTMLElement>("[data-h]").forEach((el) => {
		el.onclick = () => onHand(Number(el.dataset.h));
		el.onpointerdown = (e) =>
			startDrag(e, () => onHand(Number(el.dataset.h), true));
	});
	board.querySelectorAll<HTMLElement>("[data-s]").forEach((el) => {
		const r = { s: Number(el.dataset.s) as Side, i: Number(el.dataset.i) };
		el.onclick = () => onRef(r);
		if (r.s === 0)
			el.onpointerdown = (e) =>
				startDrag(e, () => {
					if (r.i < 0 ? g.canLeaderAttack(0) : g.canUnitAttack(0, r.i)) {
						mode = { m: "attack", from: r.i };
						render();
						return true;
					}
					return false;
				});
	});
	const on = (id: string, f: () => void) => {
		const el = board.querySelector(`#${id}`) as HTMLElement | null;
		if (el) el.onclick = f;
	};
	on("cancel", () => {
		mode = { m: "idle" };
		info = "";
		render();
	});
	on("use", () => {
		if (mode.m === "hand") void act({ t: "play", h: mode.h });
	});
	on("end", () => {
		mode = { m: "idle" };
		void act({ t: "end" });
	});
	on("tension", onTension);
	on("menu", showMenu);
	board.onpointerdown = () => {
		if (busy && g.cur === 1 && !fx.rush) {
			fx.setRush(true);
			const h = board.querySelector(".skip-hint");
			h?.remove();
		}
	};
};

/** ドラッグ：手札や ユニットを 押したまま 相手の 上で はなす */
let drag: { x: number; y: number; moved: boolean } | null = null;
const startDrag = (e: PointerEvent, begin: () => boolean | undefined) => {
	if (busy || g.cur !== 0) return;
	drag = { x: e.clientX, y: e.clientY, moved: false };
	const move = (ev: PointerEvent) => {
		if (!drag) return;
		if (
			!drag.moved &&
			Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 14
		) {
			drag.moved = true;
			if (begin() === false) {
				drag = null;
				return;
			}
		}
		if (drag.moved) aimTo = { x: ev.clientX, y: ev.clientY };
		updateAim();
	};
	const up = (ev: PointerEvent) => {
		removeEventListener("pointermove", move);
		removeEventListener("pointerup", up);
		if (!drag?.moved) {
			drag = null;
			return;
		}
		drag = null;
		const el = document
			.elementsFromPoint(ev.clientX, ev.clientY)
			.find((x) => (x as HTMLElement).dataset?.s !== undefined) as
			| HTMLElement
			| undefined;
		if (el) {
			const r = { s: Number(el.dataset.s) as Side, i: Number(el.dataset.i) };
			const { refs, slots } = currentTargets();
			if (
				refs.some((x) => sameRef(x, r)) ||
				(r.s === 0 && slots.includes(r.i))
			) {
				onRef(r);
				return;
			}
		}
		aimTo = null;
		updateAim();
	};
	addEventListener("pointermove", move);
	addEventListener("pointerup", up);
};

/** ねらいの 矢印（手札・攻撃・スキルを えらんで いる あいだ） */
let aimTo: fx.Pt | null = null;
addEventListener("pointermove", (e) => {
	if (mode.m === "idle" || busy) return;
	aimTo = { x: e.clientX, y: e.clientY };
	updateAim();
});
const aimSource = (): HTMLElement | null => {
	switch (mode.m) {
		case "attack":
			return elOf({ s: 0, i: mode.from });
		case "place":
			return elOf({ s: 0, i: mode.slot });
		case "skill":
			return elOf({ s: 0, i: -1 });
		case "hand": {
			const h = g.p[0].hand[mode.h];
			if (!h || !playable(mode.h, myLegal())) return null;
			const d = card(h.id);
			if (d.type === "unit" || d.target)
				return document.querySelector(`#board [data-h="${mode.h}"]`);
			return null;
		}
		default:
			return null;
	}
};
const updateAim = () => {
	const layer = fx.fxLayer();
	let svg = layer.querySelector("#aimline") as SVGSVGElement | null;
	const src = busy ? null : aimSource();
	if (!src || !aimTo) {
		svg?.remove();
		return;
	}
	if (!svg) {
		svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.id = "aimline";
		svg.setAttribute("class", "aim live");
		layer.appendChild(svg);
	}
	const a = fx.center(src);
	let b = aimTo;
	const hov = document
		.elementsFromPoint(aimTo.x, aimTo.y)
		.find(
			(x) => x.classList.contains("tgt") || x.classList.contains("slot-tgt"),
		);
	if (hov) b = fx.center(hov);
	const mx = (a.x + b.x) / 2;
	const my = (a.y + b.y) / 2 - Math.min(90, Math.abs(b.x - a.x) * 0.3 + 40);
	const col = mode.m === "attack" ? "#ff5c3c" : "#ffd76a";
	svg.innerHTML = `<defs><marker id="ah2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker></defs>
		<path d="M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}" stroke="${col}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="16 10" marker-end="url(#ah2)"/>
		${hov ? `<circle cx="${b.x}" cy="${b.y}" r="22" fill="none" stroke="${col}" stroke-width="3"/>` : ""}`;
};

const onHand = (h: number, fromDrag = false): boolean => {
	if (g.cur !== 0 || busy) return false;
	if (!fromDrag) se.pick();
	if (!fromDrag && mode.m === "hand" && mode.h === h) {
		const d = card(g.p[0].hand[h].id);
		if (playable(h, myLegal()) && d.type !== "unit" && !d.target) {
			void act({ t: "play", h });
			return true;
		}
	}
	mode = { m: "hand", h };
	render();
	return playable(h, myLegal());
};

const onTension = () => {
	if (g.cur !== 0 || busy) return;
	const p = g.p[0];
	if (p.tension >= MAX_TENSION && SKILLS[p.cls].target) {
		mode = mode.m === "skill" ? { m: "idle" } : { m: "skill" };
		render();
		return;
	}
	mode = { m: "idle" };
	void act({ t: "tension" });
};

const onRef = (r: Ref) => {
	if (g.cur !== 0 || busy) {
		showRefInfo(r);
		return;
	}
	const { refs, slots } = currentTargets();
	const isTarget = refs.some((x) => sameRef(x, r));
	if (mode.m === "hand" && r.s === 0 && slots.includes(r.i)) {
		const d = card(g.p[0].hand[mode.h].id);
		if (d.target && g.targets(0, d.target).length) {
			mode = { m: "place", h: mode.h, slot: r.i };
			se.pick();
			render();
			return;
		}
		return void act({ t: "play", h: mode.h, slot: r.i });
	}
	if (isTarget) {
		if (mode.m === "hand") return void act({ t: "play", h: mode.h, target: r });
		if (mode.m === "place")
			return void act({ t: "play", h: mode.h, slot: mode.slot, target: r });
		if (mode.m === "attack")
			return void act({ t: "attack", from: mode.from, to: r });
		if (mode.m === "skill") return void act({ t: "tension", target: r });
	}
	if (r.s === 0 && (r.i < 0 ? g.canLeaderAttack(0) : g.canUnitAttack(0, r.i))) {
		mode = { m: "attack", from: r.i };
		se.pick();
		render();
		return;
	}
	if (mode.m !== "idle" && mode.m !== "hand") se.ng();
	mode = { m: "idle" };
	showRefInfo(r);
};

const showRefInfo = (r: Ref) => {
	const u = vg.unitAt(r);
	if (u) info = describeUnit(u);
	else if (r.i < 0) {
		const p = vg.p[r.s];
		const l = leaderOf(p.cls);
		const w = p.weapon
			? `　武器：${card(p.weapon.id).name}（攻撃${p.weapon.atk}・のこり${p.weapon.dur}回）`
			: "";
		info = `<b style="color:${l.color}">${l.job} ${l.name}</b> <small>HP ${p.hp}/${START_HP}${w}</small><br>スキル「${esc(SKILLS[p.cls].name)}」：${esc(SKILLS[p.cls].text)}`;
	} else info = "";
	render();
};

/** 自分の 手を 実行 */
const act = async (a: Action) => {
	if (busy || g.cur !== 0) return;
	const my = matchId;
	mode = { m: "idle" };
	info = "";
	aimTo = null;
	busy = true;
	render();
	g.apply(a);
	await play(g.events.splice(0));
	if (my !== matchId) return;
	await afterPlayback();
};

const afterPlayback = async (): Promise<void> => {
	if (g.winner !== null) return gameOver();
	if (g.cur === 1) return cpuTurn();
	busy = false;
	fx.setRush(false);
	render();
};

// ───────── 演出の 再生 ─────────

const show = (e: Ev) => {
	if (e.snap) vg = e.snap;
	render();
};

type Of<K extends Ev["k"]> = Extract<Ev, { k: K }>;

/** ダメージ・バリアの 見た目（要素は いま 描かれて いる もの） */
const hitFx = (e: Of<"dmg"> | Of<"shield">) => {
	const el = elOf(e.ref);
	const p = el ? fx.center(el) : null;
	if (!p) return;
	if (e.k === "shield") {
		fx.floatText(p, "バリア", "shield");
		fx.ring(p, "#ffe88a", 120, 400);
		fx.burst(p, {
			n: 14,
			chars: ["◆", "◇"],
			colors: ["#fff6c0", "#ffe88a"],
			speed: [60, 150],
			size: [5, 8],
			gravity: 60,
		});
		se.glass();
		return;
	}
	fx.floatText(p, `-${e.n}`, e.ref.i < 0 ? "dmg leader" : "dmg");
	fx.burst(p, {
		n: 8 + e.n * 2,
		colors: ["#fff", "#ffe14c", "#ff6a3c"],
		speed: [60, 140 + e.n * 12],
		gravity: 30,
		dur: 420,
		size: [3, 7],
	});
	fx.flashEl(el, "#ff4c4c", 320);
	fx.shake(el, 3 + e.n, 260);
	if (e.ref.i < 0 && e.n >= 3)
		fx.shake(boardEl(), Math.min(14, e.n * 1.6), 360);
	(e.n >= 5 ? se.big : se.hit)();
};

/** 連続する 出来事を ひとまとめに */
const take = (evs: Ev[], i: number, ks: Ev["k"][]): Ev[] => {
	let j = i;
	while (j < evs.length && ks.includes(evs[j].k)) j++;
	return evs.slice(i, j);
};

const fieldCenterY = (s: Side): number => {
	const f = document.querySelector(`#board .field-${s}`);
	if (!f) return window.innerHeight / 2;
	return fx.center(f).y;
};

const play = async (evs: Ev[]): Promise<void> => {
	const my = matchId;
	for (let i = 0; i < evs.length; i++) {
		if (my !== matchId) return;
		const e = evs[i];
		switch (e.k) {
			case "turn": {
				show(e);
				const mine = e.side === 0;
				(mine ? se.turn : se.enemyTurn)();
				void fx.bannerFx(
					mine ? "あなたの ターン" : "CPU の ターン",
					mine ? "#ffd76a" : "#ff7a6a",
					`ターン ${Math.ceil((e.snap?.turn ?? 1) / 2)}`,
				);
				await fx.wait(900);
				break;
			}
			case "draw": {
				const prevN = document.querySelectorAll("#board [data-h]").length;
				show(e);
				if (e.side === 0) {
					const cards = document.querySelectorAll("#board [data-h]");
					const el = cards[cards.length - 1];
					const deck = document.querySelector('#board [data-deck="0"]');
					if (el && deck && cards.length > prevN) {
						se.draw();
						await fx.drawCard(el, fx.center(deck));
					}
				} else {
					const c = document.querySelectorAll("#board .cpu-hand i");
					c[c.length - 1]?.animate(
						[
							{ transform: "translateY(-20px) scale(1.6)", opacity: 0 },
							{ transform: "none", opacity: 1 },
						],
						{ duration: fx.ms(260), easing: "ease-out" },
					);
					await fx.wait(140);
				}
				break;
			}
			case "play": {
				const d = card(e.id);
				const tgt = e.target ? ptOf(e.target) : null;
				if (e.side === 0) {
					const handEl = document.querySelector(`#board [data-h="${e.h}"]`);
					if (d.type === "unit") {
						const slot =
							e.slot !== undefined ? elOf({ s: 0, i: e.slot }) : null;
						se.play();
						if (handEl && slot) await fx.flyCard(handEl, fx.center(slot), 240);
						show(e);
					} else {
						const from = handEl ? fx.center(handEl) : null;
						show(e);
						se.spell();
						const to =
							d.type === "weapon" ? ptOf({ s: 0, i: -1 }) : (tgt ?? null);
						await fx.showCard(bigCardHtml(d), from, 380, to);
					}
				} else {
					const ch = document.querySelectorAll("#board .cpu-hand i")[e.h];
					const from = ch ? fx.center(ch) : null;
					show(e);
					if (d.type !== "unit") {
						se.reveal();
						const to =
							d.type === "weapon" ? ptOf({ s: 1, i: -1 }) : (tgt ?? null);
						await fx.showCard(bigCardHtml(d), from, 900, to);
					} else if (!d.legend) {
						// CPU の ユニットは カードを 見せてから 場へ（レジェンドは カットインで 見せる）
						se.reveal();
						const to = e.slot !== undefined ? ptOf({ s: 1, i: e.slot }) : null;
						await fx.showCard(bigCardHtml(d), from, 560, to);
					}
				}
				if (d.type === "spell") {
					const c = clsColor(d);
					if (tgt) {
						fx.ring(tgt, c, 120, 420);
						fx.burst(tgt, {
							n: 16,
							colors: [c, "#fff"],
							speed: [40, 150],
							gravity: 0,
							dur: 480,
						});
					} else {
						fx.screenFlash(c, 260, 0.25);
					}
				}
				break;
			}
			case "summon": {
				show(e);
				const el = elOf(e.ref);
				if (!el) break;
				const d = card(e.id);
				const c = clsColor(d);
				if (e.hand && d.legend) {
					// レジェンドレアだけ キャラの 絵が すべりこむ カットイン
					el.style.visibility = "hidden";
					se.whoosh();
					setTimeout(se.legend, fx.ms(270));
					await fx.summonCutin(
						artImg(d.id, "ca-img", true),
						esc(d.name),
						`${d.atk} / ${d.hp}　★レジェンドレア`,
						c,
						fieldCenterY(e.ref.s),
						true,
					);
					el.style.visibility = "";
				}
				setTimeout(se.land, fx.ms(250));
				await fx.landUnit(el, c, e.hand && (d.cost >= 5 || !!d.legend));
				break;
			}
			case "attack": {
				const fromEl = elOf(e.from);
				const toEl = elOf(e.to);
				if (!fromEl || !toEl) break;
				if (e.from.s === 1) {
					fx.aimArrow(fx.center(fromEl), fx.center(toEl), "#ff4c4c", 520);
					await fx.wait(440);
				}
				const hits = take(evs, i + 1, ["dmg", "shield"]) as (
					| Of<"dmg">
					| Of<"shield">
				)[];
				i += hits.length;
				se.swing();
				await fx.lunge(fromEl, fx.center(toEl), () => {
					if (hits.length) show(hits[hits.length - 1]);
					const ne = elOf(e.from);
					if (ne) ne.style.visibility = "hidden";
					for (const h of hits) hitFx(h);
				});
				const back = elOf(e.from);
				if (back) back.style.visibility = "";
				await fx.wait(160);
				break;
			}
			case "dmg":
			case "shield": {
				const hits = take(evs, i, ["dmg", "shield"]) as (
					| Of<"dmg">
					| Of<"shield">
				)[];
				i += hits.length - 1;
				show(hits[hits.length - 1]);
				hits.forEach((h, k) => {
					setTimeout(() => hitFx(h), fx.ms(k * 50));
				});
				await fx.wait(420 + hits.length * 40);
				break;
			}
			case "heal": {
				const hs = take(evs, i, ["heal"]) as Of<"heal">[];
				i += hs.length - 1;
				show(hs[hs.length - 1]);
				se.heal();
				for (const h of hs) {
					const p = ptOf(h.ref);
					if (!p) continue;
					fx.floatText(p, `+${h.n}`, "heal");
					fx.burst(p, {
						n: 12,
						chars: ["✚", "✦"],
						colors: ["#6bff8a", "#c8ffd8"],
						rise: true,
						speed: [30, 90],
						gravity: -20,
						dur: 800,
						size: [5, 9],
						spread: 30,
					});
					fx.flashEl(elOf(h.ref), "#6bff8a");
				}
				await fx.wait(420);
				break;
			}
			case "buff":
			case "kw": {
				const bs = take(evs, i, ["buff", "kw"]) as (Of<"buff"> | Of<"kw">)[];
				i += bs.length - 1;
				show(bs[bs.length - 1]);
				se.buff();
				for (const b of bs) {
					const p = ptOf(b.ref);
					if (!p) continue;
					const txt =
						b.k === "buff"
							? `${b.atk >= 0 ? "+" : ""}${b.atk}/${b.hp >= 0 ? "+" : ""}${b.hp}`
							: KW_NAME[b.kw];
					fx.floatText(p, txt, "buff");
					fx.burst(p, {
						n: 10,
						chars: ["✦", "▲"],
						colors: ["#ffd76a", "#fff3c0"],
						rise: true,
						speed: [30, 80],
						gravity: -20,
						dur: 700,
						size: [4, 8],
						spread: 26,
					});
					fx.flashEl(elOf(b.ref), "#ffd76a");
				}
				await fx.wait(380);
				break;
			}
			case "kill": {
				const p = ptOf(e.ref);
				if (p) {
					se.bolt();
					fx.bolt(p);
					fx.screenFlash("#fff", 200, 0.45);
					fx.floatText(p, "☠", "dmg");
					fx.shake(boardEl(), 6, 260);
				}
				show(e);
				await fx.wait(320);
				break;
			}
			case "freeze": {
				show(e);
				const p = ptOf(e.ref);
				if (p) {
					se.freeze();
					fx.floatText(p, "こおり", "ice");
					fx.burst(p, {
						n: 14,
						chars: ["❄", "✧"],
						colors: ["#bfe8ff", "#fff"],
						speed: [30, 100],
						gravity: 20,
						dur: 700,
						size: [6, 10],
					});
					fx.flashEl(elOf(e.ref), "#6ac8ff");
				}
				await fx.wait(340);
				break;
			}
			case "silence": {
				show(e);
				const p = ptOf(e.ref);
				if (p) {
					se.seal();
					fx.floatText(p, "封印", "seal");
					fx.ring(p, "#b070e0", 130, 500);
					fx.burst(p, {
						n: 10,
						chars: ["✕"],
						colors: ["#b070e0", "#e0c0ff"],
						speed: [40, 100],
						gravity: 0,
						dur: 600,
					});
				}
				await fx.wait(380);
				break;
			}
			case "die": {
				const ds = take(evs, i, ["die"]) as Of<"die">[];
				i += ds.length - 1;
				const ghosts = ds
					.map((d) => {
						const el = elOf(d.ref);
						return el ? { g: fx.ghost(el), c: clsColor(card(d.id)) } : null;
					})
					.filter((x): x is { g: HTMLElement; c: string } => !!x);
				show(ds[ds.length - 1]);
				se.die();
				await Promise.all(ghosts.map((x) => fx.shatter(x.g, x.c)));
				break;
			}
			case "weapon": {
				show(e);
				const el = elOf({ s: e.side, i: -1 });
				const p = el ? fx.center(el) : null;
				if (p) {
					se.clang();
					fx.ring(p, "#fff", 110, 380);
					fx.burst(p, {
						n: 16,
						colors: ["#fff", "#c8d8ff", "#ffd76a"],
						speed: [60, 160],
						gravity: 40,
						dur: 500,
					});
					fx.floatText(p, card(e.id).name, "buff");
					fx.flashEl(el, "#fff");
				}
				await fx.wait(420);
				break;
			}
			case "tension": {
				show(e);
				se.tension();
				const lit = document.querySelectorAll(
					`#board .bar-${e.side} .tension i.on`,
				);
				const seg = lit[lit.length - 1];
				if (seg) {
					const p = fx.center(seg);
					fx.burst(p, {
						n: 12,
						colors: ["#ffcf4c", "#ff5c1c", "#fff"],
						rise: true,
						speed: [30, 90],
						gravity: -30,
						dur: 600,
					});
					fx.ring(p, "#ff9a3c", 50, 360);
				}
				if ((e.snap?.p[e.side].tension ?? 0) >= MAX_TENSION) {
					setTimeout(se.tensionMax, fx.ms(150));
					const t = document.querySelector(`#board .bar-${e.side} .tension`);
					if (t) fx.floatText(fx.center(t), "MAX!", "max");
				}
				await fx.wait(420);
				break;
			}
			case "skill": {
				const p = vg.p[e.side];
				const l = leaderOf(p.cls);
				se.skill();
				await fx.skillCutin(
					`<img class="sc-img" src="${leaderUrl(p.cls)}" alt="">`,
					`${l.job} ${l.name}`,
					SKILLS[p.cls].name,
					l.color,
					e.side === 0,
				);
				show(e);
				const from = ptOf({ s: e.side, i: -1 });
				const to = e.target ? ptOf(e.target) : null;
				if (from && to) await fx.projectile(from, to, l.color, 320, "✦");
				else if (from) {
					fx.ring(from, l.color, 160, 500);
					fx.burst(from, {
						n: 20,
						colors: [l.color, "#fff", "#ffd76a"],
						speed: [60, 180],
						gravity: 0,
						dur: 600,
					});
				}
				break;
			}
			case "fortune": {
				const m = cardText(card(e.id)).match(/占い（(.+)）/);
				const [a, b] = m ? m[1].split(" ／ ") : ["上の 効果", "下の 効果"];
				se.fortune();
				const tick = () => se.tick();
				document.addEventListener("fx:tick", tick);
				await fx.fortuneFx(esc(a), esc(b ?? ""), e.which);
				document.removeEventListener("fx:tick", tick);
				show(e);
				break;
			}
			case "burn": {
				show(e);
				se.burn();
				const deck = document.querySelector(`#board [data-deck="${e.side}"]`);
				void fx.showCard(
					bigCardHtml(card(e.id)),
					deck ? fx.center(deck) : null,
					300,
					null,
				);
				await fx.wait(300);
				fx.burst(
					{ x: innerWidth / 2, y: innerHeight * 0.45 },
					{
						n: 30,
						chars: ["🔥"],
						colors: ["#fff"],
						rise: true,
						speed: [40, 120],
						gravity: -40,
						dur: 800,
						size: [6, 10],
						spread: 60,
					},
				);
				fx.floatText(
					{ x: innerWidth / 2, y: innerHeight * 0.38 },
					"手札が いっぱい！",
					"seal",
				);
				await fx.wait(600);
				break;
			}
			case "fatigue": {
				show(e);
				const deck = document.querySelector(`#board [data-deck="${e.side}"]`);
				if (deck) fx.floatText(fx.center(deck), `山札が ない！`, "seal");
				await fx.wait(400);
				break;
			}
		}
	}
	vg = g;
	render();
};

// ───────── CPU の ターン ─────────

const describeCpuAction = (a: Action): string => {
	const p = g.p[1];
	if (a.t === "play") {
		const h = p.hand[a.h];
		return `CPU：${describe(card(h.id), h.cost)}`;
	}
	if (a.t === "attack") {
		const name =
			a.from < 0 ? "リーダー" : card((g.p[1].field[a.from] as Unit).id).name;
		const to =
			a.to.i < 0 ? "あなたの リーダー" : card((g.unitAt(a.to) as Unit).id).name;
		return `CPU：<b>${esc(name)}</b> が <b>${esc(to)}</b> を 攻撃！`;
	}
	if (a.t === "tension")
		return p.tension >= MAX_TENSION
			? `CPU：テンションスキル「${esc(SKILLS[p.cls].name)}」<br>${esc(SKILLS[p.cls].text)}`
			: "CPU：テンションを ためた";
	return "CPU：ターン終了";
};

const cpuTurn = async () => {
	const my = matchId;
	busy = true;
	render();
	let guard = 0;
	while (g.cur === 1 && g.winner === null && guard++ < 80) {
		await fx.wait(260);
		if (my !== matchId) return;
		const a = chooseAction(g, level);
		info = describeCpuAction(a);
		render();
		if (a.t === "end") await fx.wait(300);
		g.apply(a);
		await play(g.events.splice(0));
		if (my !== matchId) return;
	}
	// 念のため：手が 多すぎたら ターンを 終える
	if (g.cur === 1 && g.winner === null) {
		g.apply({ t: "end" });
		await play(g.events.splice(0));
	}
	info = "";
	await afterPlayback();
};

// ───────── はじまりの 演出 ─────────

const vsIntro = async () => {
	const ov = overlay();
	const me = leaderOf(g.p[0].cls);
	const op = leaderOf(g.p[1].cls);
	ov.innerHTML = `<div class="vs">
		<div class="vs-side vs-op" style="--lc:${op.color}"><img class="vs-img" src="${leaderUrl(op.cls)}" alt=""><span class="vs-name">${op.job}<b>${op.name}</b></span><span class="vs-who">CPU（${LEVEL_NAME[level]}）</span>${ranked ? `<span class="vs-rank">${rankLabel(prof.rank)}</span>` : ""}</div>
		<div class="vs-side vs-me" style="--lc:${me.color}"><img class="vs-img" src="${leaderUrl(me.cls)}" alt=""><span class="vs-name">${me.job}<b>${me.name}</b></span><span class="vs-who">あなた</span></div>
		<div class="vs-text">VS</div>
	</div>`;
	const q = (s: string) => ov.querySelector(s) as HTMLElement;
	const o = {
		duration: fx.ms(480),
		easing: "cubic-bezier(.2,.9,.3,1)",
		fill: "both" as const,
	};
	q(".vs-op").animate(
		[{ transform: "translateX(110%) skewX(-12deg)" }, { transform: "none" }],
		o,
	);
	q(".vs-me").animate(
		[{ transform: "translateX(-110%) skewX(-12deg)" }, { transform: "none" }],
		o,
	);
	se.whoosh();
	await fx.wait(420);
	se.slam();
	q(".vs-text").animate(
		[
			{ transform: "translate(-50%,-50%) scale(4)", opacity: 0 },
			{ transform: "translate(-50%,-50%) scale(.9)", opacity: 1, offset: 0.6 },
			{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
		],
		{ duration: fx.ms(320), easing: "ease-in", fill: "both" },
	);
	await fx.wait(260);
	fx.screenFlash("#fff", 300, 0.6);
	fx.shake(ov.firstElementChild, 12, 400);
	fx.burst(
		{ x: innerWidth / 2, y: innerHeight / 2 },
		{
			n: 30,
			colors: ["#ffd76a", "#fff", me.color, op.color],
			speed: [100, 300],
			gravity: 40,
			dur: 900,
		},
	);
	await fx.wait(1300);
	await ov.firstElementChild
		?.animate([{ opacity: 1 }, { opacity: 0 }], {
			duration: fx.ms(260),
			fill: "both",
		})
		.finished.catch(() => undefined);
	ov.innerHTML = "";
};

const coinToss = async () => {
	const ov = overlay();
	const first = g.first === 0;
	ov.innerHTML = `<div class="coin-wrap">
		<div class="coin"><div class="coin-face front">先</div><div class="coin-face backf">後</div></div>
		<p class="coin-text">&nbsp;</p>
	</div>`;
	const coin = ov.querySelector(".coin") as HTMLElement;
	const turns = first ? 1800 : 1980;
	se.coin();
	await coin
		.animate(
			[
				{ transform: "translateY(0) rotateY(0deg)" },
				{ transform: "translateY(-140px) rotateY(900deg)", offset: 0.5 },
				{ transform: `translateY(0) rotateY(${turns}deg)` },
			],
			{
				duration: fx.ms(1100),
				easing: "cubic-bezier(.3,.2,.4,1)",
				fill: "both",
			},
		)
		.finished.catch(() => undefined);
	se.land();
	fx.ring(fx.center(coin), "#ffd76a", 160, 450);
	fx.burst(fx.center(coin), {
		n: 16,
		colors: ["#ffd76a", "#fff"],
		speed: [60, 160],
		gravity: 0,
		dur: 600,
	});
	(ov.querySelector(".coin-text") as HTMLElement).innerHTML = first
		? "あなたが <b>先攻</b>！"
		: "あなたは <b>後攻</b>（手札 +1・テンション 2 から）";
	await fx.wait(1300);
	ov.innerHTML = "";
};

const showMulligan = () => {
	const ov = overlay();
	const swap = new Set<number>();
	let first = true;
	const draw = () => {
		ov.innerHTML = `<div class="modal">
			<h2>${g.first === 0 ? "あなたは 先攻" : "あなたは 後攻"}：はじめの 手札</h2>
			<p>交換したい カードを タップ（1回だけ 引きなおせる）</p>
			<div class="mull">${g.p[0].hand
				.map((h, i) =>
					cardHtml(
						card(h.id),
						h.cost,
						swap.has(i) ? "swap" : "",
						`data-m="${i}"`,
					),
				)
				.join("")}</div>
			<div class="mull-info" id="minfo">カードを タップすると 説明が 出ます</div>
			<button class="big-btn" id="ok">けってい</button>
		</div>`;
		if (first) {
			first = false;
			ov.querySelector(".modal")?.animate(
				[
					{ transform: "scale(.8)", opacity: 0 },
					{ transform: "none", opacity: 1 },
				],
				{ duration: fx.ms(220), easing: "ease-out" },
			);
			ov.querySelectorAll(".mull .card").forEach((c, i) => {
				c.animate(
					[
						{
							transform: "translateY(240px) rotate(20deg) scale(.4)",
							opacity: 0,
						},
						{ transform: "none", opacity: 1 },
					],
					{
						duration: fx.ms(380),
						delay: fx.ms(120 + i * 110),
						easing: "cubic-bezier(.2,.9,.3,1.2)",
						fill: "both",
					},
				);
				setTimeout(se.draw, fx.ms(120 + i * 110));
			});
		}
		ov.querySelectorAll<HTMLElement>("[data-m]").forEach((el) => {
			el.onclick = () => {
				const i = Number(el.dataset.m);
				if (swap.has(i)) swap.delete(i);
				else swap.add(i);
				se.pick();
				draw();
				(ov.querySelector("#minfo") as HTMLElement).innerHTML = describe(
					card(g.p[0].hand[i].id),
				);
			};
		});
		(ov.querySelector("#ok") as HTMLElement).onclick = async () => {
			const my = matchId;
			g.mulligan(0, [...swap]);
			ov.innerHTML = "";
			vg = g;
			render();
			g.start();
			await play(g.events.splice(0));
			if (my !== matchId) return;
			await afterPlayback();
		};
	};
	draw();
};

// ───────── メニュー・おわり ─────────

const showMenu = () => {
	const ov = overlay();
	ov.innerHTML = `<div class="modal">
		<h2>メニュー</h2>
		<button class="big-btn" id="back">つづける</button>
		<button class="btn" id="rules">図鑑・ルール</button>
		<button class="btn" id="mute">${isMuted() ? "🔇 音なし" : "🔊 音あり"}</button>
		<button class="btn" id="quit">こうさんする</button>
	</div>`;
	(ov.querySelector("#back") as HTMLElement).onclick = () => {
		ov.innerHTML = "";
	};
	(ov.querySelector("#rules") as HTMLElement).onclick = () => {
		const box = document.createElement("div");
		box.className = "wiki-over";
		ov.innerHTML = "";
		ov.appendChild(box);
		renderWiki(box, () => {
			ov.innerHTML = "";
		});
	};
	(ov.querySelector("#mute") as HTMLElement).onclick = (e) => {
		setMuted(!isMuted());
		(e.target as HTMLElement).textContent = isMuted()
			? "🔇 音なし"
			: "🔊 音あり";
	};
	(ov.querySelector("#quit") as HTMLElement).onclick = () => {
		// こうさんは 負け（ランクマッチなら 星も へる）
		if (g.winner !== null) return;
		g.winner = 1;
		g.p[0].hp = 0;
		matchId++;
		ov.innerHTML = "";
		void gameOver();
	};
};

/** 星の 列（ふえた 星・へった 星に しるしを つける） */
const resultStars = (res: RankResult): string => {
	const r = res.after;
	if (r.tier >= LEGEND_TIER) return starsHtml(r);
	const n = TIERS[r.tier].stars;
	const same = !res.up && !res.down;
	return `<span class="rk-stars big">${Array.from({ length: n }, (_, k) => {
		const on = k < r.stars;
		const gained = same && res.delta > 0 && on && k >= r.stars - res.delta;
		const lost = same && res.delta < 0 && k === r.stars;
		return `<i class="${on ? "on" : ""}${gained ? " gain" : ""}${lost ? " lost" : ""}" style="--d:${k * 90}ms">★</i>`;
	}).join("")}</span>`;
};

const gameOver = async () => {
	const my = matchId;
	busy = true;
	mode = { m: "idle" };
	vg = g;
	render();
	const w = g.winner;
	const win = w === 0;
	// 記録・ゴールド・ランク
	if (w === 0) prof.win++;
	else if (w === 1) prof.lose++;
	const gold = win ? (ranked ? WIN_GOLD.rank : WIN_GOLD.free) : 0;
	prof.gold += gold;
	const res = ranked && w !== 2 ? applyRank(prof, win) : null;
	saveProf();
	bgm(null);
	// 負けた 側の リーダーが くだける
	for (const s of [0, 1] as Side[]) {
		if (g.p[s].hp > 0) continue;
		const el = elOf({ s, i: -1 });
		if (el) await fx.leaderBreak(el, leaderOf(g.p[s].cls).color);
	}
	if (my !== matchId) return;
	(win ? se.win : se.lose)();
	const ov = overlay();
	const tierUp = !!res?.tierUp;
	const rankBlock = res
		? `<div class="rk-result${res.up ? " up" : ""}${res.down ? " down" : ""}" style="--tc:${TIERS[res.after.tier].color}">
			${emblemHtml(res.after.tier, tierUp ? "pop" : "")}
			<div class="rk-info">
				<b class="rk-name">${rankLabel(res.after)}</b>
				${resultStars(res)}
				<small>${
					res.after.tier >= LEGEND_TIER && res.before.tier >= LEGEND_TIER
						? win
							? "レジェンドで 1勝！"
							: "レジェンドは 星が へらない"
						: res.delta > 0
							? `星 +${res.delta}${res.delta > 1 ? "（連勝ボーナス）" : ""}`
							: res.delta < 0
								? "星 -1"
								: win
									? ""
									: "これ以上 星は へらない"
				}</small>
			</div>
		</div>
		${tierUp ? `<p class="tier-up" style="--tc:${TIERS[res.after.tier].color}">ランクアップ！ ${TIERS[res.after.tier].name}<small>ほうび：${res.reward.gold}G・パック券 ${res.reward.tickets}枚</small></p>` : res.up ? `<p class="tier-up sub">段が 上がった！</p>` : res.down ? `<p class="tier-down">段が 下がった…</p>` : ""}`
		: "";
	ov.innerHTML = `<div class="modal result ${win ? "win" : w === 2 ? "draw" : "lose"}">
		${win ? `<div class="rays"></div>` : ""}
		<h2>${w === 2 ? "ひきわけ" : win ? "しょうり！" : "はいぼく…"}</h2>
		<p>${ranked ? "ランクマッチ" : "フリー対戦"}・${leaderOf(g.p[0].cls).job} vs ${leaderOf(cpuCls).job}（${LEVEL_NAME[level]}）・${Math.ceil(g.turn / 2)}ターン</p>
		${rankBlock}
		${gold ? `<p class="gold-get"><i class="coin-ic"></i>+${gold}G <small>（もちきん ${prof.gold}G）</small></p>` : ""}
		<p class="small">せいせき：${prof.win}勝 ${prof.lose}敗</p>
		<button class="big-btn" id="again">つぎの 対戦</button>
		<button class="btn" id="home">ホームへ</button>
	</div>`;
	const h = ov.querySelector("h2") as HTMLElement;
	h.animate(
		win
			? [
					{ transform: "scale(3)", opacity: 0 },
					{ transform: "scale(.9)", opacity: 1, offset: 0.6 },
					{ transform: "scale(1)" },
				]
			: [
					{ transform: "translateY(-60px)", opacity: 0 },
					{ transform: "none", opacity: 1 },
				],
		{ duration: fx.ms(win ? 420 : 700), easing: "ease-out", fill: "both" },
	);
	if (win) {
		const c = fx.center(h);
		fx.burst(c, {
			n: 40,
			chars: ["★", "✦"],
			colors: ["#ffd76a", "#fff", "#ff9a3c", "#6bff8a"],
			speed: [120, 320],
			gravity: 200,
			dur: 1400,
			size: [6, 12],
		});
		setTimeout(
			() =>
				fx.burst(c, {
					n: 30,
					chars: ["★"],
					colors: ["#ffd76a", "#4ca8ff", "#e0b0ff"],
					speed: [80, 260],
					gravity: 220,
					dur: 1400,
					size: [5, 10],
				}),
			fx.ms(500),
		);
	}
	// 星が ともる・消える 演出
	if (res) {
		setTimeout(() => {
			if (my !== matchId) return;
			const st = ov.querySelector(".rk-result .gain, .rk-result .lost");
			if (st) {
				(res.delta > 0 ? se.coin : se.hit)();
				fx.burst(fx.center(st), {
					n: 14,
					chars: ["★"],
					colors: [TIERS[res.after.tier].color, "#fff"],
					speed: [60, 180],
					gravity: res.delta > 0 ? 0 : 300,
					dur: 700,
				});
			}
			const em = ov.querySelector(".rk-result .emblem");
			if (tierUp && em) {
				se.legend();
				fx.screenFlash(TIERS[res.after.tier].color, 400, 0.5);
				fx.ring(fx.center(em), TIERS[res.after.tier].color, 200, 700);
				fx.burst(fx.center(em), {
					n: 40,
					chars: ["★", "✦"],
					colors: [TIERS[res.after.tier].color, "#fff", "#ffd76a"],
					speed: [100, 320],
					gravity: 120,
					dur: 1400,
				});
			}
		}, fx.ms(900));
	}
	(ov.querySelector("#again") as HTMLElement).onclick = () =>
		void startMatch(ranked);
	(ov.querySelector("#home") as HTMLElement).onclick = showHome;
};

showHome();
