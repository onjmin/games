// デッキ編成：リーダーごとに30枚。持っている枚数まで（レジェンドレアは1枚・ほかは2枚まで）入れられる。
// 変えるたびに保存する（30枚そろっていないデッキは、対戦のときおまかせでつくりなおす）。

import { artImg, leaderUrl } from "./art";
import { LEADERS } from "./cards";
import { type CardDef, type Cls, card } from "./engine";
import {
	autoBuild,
	collectible,
	DECK_SIZE,
	deckProblem,
	maxCopies,
	owned,
	type Profile,
	playDeck,
	RARITY_NAME,
	room,
	sortCards,
} from "./save";
import { se } from "./sound";
import {
	bigCardHtml,
	bindSort,
	cardHtml,
	cardText,
	clsColor,
	compareCards,
	esc,
	sortBarHtml,
} from "./view";

const COSTS = ["全", "0", "1", "2", "3", "4", "5", "6", "7+"];

export const renderDeck = (
	app: HTMLElement,
	prof: Profile,
	save: () => void,
	back: () => void,
	start: Cls = "sw",
): void => {
	let cls: Cls = start;
	let deck: string[] = [];
	let cost = 0;
	let onlyOwned = false;
	let info = "";
	// NEWのしるしはこの画面で1回見せたら消す
	const fresh = new Set(prof.fresh);
	prof.fresh = [];
	save();

	const all = collectible();
	const pool = () =>
		all
			.filter((d) => d.cls === cls || d.cls === "neutral")
			.filter((d) => {
				if (cost === 0) return true;
				const c = Number.parseInt(COSTS[cost], 10);
				return cost === COSTS.length - 1 ? d.cost >= 7 : d.cost === c;
			})
			.filter((d) => !onlyOwned || owned(prof, d.id) > 0)
			.sort(
				(a, b) =>
					(a.cls === "neutral" ? 1 : 0) - (b.cls === "neutral" ? 1 : 0) ||
					compareCards(a, b),
			);

	const load = () => {
		const d = prof.decks[cls];
		deck = d ? [...d] : [...playDeck(prof, cls)];
		info = "";
	};

	const commit = () => {
		deck = sortCards(deck);
		prof.decks[cls] = [...deck];
		save();
	};

	const progress = () =>
		`所持 ${all.filter((d) => owned(prof, d.id) > 0).length}/${all.length}種`;

	const cellHtml = (d: CardDef) => {
		const own = owned(prof, d.id);
		return `<div class="dk-cell${own ? "" : " lack"}" data-id="${d.id}">
			${cardHtml(d)}
			<span class="cell-own">×${own}</span>
			<span class="cell-in"></span>
			${fresh.has(d.id) ? `<span class="oc-new">NEW</span>` : ""}
		</div>`;
	};

	const draw = () => {
		app.innerHTML = `<div class="deck-ed">
			<header class="dk-top">
				<button class="mini" id="back">◀ ホーム</button>
				<span class="dk-title">デッキ</span>
				<button class="mini" id="auto">おまかせ</button>
				<button class="mini" id="clear">空にする</button>
			</header>
			<p class="dk-prog">${progress()}</p>
			<div class="dk-leaders">${LEADERS.map(
				(l) =>
					`<button class="dl${l.cls === cls ? " on" : ""}" data-cls="${l.cls}" style="--lc:${l.color}"><img src="${leaderUrl(l.cls)}" alt="" draggable="false"><span>${l.job}</span></button>`,
			).join("")}</div>
			<div class="dk-sum">
				<div class="dk-count"></div>
				<div class="curve"></div>
				<p class="dk-warn"></p>
			</div>
			<div class="dk-filter">
				${COSTS.map((c, i) => `<button class="cf${i === cost ? " on" : ""}" data-c="${i}">${c}</button>`).join("")}
				<label class="own"><input type="checkbox" id="own"${onlyOwned ? " checked" : ""}>持っているものだけ</label>
			</div>
			<div class="dk-sort">${sortBarHtml()}</div>
			<div class="dk-grid">${pool().map(cellHtml).join("")}</div>
			<div class="dk-info"></div>
			<div class="dk-list"></div>
		</div><div id="overlay"></div>`;
		const q = (s: string) => app.querySelector(s) as HTMLElement;
		q("#back").onclick = back;
		q("#auto").onclick = () => {
			deck = autoBuild(prof.coll, cls);
			se.buff();
			commit();
			paint();
		};
		q("#clear").onclick = () => {
			deck = [];
			se.pick();
			commit();
			paint();
		};
		for (const b of app.querySelectorAll<HTMLElement>(".dl"))
			b.onclick = () => {
				if (b.dataset.cls === cls) return;
				cls = b.dataset.cls as Cls;
				se.pick();
				load();
				draw();
			};
		for (const b of app.querySelectorAll<HTMLElement>(".cf"))
			b.onclick = () => {
				cost = Number(b.dataset.c);
				se.pick();
				draw();
			};
		(q("#own") as HTMLInputElement).onchange = (e) => {
			onlyOwned = (e.target as HTMLInputElement).checked;
			draw();
		};
		for (const el of app.querySelectorAll<HTMLElement>(".dk-cell"))
			el.onclick = () => add(el);
		bindSort(app, () => {
			se.pick();
			draw();
		});
		paint();
	};

	const add = (el: HTMLElement) => {
		const id = el.dataset.id as string;
		const d = card(id);
		info = id;
		if (deck.length >= DECK_SIZE) {
			ng(el, `デッキは${DECK_SIZE}枚まで`);
			return;
		}
		if (room(prof, deck, id) <= 0) {
			ng(
				el,
				owned(prof, id) === 0
					? "まだ持っていないカード"
					: `${esc(d.name)}はもう入れられない（${d.legend ? "レジェンドレアは1枚" : "2枚"}まで）`,
			);
			return;
		}
		deck.push(id);
		se.play();
		commit();
		paint();
		const chip = app.querySelector(
			`.dchip[data-id="${id}"]`,
		) as HTMLElement | null;
		const list = app.querySelector(".dk-list") as HTMLElement;
		if (chip)
			list.scrollLeft =
				chip.offsetLeft - list.clientWidth / 2 + chip.offsetWidth / 2;
		chip?.animate(
			[
				{ transform: "scale(1.3)", filter: "brightness(2)" },
				{ transform: "none" },
			],
			{ duration: 260 },
		);
		el.animate([{ transform: "scale(.9)" }, { transform: "none" }], {
			duration: 160,
		});
	};

	const remove = (id: string) => {
		const k = deck.lastIndexOf(id);
		if (k < 0) return;
		deck.splice(k, 1);
		info = id;
		se.pick();
		commit();
		paint();
	};

	const ng = (el: HTMLElement, msg: string) => {
		se.ng();
		el.animate(
			[
				{ transform: "translateX(-4px)" },
				{ transform: "translateX(4px)" },
				{ transform: "none" },
			],
			{ duration: 160 },
		);
		paint(msg);
	};

	/** 数・グラフ・リストだけかきかえる（一覧のスクロールはそのまま） */
	const paint = (msg = "") => {
		const q = (s: string) => app.querySelector(s) as HTMLElement;
		const prob = deckProblem(prof, cls, deck);
		const cnt = q(".dk-count");
		cnt.className = `dk-count${deck.length === DECK_SIZE ? " ok" : ""}`;
		cnt.innerHTML = `<b>${deck.length}</b>/${DECK_SIZE}`;
		// マナカーブ
		const curve = Array.from(
			{ length: 8 },
			(_, c) => deck.filter((id) => Math.min(7, card(id).cost) === c).length,
		);
		const top = Math.max(4, ...curve);
		q(".curve").innerHTML = curve
			.map(
				(n, c) =>
					`<span class="cv"><i style="--h:${(n / top).toFixed(2)}"></i><b>${n || ""}</b><small>${c === 7 ? "7+" : c}</small></span>`,
			)
			.join("");
		q(".dk-warn").textContent =
			deck.length === DECK_SIZE
				? prob
					? prob
					: "このデッキで対戦する"
				: `${DECK_SIZE}枚になるまでは、おまかせデッキで対戦する`;
		q(".dk-warn").classList.toggle("good", !prob);
		// 一覧の数
		for (const el of app.querySelectorAll<HTMLElement>(".dk-cell")) {
			const id = el.dataset.id as string;
			const n = deck.filter((x) => x === id).length;
			const inEl = el.querySelector(".cell-in") as HTMLElement;
			inEl.textContent = n ? `${n}` : "";
			el.classList.toggle("in", n > 0);
			el.classList.toggle(
				"full",
				n > 0 && n >= Math.min(maxCopies(card(id)), owned(prof, id)),
			);
		}
		// デッキの中身
		const ids = [...new Set(deck)];
		q(".dk-list").innerHTML = ids.length
			? ids
					.map((id) => {
						const d = card(id);
						const n = deck.filter((x) => x === id).length;
						return `<button class="dchip r-${d.rarity ?? "N"}" data-id="${id}" style="--cc:${clsColor(d)}"><span class="dc-cost">${d.cost}</span>${artImg(id, "dc-img")}<span class="dc-name">${esc(d.name)}</span>${n > 1 ? `<b>×${n}</b>` : ""}</button>`;
					})
					.join("")
			: `<p class="dk-empty">カードをタッチして追加</p>`;
		for (const b of app.querySelectorAll<HTMLElement>(".dchip"))
			b.onclick = () => remove(b.dataset.id as string);
		// 説明
		const inf = q(".dk-info");
		if (msg) inf.innerHTML = `<span class="dk-msg">${msg}</span>`;
		else if (info) {
			const d = card(info);
			inf.innerHTML = `<button class="mini" id="zoom">🔍</button><span><b style="color:${clsColor(d)}">${esc(d.name)}</b> <small>${d.cost}MP・<b class="rt rt-${d.rarity ?? "N"}">${RARITY_NAME[d.rarity ?? "N"]}</b>${d.type === "unit" ? `・${d.atk}/${d.hp}` : d.type === "weapon" ? `・攻撃${d.atk}・${d.dur}回` : ""}</small><br>${esc(cardText(d) || "（効果なし）")}</span>`;
			(inf.querySelector("#zoom") as HTMLElement).onclick = () => zoom(info);
		} else
			inf.innerHTML = `<span class="dk-msg">カードをタッチで追加、下のリストをタッチで外す</span>`;
	};

	const zoom = (id: string) => {
		const ov = app.querySelector("#overlay") as HTMLElement;
		ov.innerHTML = `<div class="op-detail"><div class="od-card">${bigCardHtml(card(id))}</div><p>タッチで戻る</p></div>`;
		(ov.firstElementChild as HTMLElement).onclick = () => {
			ov.innerHTML = "";
		};
		(ov.querySelector(".od-card") as HTMLElement).animate(
			[
				{ transform: "scale(.6)", opacity: 0 },
				{ transform: "scale(1.5)", opacity: 1 },
			],
			{ duration: 200, easing: "cubic-bezier(.2,.9,.3,1.2)", fill: "both" },
		);
	};

	load();
	draw();
};
