// Areno の入口のページ：アカウント（この端末だけ）・スキン・ランキング・クランと、本編の開始。

import "./style.css";
import {
	drawSurvivor,
	ITEM_NAME,
	type Item,
	icon,
	RECIPES,
	type RunResult,
	SKINS,
	startRun,
} from "./game";

interface Profile {
	caps: number;
	xp: number;
	best: number;
	skin: string;
	owned: string[];
	clan: string;
}

interface Row {
	name: string;
	clan: string;
	score: number;
	days: number;
	kills: number;
}

interface Save {
	profiles: Record<string, Profile>;
	current: string | null;
	board: Row[];
}

const RANKS: [number, string][] = [
	[0, "Drifter"],
	[500, "Scavenger"],
	[2000, "Survivor"],
	[6000, "Warden"],
	[15000, "Wasteland Legend"],
];

const KEY = "areno";

const load = (): Save => {
	try {
		const s = JSON.parse(localStorage.getItem(KEY) ?? "") as Save;
		if (s?.profiles && Array.isArray(s.board)) return s;
	} catch {}
	return { profiles: {}, current: null, board: [] };
};

const save = load();
const store = (): void => {
	try {
		localStorage.setItem(KEY, JSON.stringify(save));
	} catch {}
};

const byId = <T extends HTMLElement>(id: string): T => {
	const e = document.getElementById(id);
	if (!e) throw new Error(`#${id} がありません`);
	return e as T;
};

const me = (): Profile | null =>
	save.current ? (save.profiles[save.current] ?? null) : null;

const rankOf = (xp: number): string => {
	let r = "Drifter";
	for (const [need, name] of RANKS) if (xp >= need) r = name;
	return r;
};

const tagged = (name: string, clan: string): string =>
	clan ? `[${clan}] ${name}` : name;

const row = (cells: (string | number)[], head = false): HTMLTableRowElement => {
	const tr = document.createElement("tr");
	for (const v of cells) {
		const td = document.createElement(head ? "th" : "td");
		td.textContent = String(v);
		tr.appendChild(td);
	}
	return tr;
};

// ───────── アカウント ─────────

let tab: "login" | "signup" = "login";

const renderAccount = (): void => {
	const p = me();
	byId("acct-in").hidden = !p;
	byId("acct-out").hidden = !!p;
	byId("who").textContent =
		p && save.current ? tagged(save.current, p.clan) : "Guest";
	if (!p || !save.current) return;
	byId("a-name").textContent = tagged(save.current, p.clan);
	byId("a-rank").textContent = rankOf(p.xp);
	byId("a-caps").textContent = String(p.caps);
	byId("a-xp").textContent = String(p.xp);
	byId("a-best").textContent = String(p.best);
	const next = RANKS.find(([need]) => need > p.xp);
	byId("a-next").textContent = next
		? `${next[0] - p.xp} xp to ${next[1]}`
		: "Top rank reached";
};

const setTab = (t: "login" | "signup"): void => {
	tab = t;
	for (const b of document.querySelectorAll<HTMLButtonElement>(".tabs button"))
		b.classList.toggle("on", b.dataset.tab === t);
	byId("acct-go").textContent = t === "login" ? "Login" : "Sign up";
	byId("acct-msg").textContent =
		"Survivors are saved in this browser only. No password, no server.";
};

for (const b of document.querySelectorAll<HTMLButtonElement>(".tabs button"))
	b.addEventListener("click", () =>
		setTab(b.dataset.tab === "signup" ? "signup" : "login"),
	);

byId("acct-form").addEventListener("submit", (e) => {
	e.preventDefault();
	const input = byId<HTMLInputElement>("acct-name");
	const name = input.value.trim();
	if (!name) return;
	const has = Object.hasOwn(save.profiles, name);
	if (tab === "login" && !has) {
		byId("acct-msg").textContent =
			`No survivor called ${name} in this browser. Sign up instead.`;
		return;
	}
	if (tab === "signup") {
		if (has) {
			byId("acct-msg").textContent = `${name} already exists. Use Login.`;
			return;
		}
		save.profiles[name] = {
			caps: 0,
			xp: 0,
			best: 0,
			skin: "drifter",
			owned: ["drifter"],
			clan: "",
		};
	}
	save.current = name;
	input.value = "";
	store();
	refresh();
});

byId("logout").addEventListener("click", () => {
	save.current = null;
	store();
	setTab("login");
	refresh();
});

// ───────── スキン ─────────

const renderSkins = (): void => {
	const box = byId("skins");
	box.textContent = "";
	const p = me();
	for (const s of SKINS) {
		const card = document.createElement("div");
		card.className = "skin";
		const cv = document.createElement("canvas");
		cv.width = cv.height = 128;
		const x = cv.getContext("2d");
		if (x) {
			x.scale(2, 2);
			drawSurvivor(x, 28, 32, -0.3, s, 0, "spear");
		}
		const name = document.createElement("b");
		name.textContent = s.name;
		const price = document.createElement("span");
		price.className = "badge";
		price.innerHTML = s.cost ? `${icon("cap")}${s.cost}` : "Free";
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "btn small";
		const owned = s.cost === 0 || !!p?.owned.includes(s.id);
		const worn = (p?.skin ?? "drifter") === s.id;
		if (worn) {
			btn.textContent = "Equipped";
			btn.disabled = true;
			card.classList.add("on");
		} else if (owned) {
			btn.textContent = "Equip";
			btn.classList.add("alt");
			btn.disabled = !p;
		} else {
			btn.textContent = p ? "Buy" : "Login to buy";
			btn.disabled = !p || p.caps < s.cost;
		}
		btn.addEventListener("click", () => {
			if (!p) return;
			if (!owned) {
				if (p.caps < s.cost) return;
				p.caps -= s.cost;
				p.owned.push(s.id);
			}
			p.skin = s.id;
			store();
			refresh();
		});
		card.append(cv, name, price, btn);
		box.appendChild(card);
	}
};

// ───────── 表 ─────────

const renderTables = (): void => {
	const rec = byId("recipes");
	rec.textContent = "";
	rec.appendChild(row(["Item", "Cost", "What it does"], true));
	for (const r of RECIPES) {
		const cost = (Object.entries(r.cost) as [Item, number][])
			.map(([k, n]) => `${n} ${ITEM_NAME[k].toLowerCase()}`)
			.join(" + ");
		const tr = row(["", cost, r.note]);
		const first = tr.firstElementChild;
		if (first) {
			first.innerHTML = icon(r.id);
			first.append(ITEM_NAME[r.id]);
		}
		rec.appendChild(tr);
	}

	const p = me();
	const ranks = byId("ranks");
	ranks.textContent = "";
	ranks.appendChild(row(["Rank", "Total xp"], true));
	const mine = p ? rankOf(p.xp) : "";
	for (const [need, name] of RANKS) {
		const tr = row([name, need]);
		tr.classList.toggle("me", name === mine);
		ranks.appendChild(tr);
	}

	const board = byId("board-table");
	board.textContent = "";
	board.appendChild(row(["#", "Survivor", "Score", "Day", "Ghouls"], true));
	if (!save.board.length) {
		const tr = row(["No runs yet. Be the first name on the wall."]);
		(tr.firstElementChild as HTMLTableCellElement).colSpan = 5;
		tr.className = "empty";
		board.appendChild(tr);
	}
	save.board.forEach((r, i) => {
		const tr = row([i + 1, tagged(r.name, r.clan), r.score, r.days, r.kills]);
		tr.classList.toggle("me", r.name === save.current);
		board.appendChild(tr);
	});

	const clans = new Map<string, { n: number; xp: number }>();
	for (const q of Object.values(save.profiles)) {
		if (!q.clan) continue;
		const c = clans.get(q.clan) ?? { n: 0, xp: 0 };
		c.n++;
		c.xp += q.xp;
		clans.set(q.clan, c);
	}
	const ct = byId("clan-table");
	ct.textContent = "";
	ct.appendChild(row(["Clan", "Survivors", "Clan xp"], true));
	if (!clans.size) {
		const tr = row(["No clans yet. Log in and pick a tag to found one."]);
		(tr.firstElementChild as HTMLTableCellElement).colSpan = 3;
		tr.className = "empty";
		ct.appendChild(tr);
	}
	for (const [tag, c] of [...clans].sort((a, b) => b[1].xp - a[1].xp)) {
		const tr = row([`[${tag}]`, c.n, c.xp]);
		tr.classList.toggle("me", tag === p?.clan);
		ct.appendChild(tr);
	}
};

byId("clan-form").addEventListener("submit", (e) => {
	e.preventDefault();
	const p = me();
	const input = byId<HTMLInputElement>("clan-tag");
	if (!p) {
		location.hash = "#account";
		return;
	}
	p.clan = input.value.trim().toUpperCase();
	input.value = "";
	store();
	refresh();
});

byId("clan-leave").addEventListener("click", () => {
	const p = me();
	if (!p) return;
	p.clan = "";
	store();
	refresh();
});

const refresh = (): void => {
	renderAccount();
	renderSkins();
	renderTables();
};

// ───────── 本編 ─────────

const play = (): void => {
	const p = me();
	byId("site").hidden = true;
	byId("game").hidden = false;
	byId("over").hidden = true;
	document.body.classList.add("playing");
	startRun({
		name: p && save.current ? tagged(save.current, p.clan) : "Guest",
		skin: p?.skin ?? "drifter",
		onEnd,
	});
};

const onEnd = (r: RunResult): void => {
	const p = me();
	let note =
		"Playing as a guest: nothing was saved. Sign up to keep caps and xp.";
	if (p && save.current) {
		const before = rankOf(p.xp);
		p.caps += r.caps;
		p.xp += r.score;
		p.best = Math.max(p.best, r.score);
		const after = rankOf(p.xp);
		note =
			after !== before
				? `Rank up: ${after}. ${r.caps} caps banked.`
				: `${r.caps} caps banked, ${r.score} xp earned.`;
		save.board.push({
			name: save.current,
			clan: p.clan,
			score: r.score,
			days: r.days,
			kills: r.kills,
		});
		save.board.sort((a, b) => b.score - a.score);
		save.board.length = Math.min(save.board.length, 10);
		store();
	}
	byId("o-cause").textContent = r.cause;
	byId("o-score").textContent = String(r.score);
	byId("o-days").textContent = String(r.days);
	byId("o-kills").textContent = String(r.kills);
	byId("o-caps").textContent = String(r.caps);
	byId("o-karma").textContent = String(r.karma);
	byId("o-note").textContent = note;
	byId("over").hidden = false;
};

byId("play").addEventListener("click", play);
byId("again").addEventListener("click", play);
byId("menu").addEventListener("click", () => {
	byId("game").hidden = true;
	byId("site").hidden = false;
	document.body.classList.remove("playing");
	refresh();
});

refresh();
