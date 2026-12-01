// 星札デュエル：画面（タイトル・対戦・図鑑）。ルールは engine.ts、CPU は ai.ts。
// 操作は タップ（クリック）だけ：手札 → マス／ねらう 相手、ユニット → 攻撃する 相手。

import "./style.css";
import { isMuted, setMuted, unlockAudio } from "../shared/audio";
import { chooseAction, chooseMulligan, LEVEL_NAME, type Level } from "./ai";
import { DECKS, LEADERS, leaderOf, SKILLS } from "./cards";
import {
	type Action,
	type CardDef,
	type Cls,
	card,
	Game,
	KW_NAME,
	type Kw,
	MAX_TENSION,
	type Ref,
	type Side,
	START_HP,
	type Unit,
} from "./engine";
import { se } from "./sound";
import { cardHtml, cardText, clsColor, esc, typeName } from "./view";
import { renderWiki } from "./wiki";

const app = document.querySelector("#app") as HTMLElement;
const SETTINGS_KEY = "hoshifuda:settings";
const RECORD_KEY = "hoshifuda:record";

interface Settings {
	me: Cls;
	cpu: Cls | "random";
	level: Level;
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
});
const record = loadJson<{ win: number; lose: number }>(RECORD_KEY, {
	win: 0,
	lose: 0,
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

addEventListener("pointerdown", () => unlockAudio(), { once: false });

// ───────── カードの 見た目 ─────────

/** 説明の 1行（情報欄 用） */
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
	return `<b style="color:${clsColor(d)}">${esc(d.name)}</b> <small>${u.atk}/${u.hp}${u.hp < u.maxHp ? `（最大${u.maxHp}）` : ""}${st ? `　${st}` : ""}</small><br>${esc(text || "（効果なし）")}`;
};

// ───────── タイトル ─────────

const showTitle = () => {
	const lv = settings.level;
	app.innerHTML = `
	<div class="title-screen">
		<h1 class="logo"><span>星札</span>デュエル</h1>
		<p class="sub">リーダーを えらんで CPU と 対戦する カードバトル</p>
		<h2>あなたの リーダー</h2>
		<div class="leaders" id="me">
			${LEADERS.map(
				(
					l,
				) => `<button class="leader-pick${l.cls === settings.me ? " on" : ""}" data-cls="${l.cls}" style="--lc:${l.color}">
				<span class="lp-icon">${l.icon}</span><span class="lp-job">${l.job}</span><span class="lp-name">${l.name}</span>
			</button>`,
			).join("")}
		</div>
		<p class="lp-style" id="style"></p>
		<div class="row">
			<label>あいて <select id="cpu">
				<option value="random">おまかせ</option>
				${LEADERS.map((l) => `<option value="${l.cls}"${settings.cpu === l.cls ? " selected" : ""}>${l.job} ${l.name}</option>`).join("")}
			</select></label>
			<label>CPU の つよさ <select id="lv">
				${LEVEL_NAME.map((n, i) => `<option value="${i}"${i === lv ? " selected" : ""}>${n}</option>`).join("")}
			</select></label>
		</div>
		<button class="big-btn" id="start">対戦スタート</button>
		<div class="row">
			<button class="btn" id="wiki">図鑑・ルール</button>
			<button class="btn" id="mute">${isMuted() ? "🔇 音なし" : "🔊 音あり"}</button>
			<a class="btn" href="${import.meta.env.BASE_URL}">ソフト棚へ</a>
		</div>
		<p class="rec">せいせき：${record.win}勝 ${record.lose}敗</p>
	</div>`;
	const style = app.querySelector("#style") as HTMLElement;
	const upd = () => {
		const l = leaderOf(settings.me);
		style.innerHTML = `${esc(l.style)}<br><small>テンションスキル「${esc(SKILLS[l.cls].name)}」：${esc(SKILLS[l.cls].text)}</small>`;
	};
	upd();
	app.querySelectorAll<HTMLButtonElement>(".leader-pick").forEach((b) => {
		b.onclick = () => {
			settings.me = b.dataset.cls as Cls;
			app.querySelectorAll(".leader-pick").forEach((x) => {
				x.classList.toggle("on", x === b);
			});
			upd();
			se.pick();
		};
	});
	(app.querySelector("#cpu") as HTMLSelectElement).onchange = (e) => {
		settings.cpu = (e.target as HTMLSelectElement).value as Cls | "random";
	};
	(app.querySelector("#lv") as HTMLSelectElement).onchange = (e) => {
		settings.level = Number((e.target as HTMLSelectElement).value) as Level;
	};
	(app.querySelector("#start") as HTMLElement).onclick = () => {
		saveJson(SETTINGS_KEY, settings);
		startMatch();
	};
	(app.querySelector("#wiki") as HTMLElement).onclick = () =>
		renderWiki(app, showTitle);
	(app.querySelector("#mute") as HTMLElement).onclick = (e) => {
		setMuted(!isMuted());
		(e.target as HTMLElement).textContent = isMuted()
			? "🔇 音なし"
			: "🔊 音あり";
	};
};

// ───────── 対戦 ─────────

type Mode =
	| { m: "idle" }
	| { m: "hand"; h: number }
	| { m: "place"; h: number; slot: number }
	| { m: "attack"; from: number }
	| { m: "skill" };

let g: Game;
let level: Level = 1;
let mode: Mode = { m: "idle" };
let busy = false;
let info = "";
let cpuCls: Cls = "mg";
/** 対戦ごとに ふえる 番号（こうさん・やりなおしの あと、前の 対戦の CPU が 動かないように） */
let matchId = 0;

const sameRef = (a: Ref, b: Ref) => a.s === b.s && a.i === b.i;

const startMatch = () => {
	matchId++;
	cpuCls =
		settings.cpu === "random"
			? LEADERS[Math.floor(Math.random() * LEADERS.length)].cls
			: settings.cpu;
	level = settings.level;
	g = new Game(
		settings.me,
		DECKS[settings.me],
		cpuCls,
		DECKS[cpuCls],
		(Math.random() * 2 ** 32) >>> 0,
	);
	g.setup();
	g.mulligan(1, chooseMulligan(g, 1));
	mode = { m: "idle" };
	busy = true;
	info = "";
	app.innerHTML = `<div class="board" id="board"></div><div id="overlay"></div>`;
	render();
	showMulligan();
};

/** いまの モードで ねらえる 相手（マスの 空き 含む） */
const currentTargets = (): { refs: Ref[]; slots: number[] } => {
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

const playable = (h: number): boolean => {
	if (g.cur !== 0 || busy) return false;
	return g
		.legal()
		.some(
			(a) =>
				a.t === "play" &&
				g.p[0].hand[a.h]?.id === g.p[0].hand[h].id &&
				g.p[0].hand[a.h]?.cost === g.p[0].hand[h].cost,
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
		return `<div class="slot${slotTgt ? " slot-tgt" : ""}${tgt ? " tgt" : ""}" ${ref}></div>`;
	const d = card(u.id);
	const has = (k: Kw) => !u.silenced && u.kw.includes(k);
	const cls = [
		"slot",
		"unit",
		has("taunt") && i < 3 ? "taunt" : "",
		has("taunt") && i >= 3 ? "taunt-off" : "",
		has("shield") ? "shielded" : "",
		has("stealth") ? "stealth" : "",
		u.frozen ? "frozen" : "",
		u.silenced ? "silenced" : "",
		g.blocked(s, i) ? "blocked" : "",
		s === 0 && g.cur === 0 && !busy && g.canUnitAttack(0, i) ? "ready" : "",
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
	return `<div class="${cls}" ${ref} style="--cc:${clsColor(d)}">
		<span class="u-icon">${d.icon}</span>
		<span class="u-name">${esc(d.name)}</span>
		<span class="u-marks">${marks}</span>
		<span class="u-atk">${u.atk}</span>
		<span class="u-hp${u.hp < u.maxHp ? " hurt" : ""}">${u.hp}</span>
	</div>`;
};

const barHtml = (s: Side, tgt: boolean): string => {
	const p = g.p[s];
	const l = leaderOf(p.cls);
	const atk = g.leaderAtk(s);
	const ready = s === 0 && g.cur === 0 && !busy && g.canLeaderAttack(0);
	const sel = s === 0 && mode.m === "attack" && mode.from === -1;
	const gems = Array.from(
		{ length: Math.max(p.maxMana, 1) },
		(_, k) => `<i class="${k < p.mana ? "on" : ""}"></i>`,
	).join("");
	const tens = Array.from(
		{ length: MAX_TENSION },
		(_, k) => `<i class="${k < p.tension ? "on" : ""}"></i>`,
	).join("");
	const wall = g.wall(s)
		? `<span class="wall-badge" title="ウォール：リーダーは 攻撃されない">🧱</span>`
		: "";
	const leader = `<div class="leader${tgt ? " tgt" : ""}${ready ? " ready" : ""}${sel ? " sel" : ""}" data-s="${s}" data-i="-1" style="--lc:${l.color}">
		<span class="l-icon">${l.icon}</span>
		<span class="l-hp${p.hp <= 10 ? " low" : ""}">${p.hp}</span>
		${atk > 0 ? `<span class="l-atk">${atk}</span>` : ""}
		${p.weapon ? `<span class="l-weapon" title="${esc(card(p.weapon.id).name)}">${card(p.weapon.id).icon}${p.weapon.dur}</span>` : ""}
	</div>`;
	const info = `<div class="stats">
		<div class="who">${s === 0 ? "あなた" : "CPU"}　${l.job} ${l.name} ${wall}</div>
		<div class="mana"><span>MP ${p.mana}/${p.maxMana}</span>${gems}</div>
		<div class="tension"><span>テンション</span>${tens}</div>
		<div class="counts">手札 ${p.hand.length}　山札 ${p.deck.length}</div>
	</div>`;
	let btns = "";
	if (s === 0) {
		const myTurn = g.cur === 0 && !busy;
		const full = p.tension >= MAX_TENSION;
		const tOk = myTurn && !p.tensionUsed && (full || p.mana >= 1);
		btns = `<div class="btns">
			<button class="t-btn${full ? " full" : ""}${mode.m === "skill" ? " sel" : ""}" id="tension" ${tOk ? "" : "disabled"}>
				${full ? `スキル<br><small>${esc(SKILLS[p.cls].name)}</small>` : "テンション<br><small>1MP</small>"}
			</button>
			<button class="end-btn" id="end" ${myTurn ? "" : "disabled"}>ターン<br>終了</button>
		</div>`;
	}
	return `<div class="bar bar-${s}">${leader}${info}${btns}</div>`;
};

const render = () => {
	const board = document.querySelector("#board");
	if (!board) return;
	const { refs, slots } = currentTargets();
	const isT = (s: Side, i: number) => refs.some((r) => r.s === s && r.i === i);
	const row = (s: Side, idx: number[]) =>
		`<div class="row-${idx[0] < 3 ? "front" : "back"}">${idx
			.map((i) =>
				unitHtml(
					s,
					i,
					g.p[s].field[i],
					isT(s, i),
					s === 0 && slots.includes(i),
				),
			)
			.join("")}</div>`;
	const me = g.p[0];
	const hand = me.hand
		.map((h, i) => {
			const sel = (mode.m === "hand" || mode.m === "place") && mode.h === i;
			return cardHtml(
				card(h.id),
				h.cost,
				`${playable(i) ? "can" : ""}${sel ? " sel" : ""}`,
				`data-h="${i}"`,
			);
		})
		.join("");
	const cpuHand = Array.from(
		{ length: g.p[1].hand.length },
		() => `<i></i>`,
	).join("");
	let infoHtml = info;
	let infoBtns = "";
	if (mode.m !== "idle")
		infoBtns += `<button class="mini" id="cancel">やめる</button>`;
	if (mode.m === "hand") {
		const h = me.hand[mode.h];
		const d = card(h.id);
		infoHtml = describe(d, h.cost);
		if (playable(mode.h) && d.type !== "unit" && !d.target)
			infoBtns += `<button class="mini go" id="use">つかう</button>`;
	}
	if (mode.m === "place")
		infoHtml = `${esc(card(me.hand[mode.h].id).name)}：ねらう 相手を えらんでね`;
	if (mode.m === "attack")
		infoHtml = "攻撃する 相手を えらんでね（光っている ところ）";
	if (mode.m === "skill")
		infoHtml = `「${esc(SKILLS[me.cls].name)}」：ねらう 相手を えらんでね`;
	board.innerHTML = `
		<div class="top">
			<button class="mini" id="menu">≡</button>
			<div class="cpu-hand">${cpuHand}</div>
			<div class="turn-no">ターン ${Math.ceil(g.turn / 2)}</div>
		</div>
		${barHtml(1, isT(1, -1))}
		<div class="field field-1">${row(1, [3, 4, 5])}${row(1, [0, 1, 2])}</div>
		<div class="info"><div class="info-text">${infoHtml}</div><div class="info-btns">${infoBtns}</div></div>
		<div class="field field-0">${row(0, [0, 1, 2])}${row(0, [3, 4, 5])}</div>
		${barHtml(0, isT(0, -1))}
		<div class="hand${me.hand.length > 6 ? " many" : ""}">${hand}</div>`;
	bind();
};

const bind = () => {
	const board = document.querySelector("#board") as HTMLElement;
	board.querySelectorAll<HTMLElement>("[data-h]").forEach((el) => {
		el.onclick = () => onHand(Number(el.dataset.h));
	});
	board.querySelectorAll<HTMLElement>("[data-s]").forEach((el) => {
		el.onclick = () =>
			onRef({ s: Number(el.dataset.s) as Side, i: Number(el.dataset.i) });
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
};

const onHand = (h: number) => {
	if (g.cur !== 0 || busy) return;
	se.pick();
	if (mode.m === "hand" && mode.h === h) {
		const d = card(g.p[0].hand[h].id);
		if (playable(h) && d.type !== "unit" && !d.target)
			return void act({ t: "play", h });
	}
	mode = { m: "hand", h };
	render();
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
	// 自分の ユニット／リーダーで 攻撃を はじめる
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
	const u = g.unitAt(r);
	if (u) info = describeUnit(u);
	else if (r.i < 0) {
		const p = g.p[r.s];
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
	if (busy) return;
	mode = { m: "idle" };
	info = "";
	const before = g.p[0].hand[a.t === "play" ? a.h : -1];
	g.apply(a);
	if (a.t === "play" && before) info = describe(card(before.id), before.cost);
	await flush();
	if (g.winner !== null) return gameOver();
	if (g.cur === 1) await cpuTurn();
};

/** たまった 出来事を 画面に（数字が とぶ・音） */
const flush = async (fromCpu = false) => {
	const evs = g.events.splice(0);
	render();
	let delay = 0;
	for (const e of evs) {
		switch (e.k) {
			case "play": {
				const d = card(e.id);
				(d.type === "spell" ? se.spell : se.play)();
				break;
			}
			case "dmg":
				float(e.ref, `-${e.n}`, "dmg", delay);
				(e.n >= 5 ? se.big : se.hit)();
				delay += 60;
				break;
			case "heal":
				float(e.ref, `+${e.n}`, "heal", delay);
				se.heal();
				delay += 60;
				break;
			case "shield":
				float(e.ref, "バリア", "shield", delay);
				se.shield();
				break;
			case "die":
				float(e.ref, "💥", "die", delay);
				se.die();
				break;
			case "skill":
				se.skill();
				banner(
					`${e.side === 0 ? "" : "CPU："}${SKILLS[g.p[e.side].cls].name}！`,
				);
				break;
			case "fortune":
				se.fortune();
				toast(`占い… ${e.which === 0 ? "上" : "下"}の 効果！`);
				break;
			case "burn":
				toast(`手札が いっぱい！ ${card(e.id).name} が 燃えた`);
				break;
			case "attack":
				break;
		}
	}
	if (evs.some((e) => e.k === "dmg" || e.k === "die"))
		await sleep(fromCpu ? 250 : 120);
};

const elOf = (r: Ref): HTMLElement | null =>
	document.querySelector(`#board [data-s="${r.s}"][data-i="${r.i}"]`);

const float = (r: Ref, text: string, cls: string, delay: number) => {
	const el = elOf(r);
	if (!el) return;
	const rect = el.getBoundingClientRect();
	const f = document.createElement("div");
	f.className = `float ${cls}`;
	f.textContent = text;
	f.style.left = `${rect.left + rect.width / 2}px`;
	f.style.top = `${rect.top + rect.height / 2}px`;
	f.style.animationDelay = `${delay}ms`;
	document.body.appendChild(f);
	setTimeout(() => f.remove(), 1100 + delay);
	el.classList.add(cls === "dmg" ? "shake" : "flash");
};

const toast = (text: string) => {
	const t = document.createElement("div");
	t.className = "toast";
	t.textContent = text;
	document.body.appendChild(t);
	setTimeout(() => t.remove(), 1600);
};

const banner = (text: string) => {
	const t = document.createElement("div");
	t.className = "banner";
	t.textContent = text;
	document.body.appendChild(t);
	setTimeout(() => t.remove(), 1300);
};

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
	banner("CPU の ターン");
	render();
	await sleep(700);
	let guard = 0;
	while (g.cur === 1 && g.winner === null && guard++ < 80) {
		const a = chooseAction(g, level);
		info = describeCpuAction(a);
		render();
		// ねらう ところを 見せる
		if (a.t === "attack") {
			elOf({ s: 1, i: a.from })?.classList.add("sel");
			elOf(a.to)?.classList.add("aimed");
		} else if (a.t === "play" && a.target)
			elOf(a.target)?.classList.add("aimed");
		else if (a.t === "tension" && a.target)
			elOf(a.target)?.classList.add("aimed");
		if (a.t === "tension") se.tension();
		await sleep(a.t === "play" ? 1000 : a.t === "end" ? 400 : 700);
		if (my !== matchId) return;
		g.apply(a);
		await flush(true);
		await sleep(250);
	}
	if (my !== matchId) return;
	// 念のため：手が 多すぎたら ターンを 終える
	if (g.cur === 1 && g.winner === null) {
		g.apply({ t: "end" });
		await flush(true);
	}
	info = "";
	busy = false;
	if (g.winner !== null) return gameOver();
	se.turn();
	banner("あなたの ターン");
	render();
};

const showMulligan = () => {
	const ov = document.querySelector("#overlay") as HTMLElement;
	const swap = new Set<number>();
	const first = g.first === 0;
	const draw = () => {
		ov.innerHTML = `<div class="modal">
			<h2>${first ? "あなたは 先攻" : "あなたは 後攻（手札 +1・テンション 2 から）"}</h2>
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
			g.mulligan(0, [...swap]);
			ov.innerHTML = "";
			g.start();
			busy = false;
			await flush();
			if (g.cur === 1) await cpuTurn();
			else {
				se.turn();
				banner("あなたの ターン");
			}
		};
	};
	draw();
};

const showMenu = () => {
	const ov = document.querySelector("#overlay") as HTMLElement;
	ov.innerHTML = `<div class="modal">
		<h2>メニュー</h2>
		<button class="big-btn" id="back">つづける</button>
		<button class="btn" id="rules">図鑑・ルール</button>
		<button class="btn" id="mute">${isMuted() ? "🔇 音なし" : "🔊 音あり"}</button>
		<button class="btn" id="quit">こうさんして タイトルへ</button>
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
		if (g.winner === null) {
			record.lose++;
			saveJson(RECORD_KEY, record);
		}
		g.winner = 1;
		matchId++;
		busy = false;
		showTitle();
	};
};

const gameOver = () => {
	busy = true;
	const w = g.winner;
	const win = w === 0;
	if (w === 0) record.win++;
	else if (w === 1) record.lose++;
	saveJson(RECORD_KEY, record);
	(win ? se.win : se.lose)();
	render();
	const ov = document.querySelector("#overlay") as HTMLElement;
	ov.innerHTML = `<div class="modal result ${win ? "win" : "lose"}">
		<h2>${w === 2 ? "ひきわけ" : win ? "しょうり！" : "はいぼく…"}</h2>
		<p>${leaderOf(g.p[0].cls).job} vs ${leaderOf(cpuCls).job}（${LEVEL_NAME[level]}）・${Math.ceil(g.turn / 2)}ターン</p>
		<p>せいせき：${record.win}勝 ${record.lose}敗</p>
		<button class="big-btn" id="again">もう一度</button>
		<button class="btn" id="title">タイトルへ</button>
	</div>`;
	(ov.querySelector("#again") as HTMLElement).onclick = startMatch;
	(ov.querySelector("#title") as HTMLElement).onclick = showTitle;
};

showTitle();
