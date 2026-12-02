// デッキ編成：リーダーごとに30枚。持っている枚数まで（レジェンドレアは1枚・ほかは2枚まで）入れられる。
// 変えるたびに保存する（30枚そろっていないデッキは、対戦のときおまかせでつくりなおす）。

import { leaderUrl } from "./art";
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
	clsColor,
	clsName,
	compareCards,
	esc,
	kwHelpHtml,
	sortBarHtml,
	typeName,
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
	};

	const commit = () => {
		deck = sortCards(deck);
		prof.decks[cls] = [...deck];
		save();
	};

	const progress = () =>
		`所持 ${all.filter((d) => owned(prof, d.id) > 0).length}/${all.length}種`;

	/** そのカードをデッキに入れられる上限（持っている数とルールの小さいほう） */
	const capOf = (id: string) => Math.min(maxCopies(card(id)), owned(prof, id));
	const countOf = (id: string) => deck.filter((x) => x === id).length;

	const cellHtml = (d: CardDef) => {
		const own = owned(prof, d.id);
		return `<div class="dk-cell${own ? "" : " lack"}" data-id="${d.id}">
			${cardHtml(d)}
			${own ? `<button class="cell-add" aria-label="入れる">＋</button>` : ""}
			<span class="cell-tag"></span>
			${fresh.has(d.id) ? `<span class="oc-new">NEW</span>` : ""}
		</div>`;
	};

	const HINT = "カードをタッチで中身を見る　＋で入れる　右のリストの −で外す";
	let hintTimer = 0;

	const draw = () => {
		app.innerHTML = `<div class="deck-ed">
			<header class="dk-top">
				<button class="mini" id="back">◀ ホーム</button>
				<span class="dk-title">デッキ<small>${progress()}</small></span>
				<button class="mini" id="auto">おまかせ</button>
				<button class="mini" id="clear">空にする</button>
			</header>
			<div class="dk-leaders">${LEADERS.map(
				(l) =>
					`<button class="dl${l.cls === cls ? " on" : ""}" data-cls="${l.cls}" style="--lc:${l.color}"><img src="${leaderUrl(l.cls)}" alt="" draggable="false"><span>${l.job}</span>${prof.main === l.cls ? `<b class="dl-main">使用中</b>` : ""}</button>`,
			).join("")}</div>
			<div class="dk-use">${
				prof.main === cls
					? `<span class="dk-using">★ ランクマッチ・フリー対戦はこのデッキで戦う</span>`
					: `<button class="btn go" id="use">このデッキを使う</button>`
			}</div>
			<div class="dk-body">
				<section class="dk-pool">
					<div class="dk-filter">
						${COSTS.map((c, i) => `<button class="cf${i === cost ? " on" : ""}" data-c="${i}">${c}</button>`).join("")}
						<label class="own"><input type="checkbox" id="own"${onlyOwned ? " checked" : ""}>持っているものだけ</label>
					</div>
					<div class="dk-sort">${sortBarHtml()}</div>
					<div class="dk-grid">${pool().map(cellHtml).join("")}</div>
				</section>
				<aside class="dk-side">
					<div class="dk-sum">
						<div class="dk-count"></div>
						<div class="curve"></div>
						<p class="dk-warn"></p>
					</div>
					<div class="dk-list"></div>
				</aside>
			</div>
			<p class="dk-hint">${HINT}</p>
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
		const use = app.querySelector("#use") as HTMLElement | null;
		if (use)
			use.onclick = () => {
				prof.main = cls;
				se.buff();
				save();
				draw();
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
		for (const el of app.querySelectorAll<HTMLElement>(".dk-cell")) {
			const id = el.dataset.id as string;
			el.onclick = () => detail(id);
			const plus = el.querySelector(".cell-add") as HTMLElement | null;
			if (plus)
				plus.onclick = (e) => {
					e.stopPropagation();
					const why = add(id);
					if (why) ng(el, why);
					else
						el.animate([{ transform: "scale(.92)" }, { transform: "none" }], {
							duration: 160,
						});
				};
		}
		bindSort(app, () => {
			se.pick();
			draw();
		});
		paint();
	};

	/** 入れられないわけ（入れられるなら ""） */
	const cantAdd = (id: string): string => {
		const d = card(id);
		if (owned(prof, id) === 0) return "まだ持っていないカード";
		if (deck.length >= DECK_SIZE) return `デッキは${DECK_SIZE}枚まで`;
		if (room(prof, deck, id) <= 0)
			return countOf(id) >= maxCopies(d)
				? `${esc(d.name)}はもう入れられない（${d.legend ? "レジェンドレアは1枚" : "2枚"}まで）`
				: `${esc(d.name)}は持っている${owned(prof, id)}枚まで`;
		return "";
	};

	/** 1枚入れる（入れられなければそのわけ） */
	const add = (id: string): string => {
		const why = cantAdd(id);
		if (why) {
			se.ng();
			return why;
		}
		deck.push(id);
		se.play();
		commit();
		paint();
		const chip = app.querySelector(
			`.dchip[data-id="${id}"]`,
		) as HTMLElement | null;
		chip?.scrollIntoView({ block: "nearest" });
		chip?.animate(
			[
				{ transform: "scale(1.08)", filter: "brightness(2)" },
				{ transform: "none" },
			],
			{ duration: 260 },
		);
		return "";
	};

	const remove = (id: string) => {
		const k = deck.lastIndexOf(id);
		if (k < 0) return;
		deck.splice(k, 1);
		se.pick();
		commit();
		paint();
	};

	/** 入れられなかった：カードをゆらして、わけを下に少しのあいだ出す */
	const ng = (el: HTMLElement, msg: string) => {
		el.animate(
			[
				{ transform: "translateX(-4px)" },
				{ transform: "translateX(4px)" },
				{ transform: "none" },
			],
			{ duration: 160 },
		);
		const h = app.querySelector(".dk-hint") as HTMLElement;
		h.innerHTML = msg;
		h.classList.add("ng");
		clearTimeout(hintTimer);
		hintTimer = window.setTimeout(() => {
			h.textContent = HINT;
			h.classList.remove("ng");
		}, 2200);
	};

	/** 数・グラフ・リストだけかきかえる（一覧のスクロールはそのまま） */
	const paint = () => {
		const q = (s: string) => app.querySelector(s) as HTMLElement;
		const prob = deckProblem(prof, cls, deck);
		const cnt = q(".dk-count");
		cnt.className = `dk-count${deck.length === DECK_SIZE ? " ok" : ""}`;
		cnt.innerHTML = `<b>${deck.length}</b>/${DECK_SIZE}枚`;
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
				? prob || "OK"
				: `${DECK_SIZE}枚になるまでは、おまかせデッキで戦う`;
		q(".dk-warn").classList.toggle("good", !prob);
		// 一覧：デッキに何枚入っているか（入れられる上限まで●）
		for (const el of app.querySelectorAll<HTMLElement>(".dk-cell")) {
			const id = el.dataset.id as string;
			const n = countOf(id);
			const cap = capOf(id);
			const tag = el.querySelector(".cell-tag") as HTMLElement;
			tag.innerHTML = cap
				? Array.from(
						{ length: cap },
						(_, k) => `<i class="${k < n ? "on" : ""}"></i>`,
					).join("")
				: "未所持";
			el.classList.toggle("in", n > 0);
			el.classList.toggle("full", cap > 0 && n >= cap);
		}
		// デッキの中身（MP順のたてのリスト）
		const ids = [...new Set(deck)];
		q(".dk-list").innerHTML = ids.length
			? ids
					.map((id) => {
						const d = card(id);
						const n = countOf(id);
						return `<div class="dchip r-${d.rarity ?? "N"}" data-id="${id}" style="--cc:${clsColor(d)}"><span class="dc-cost">${d.cost}</span><span class="dc-name">${esc(d.name)}</span><b>${n > 1 ? `×${n}` : ""}</b><button class="dc-rm" aria-label="外す">−</button></div>`;
					})
					.join("")
			: `<p class="dk-empty">左のカードの ＋ で入れる</p>`;
		for (const b of app.querySelectorAll<HTMLElement>(".dchip")) {
			const id = b.dataset.id as string;
			b.onclick = () => detail(id);
			(b.querySelector(".dc-rm") as HTMLElement).onclick = (e) => {
				e.stopPropagation();
				remove(id);
			};
		}
	};

	/** カードの詳しい中身（タップで出す）。ここでも入れる・外す */
	const detail = (id: string, msg = "") => {
		const d = card(id);
		const ov = app.querySelector("#overlay") as HTMLElement;
		const first = !ov.querySelector(".dk-detail");
		const n = countOf(id);
		const stat =
			d.type === "unit"
				? `攻撃${d.atk}・体力${d.hp}`
				: d.type === "weapon"
					? `攻撃${d.atk}・${d.dur}回`
					: "";
		ov.innerHTML = `<div class="op-detail dk-detail">
			<div class="dd-main">
				<div class="dd-card">${bigCardHtml(d)}</div>
				<div class="pk-side">
					<div class="pk-st"><i>${clsName(d)}</i><i>${typeName(d)}</i><i>${RARITY_NAME[d.rarity ?? "N"]}</i></div>
					<p class="pk-hp">${d.cost}MP${stat ? `・${stat}` : ""}</p>
					<p>所持 ${owned(prof, id)}枚　デッキに ${n}／${capOf(id)}枚</p>
					${kwHelpHtml(d)}
				</div>
			</div>
			<p class="dd-msg">${msg}</p>
			<div class="dd-btns">
				<button class="btn dd-rm" ${n ? "" : "disabled"}>− 外す</button>
				<button class="btn go dd-add" ${cantAdd(id) ? "disabled" : ""}>＋ 入れる</button>
			</div>
			<p class="dd-close">まわりをタッチで戻る</p>
		</div>`;
		const root = ov.firstElementChild as HTMLElement;
		root.onclick = (e) => {
			if ((e.target as HTMLElement).closest(".dd-main,.dd-btns")) return;
			ov.innerHTML = "";
		};
		(root.querySelector(".dd-add") as HTMLElement).onclick = () => {
			const why = add(id);
			detail(id, why || `${esc(d.name)}を入れた`);
		};
		(root.querySelector(".dd-rm") as HTMLElement).onclick = () => {
			remove(id);
			detail(id, `${esc(d.name)}を外した`);
		};
		if (first)
			(root.querySelector(".dd-main") as HTMLElement).animate(
				[{ transform: "scale(.8)", opacity: 0 }, { transform: "none" }],
				{ duration: 180, easing: "cubic-bezier(.2,.9,.3,1.2)" },
			);
	};

	load();
	draw();
};
