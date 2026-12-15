// デッキ編成：デッキの枠（DECK_SLOTS 個）に職業をえらんでデッキを組む。
// 40枚まで入れられるが、使えるのは30枚ちょうどのデッキだけ。持っている枚数まで（レジェンドレアは1枚・ほかは2枚まで）入れられる。
// 変えるたびに保存する。
// カードを分解して錬金石にしたり、錬金石でカードを生成したりもここでする。

import { leaderUrl } from "./art";
import { LEADERS } from "./cards";
import { type CardDef, type Cls, card } from "./engine";
import {
	alchemyOk,
	autoBuild,
	CRAFT,
	canRedeem,
	collectible,
	craft,
	DECK_MAX,
	DECK_SIZE,
	type Deck,
	DUST,
	deckProblem,
	dismantle,
	dismantleExtra,
	extra,
	maxCopies,
	owned,
	type Profile,
	premium,
	RARITY_LABEL,
	RARITY_NAME,
	redeem,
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
	kindsIn,
	kwHelpHtml,
	loadPref,
	relatedHtml,
	savePref,
	sortBarHtml,
	typeName,
} from "./view";
import { openCardInfo } from "./wiki";

const COSTS = ["全", "0", "1", "2", "3", "4", "5", "6", "7+"];

export const renderDeck = (
	app: HTMLElement,
	prof: Profile,
	save: () => void,
	back: () => void,
): void => {
	/** 編成している枠 */
	let slot = prof.main;
	let cls: Cls = "sw";
	let deck: string[] = [];
	/** 削除の「もう一度押す」を待っている */
	let sureDel = false;
	// カード一覧のフィルタはのこしておく
	// side：all（すべて）・job（職業専用）・neutral（共通）
	let { cost, kind, side, onlyOwned } = loadPref("deck", {
		cost: 0,
		kind: "all",
		side: "all",
		onlyOwned: false,
	});
	// NEWのしるしはこの画面で1回見せたら消す
	const fresh = new Set(prof.fresh);
	prof.fresh = [];
	save();

	const all = collectible();
	/** この職業で使えるカードを、共通・職業専用でしぼったもの */
	const usable = () =>
		all.filter(
			(d) =>
				(d.cls === cls && side !== "neutral") ||
				(d.cls === "neutral" && side !== "job"),
		);
	const pool = () =>
		usable()
			.filter((d) => {
				if (cost === 0) return true;
				const c = Number.parseInt(COSTS[cost], 10);
				return cost === COSTS.length - 1 ? d.cost >= 7 : d.cost === c;
			})
			.filter((d) => kind === "all" || typeName(d) === kind)
			.filter((d) => !onlyOwned || owned(prof, d.id) > 0)
			.sort(
				(a, b) =>
					(a.cls === "neutral" ? 1 : 0) - (b.cls === "neutral" ? 1 : 0) ||
					compareCards(a, b),
			);

	const cur = () => prof.decks[slot] as Deck;
	const load = () => {
		cls = cur().cls;
		deck = [...cur().cards];
		sureDel = false;
	};

	const commit = () => {
		deck = sortCards(deck);
		cur().cards = [...deck];
		save();
	};

	/** 一覧で削除の「もう一度押す」を待っている枠 */
	let sureListDel = -1;
	const LIST_HINT = "デッキをタッチで編成　空いている枠で新しいデッキを作る";

	/** デッキを消す。使用中のデッキなら、のこっているデッキのうち先頭のものを使用中にする */
	const delDeck = (k: number) => {
		prof.decks[k] = null;
		if (prof.main !== k) return;
		const next = prof.decks.findIndex((d) => d);
		if (next >= 0) prof.main = next;
	};

	/** デッキ一覧（枠をならべる。空きの枠は新しいデッキ。デッキはコピー・削除できる） */
	const drawList = (msg = "") => {
		app.innerHTML = `<div class="deck-ed dk-slots-view">
			<header class="dk-top">
				<button class="mini" id="back">◀ ホーム</button>
				<span class="dk-title">デッキ一覧<small>使えるのは${DECK_SIZE}枚ちょうどのデッキ</small></span>
			</header>
			<div class="dk-slots">${prof.decks
				.map((d, k) => {
					if (!d)
						return `<button class="dslot empty" data-k="${k}"><span class="ds-plus">＋</span><span>新しいデッキ</span></button>`;
					const l = LEADERS.find((x) => x.cls === d.cls) ?? LEADERS[0];
					const ok = !deckProblem(prof, d.cls, d.cards);
					return `<div class="dslot${ok ? "" : " ng"}${k === prof.main ? " main" : ""}" data-k="${k}" role="button" tabindex="0" style="--lc:${l.color}">
						<img src="${leaderUrl(d.cls)}" alt="" draggable="false">
						${k === prof.main ? `<b class="ds-main">使用中</b>` : ""}
						<span class="ds-name">${esc(d.name)}</span>
						<span class="ds-sub">${l.job}・<b>${d.cards.length}</b>/${DECK_SIZE}枚${ok ? "" : `<em>使用不可</em>`}</span>
						<span class="ds-acts">
							<button class="ds-copy">コピー</button>
							<button class="ds-del${sureListDel === k ? " warn" : ""}">${sureListDel === k ? "本当に削除" : "削除"}</button>
						</span>
					</div>`;
				})
				.join("")}</div>
			<p class="dk-hint${msg ? " ng" : ""}">${msg || LIST_HINT}</p>
		</div><div id="overlay"></div>`;
		(app.querySelector("#back") as HTMLElement).onclick = back;
		for (const b of app.querySelectorAll<HTMLElement>(".dslot"))
			b.onclick = () => {
				const k = Number(b.dataset.k);
				sureListDel = -1;
				se.pick();
				if (prof.decks[k]) openSlot(k);
				else pickJob(k);
			};
		for (const b of app.querySelectorAll<HTMLElement>(".ds-copy"))
			b.onclick = (e) => {
				e.stopPropagation();
				sureListDel = -1;
				const d =
					prof.decks[Number(b.closest<HTMLElement>(".dslot")?.dataset.k)];
				const to = prof.decks.indexOf(null);
				if (!d) return;
				if (to < 0) {
					se.ng();
					drawList("空いている枠がないのでコピーできない");
					return;
				}
				prof.decks[to] = {
					cls: d.cls,
					name: `${d.name}のコピー`.slice(0, 16),
					cards: [...d.cards],
				};
				se.buff();
				save();
				drawList();
			};
		for (const b of app.querySelectorAll<HTMLElement>(".ds-del"))
			b.onclick = (e) => {
				e.stopPropagation();
				const k = Number(b.closest<HTMLElement>(".dslot")?.dataset.k);
				if (sureListDel !== k) {
					sureListDel = k;
					se.pick();
					drawList();
					return;
				}
				sureListDel = -1;
				delDeck(k);
				se.coin();
				save();
				drawList();
			};
	};

	/** 編集中のデッキの職業を変える（ほかの職業のカードはデッキに残り、外すまで使用不可） */
	const changeJob = () => {
		const ov = app.querySelector("#overlay") as HTMLElement;
		ov.innerHTML = `<div class="modal dk-new">
			<h3>職業を変える</h3>
			<p class="dk-note">ほかの職業のカードが入っていると、外すまで使えません</p>
			<div class="dk-jobs">${LEADERS.map(
				(l) =>
					`<button class="dl${l.cls === cls ? " on" : ""}" data-cls="${l.cls}" style="--lc:${l.color}"><img src="${leaderUrl(l.cls)}" alt="" draggable="false"><span>${l.job}</span><small>${esc(l.name)}</small></button>`,
			).join("")}</div>
			<button class="btn" id="cancel">やめる</button>
		</div>`;
		const close = () => {
			ov.onclick = null;
			ov.innerHTML = "";
		};
		(ov.querySelector("#cancel") as HTMLElement).onclick = close;
		ov.onclick = (e) => {
			if (e.target === ov) close();
		};
		for (const b of ov.querySelectorAll<HTMLElement>(".dl"))
			b.onclick = () => {
				const c = b.dataset.cls as Cls;
				close();
				if (c === cls) return;
				cur().cls = c;
				cls = c;
				se.buff();
				save();
				draw();
			};
	};

	/** 空きの枠：職業をえらんで新しいデッキを作る */
	const pickJob = (k: number) => {
		const ov = app.querySelector("#overlay") as HTMLElement;
		ov.innerHTML = `<div class="modal dk-new">
			<h3>職業をえらぶ</h3>
			<div class="dk-jobs">${LEADERS.map(
				(l) =>
					`<button class="dl" data-cls="${l.cls}" style="--lc:${l.color}"><img src="${leaderUrl(l.cls)}" alt="" draggable="false"><span>${l.job}</span><small>${esc(l.name)}</small></button>`,
			).join("")}</div>
			<button class="btn" id="cancel">やめる</button>
		</div>`;
		const close = () => {
			ov.onclick = null;
			ov.innerHTML = "";
		};
		(ov.querySelector("#cancel") as HTMLElement).onclick = close;
		ov.onclick = (e) => {
			if (e.target === ov) close();
		};
		for (const b of ov.querySelectorAll<HTMLElement>(".dl"))
			b.onclick = () => {
				const c = b.dataset.cls as Cls;
				const l = LEADERS.find((x) => x.cls === c) ?? LEADERS[0];
				const same = prof.decks.filter((d) => d?.cls === c).length;
				prof.decks[k] = {
					cls: c,
					name: `${l.job}デッキ${same ? same + 1 : ""}`,
					cards: [],
				};
				se.buff();
				save();
				close();
				openSlot(k);
			};
	};

	const openSlot = (k: number) => {
		slot = k;
		load();
		draw();
	};

	const progress = () =>
		`所持 ${all.filter((d) => owned(prof, d.id) > 0).length}/${all.length}種`;
	const stoneHtml = () => `<i class="st-ic"></i><b>${prof.stones}</b>`;
	/** 分解・生成で数がかわったカードの一覧のマスと、上の数字をかきかえる */
	const refresh = (id: string) => {
		const el = app.querySelector(`.dk-cell[data-id="${id}"]`);
		if (el) {
			el.outerHTML = cellHtml(card(id));
			bindCell(app.querySelector(`.dk-cell[data-id="${id}"]`) as HTMLElement);
		}
		const t = app.querySelector(".dk-title small");
		if (t) t.textContent = progress();
		const st = app.querySelector("#alc");
		if (st) st.innerHTML = stoneHtml();
		// 持っている数より多く入っていたら、このデッキからも外す
		while (countOf(id) > owned(prof, id)) deck.splice(deck.lastIndexOf(id), 1);
		commit();
		paint();
	};

	/** そのカードをデッキに入れられる上限（持っている数とルールの小さいほう） */
	const capOf = (id: string) => Math.min(maxCopies(card(id)), owned(prof, id));
	const countOf = (id: string) => deck.filter((x) => x === id).length;

	const cellHtml = (d: CardDef) => {
		const own = owned(prof, d.id);
		return `<div class="dk-cell${own ? "" : " lack"}${premium(prof, d.id) ? " premium" : ""}" data-id="${d.id}">
			${cardHtml(d)}
			${own ? `<span class="cell-own">x${own}</span>` : ""}
			${own ? `<button class="cell-add" aria-label="入れる">＋</button><button class="cell-rm" aria-label="外す">−</button>` : ""}
			<span class="cell-tag"></span>
			${fresh.has(d.id) ? `<span class="oc-new">NEW</span>` : ""}
		</div>`;
	};

	const HINT = "カードをタッチで中身を見る　＋で入れる　−で外す";
	let hintTimer = 0;

	const draw = () => {
		// のこした種別がこの職業にないときは全種別にもどす
		if (kind !== "all" && !kindsIn(usable()).includes(kind)) kind = "all";
		savePref("deck", { cost, kind, side, onlyOwned });
		const leader = LEADERS.find((l) => l.cls === cls) ?? LEADERS[0];
		app.innerHTML = `<div class="deck-ed">
			<header class="dk-top">
				<button class="mini" id="back">◀ デッキ一覧</button>
				<span class="dk-title">デッキ編成<small>${progress()}</small></span>
				<button class="mini alc" id="alc" aria-label="錬金石">${stoneHtml()}</button>
				<button class="mini" id="auto">おまかせ</button>
				<button class="mini" id="clear">空にする</button>
			</header>
			<div class="dk-info" style="--lc:${(LEADERS.find((l) => l.cls === cls) ?? LEADERS[0]).color}">
				<img src="${leaderUrl(cls)}" alt="" draggable="false">
				<button class="di-job" id="job" title="職業を変える">${(LEADERS.find((l) => l.cls === cls) ?? LEADERS[0]).job} ▾</button>
				<input class="di-name" id="dname" maxlength="16" value="${esc(cur().name)}" aria-label="デッキ名">
				${
					prof.main === slot
						? `<span class="dk-using">★ 使用中</span>`
						: `<button class="btn go" id="use">このデッキを使う</button>`
				}
				<button class="mini${sureDel ? " warn" : ""}" id="del">${sureDel ? "本当に削除" : "削除"}</button>
			</div>
			<div class="dk-body">
				<section class="dk-pool">
					<div class="dk-filter">
						${COSTS.map((c, i) => `<button class="cf${i === cost ? " on" : ""}" data-c="${i}">${c}</button>`).join("")}
					</div>
					<div class="dk-filter">
						${(
							[
								["all", "すべて"],
								["job", leader.job],
								["neutral", "共通"],
							] as const
						)
							.map(
								([s, label]) =>
									`<button class="cf sf${s === side ? " on" : ""}" data-s="${s}">${label}</button>`,
							)
							.join("")}
						<span class="cf-sep"></span>
						${["all", ...kindsIn(usable())].map((k) => `<button class="cf kf${k === kind ? " on" : ""}" data-k="${k}">${k === "all" ? "全種別" : k}</button>`).join("")}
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
		q("#back").onclick = () => {
			se.pick();
			drawList();
		};
		q("#job").onclick = () => changeJob();
		const nameEl = q("#dname") as HTMLInputElement;
		nameEl.onchange = () => {
			cur().name = nameEl.value.trim() || cur().name;
			nameEl.value = cur().name;
			save();
		};
		q("#del").onclick = () => {
			if (!sureDel) {
				sureDel = true;
				se.pick();
				draw();
				return;
			}
			delDeck(slot);
			se.coin();
			save();
			drawList();
		};
		q("#alc").onclick = alchemy;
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
				const why = deckProblem(prof, cls, deck);
				if (why) {
					se.ng();
					ng(use, `${why}。${DECK_SIZE}枚ちょうどのデッキしか使えない`);
					return;
				}
				prof.main = slot;
				se.buff();
				save();
				draw();
			};
		for (const b of app.querySelectorAll<HTMLElement>(".cf.kf"))
			b.onclick = () => {
				kind = b.dataset.k as string;
				se.pick();
				draw();
			};
		for (const b of app.querySelectorAll<HTMLElement>(".cf.sf"))
			b.onclick = () => {
				side = b.dataset.s as string;
				se.pick();
				draw();
			};
		for (const b of app.querySelectorAll<HTMLElement>(".cf[data-c]"))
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
			bindCell(el);
		bindSort(app, () => {
			se.pick();
			draw();
		});
		paint();
	};

	const bindCell = (el: HTMLElement) => {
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
		const minus = el.querySelector(".cell-rm") as HTMLElement | null;
		if (minus)
			minus.onclick = (e) => {
				e.stopPropagation();
				remove(id);
			};
	};

	/** 錬金石：デッキに入れられる数をこえたカードをまとめて分解する */
	const alchemy = () => {
		const ov = app.querySelector("#overlay") as HTMLElement;
		const list = collectible().filter((d) => alchemyOk(d) && extra(prof, d.id));
		const cards = list.reduce((s, d) => s + extra(prof, d.id), 0);
		const gain = list.reduce(
			(s, d) => s + extra(prof, d.id) * DUST[d.rarity ?? "N"],
			0,
		);
		ov.innerHTML = `<div class="modal alc-box">
			<h3>錬金石</h3>
			<p class="alc-have">${stoneHtml()}個</p>
			<p class="small">カードを分解すると錬金石になる。錬金石でカードを生成できる（カードをタッチして「分解」「生成」）。</p>
			<table class="alc-tbl"><tr><th></th><th>分解</th><th>生成</th></tr>${(
				["N", "R", "SR", "LR"] as const
			)
				.map(
					(r) =>
						`<tr><td><b class="rt rt-${r}">${RARITY_LABEL[r]}</b></td><td>+${DUST[r]}</td><td>${CRAFT[r]}</td></tr>`,
				)
				.join("")}</table>
			${
				cards
					? `<p>デッキに入れられる数（レジェンドレアは1枚・ほかは2枚）をこえたカードが${cards}枚ある。</p>
			<button class="btn go" id="alc-all">まとめて分解（+${gain}個）</button>`
					: `<p class="small">デッキに入れられる数をこえたカードはない。</p>`
			}
			<button class="btn" id="alc-close">閉じる</button>
		</div>`;
		const close = () => {
			ov.onclick = null;
			ov.innerHTML = "";
		};
		(ov.querySelector("#alc-close") as HTMLElement).onclick = close;
		ov.onclick = (e) => {
			if (e.target === ov) close();
		};
		const go = ov.querySelector("#alc-all") as HTMLElement | null;
		if (go)
			go.onclick = () => {
				const res = dismantleExtra(prof);
				se.coin();
				save();
				for (const d of list) refresh(d.id);
				alchemy();
				(ov.querySelector(".alc-have") as HTMLElement).insertAdjacentHTML(
					"afterend",
					`<p class="dd-msg">${res.cards}枚を分解して、錬金石を${res.stones}個手に入れた</p>`,
				);
			};
	};

	/** 入れられないわけ（入れられるなら ""） */
	const cantAdd = (id: string): string => {
		const d = card(id);
		if (owned(prof, id) === 0) return "まだ持っていないカード";
		if (deck.length >= DECK_MAX) return `デッキは${DECK_MAX}枚まで`;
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
				: `使用不可（${DECK_SIZE}枚ちょうどで使える）`;
		q(".dk-warn").classList.toggle("good", !prob);
		const use = app.querySelector("#use");
		use?.classList.toggle("off", !!prob);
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
						// ほかの職業のカード（職業を変えたあとに残ったもの）は赤くする
						const out = d.cls !== "neutral" && d.cls !== cls;
						return `<div class="dchip r-${d.rarity ?? "N"}${out ? " out" : ""}" data-id="${id}" style="--cc:${clsColor(d)}"><span class="dc-cost">${d.cost}</span><span class="dc-name">${esc(d.name)}</span><b>${n > 1 ? `×${n}` : ""}</b><button class="dc-rm" aria-label="外す">−</button></div>`;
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

	/** 分解の「もう一度押す」を待っているカード */
	let sure = "";
	/** 引換券の「もう一度押す」を待っているカード */
	let sureV = "";

	/** カードの詳しい中身（タップで出す）。ここでも入れる・外す・分解・生成 */
	const detail = (id: string, msg = "") => {
		const d = card(id);
		const r = d.rarity ?? "N";
		const alc = alchemyOk(d);
		if (sure !== id) sure = "";
		if (sureV !== id) sureV = "";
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
			<button class="dd-x" aria-label="閉じる">×</button>
			<div class="dd-main">
				<div class="dd-card">${bigCardHtml(d)}</div>
				<div class="pk-side">
					<div class="pk-st"><i>${clsName(d)}</i><i>${typeName(d)}</i><i>${RARITY_NAME[d.rarity ?? "N"]}</i></div>
					<p class="pk-hp">${d.cost}MP${stat ? `・${stat}` : ""}</p>
					<p>所持 ${owned(prof, id)}枚${premium(prof, id) ? `（うちプレミアム${premium(prof, id)}枚）` : ""}　デッキに ${n}／${capOf(id)}枚</p>
					${kwHelpHtml(d)}
				</div>
			</div>
			${relatedHtml(d)}
			<p class="dd-msg">${msg}</p>
			<div class="dd-btns">
				<button class="btn dd-rm" ${n ? "" : "disabled"}>− 外す</button>
				<button class="btn go dd-add" ${cantAdd(id) ? "disabled" : ""}>＋ 入れる</button>
			</div>
			${
				alc
					? `<div class="dd-btns dd-alc">
				<button class="btn dd-dis${sure === id ? " warn" : ""}" ${owned(prof, id) ? "" : "disabled"}>${sure === id ? "本当に分解" : "分解"}<small>${"+"}${DUST[r]}</small></button>
				<span class="alc-have">${stoneHtml()}</span>
				<button class="btn dd-craft" ${prof.stones < CRAFT[r] ? "disabled" : ""}>生成<small>${CRAFT[r]}</small></button>
			</div>`
					: ""
			}
			${
				prof.vouchers > 0 && alc
					? `<div class="dd-btns dd-vc">
				<button class="btn dd-redeem${sureV === id ? " warn" : ""}" ${canRedeem(prof, id) ? "" : "disabled"}>${sureV === id ? "本当に交換" : "引換券でもらう"}<small>のこり${prof.vouchers}枚</small></button>
			</div>`
					: ""
			}
			<p class="dd-close">まわりをタッチで戻る</p>
		</div>`;
		const root = ov.firstElementChild as HTMLElement;
		const rd = root.querySelector(".dd-redeem") as HTMLElement | null;
		if (rd)
			rd.onclick = () => {
				// 引換券は貴重なので、もう一度押してから使う
				if (sureV !== id) {
					sureV = id;
					se.pick();
					detail(id, `引換券を1枚使って${esc(d.name)}をもらう？`);
					return;
				}
				sureV = "";
				if (!redeem(prof, id)) return;
				se.buff();
				save();
				refresh(id);
				detail(id, `引換券で${esc(d.name)}をもらった`);
			};
		root.onclick = (e) => {
			const rel = (e.target as HTMLElement).closest<HTMLElement>("[data-rel]");
			if (rel) return openCardInfo(rel.dataset.rel as string);
			if ((e.target as HTMLElement).closest(".dd-main,.dd-btns,.rel-cards"))
				return;
			sure = "";
			sureV = "";
			ov.innerHTML = "";
		};
		if (alc) {
			(root.querySelector(".dd-dis") as HTMLElement).onclick = () => {
				// デッキに入れられる数までのカードは、もう一度押してから分解する
				if (extra(prof, id) === 0 && sure !== id) {
					sure = id;
					se.pick();
					detail(id, `デッキに使える${esc(d.name)}を分解する？`);
					return;
				}
				sure = "";
				dismantle(prof, id);
				se.coin();
				save();
				refresh(id);
				detail(id, `${esc(d.name)}を分解して、錬金石を${DUST[r]}個手に入れた`);
			};
			(root.querySelector(".dd-craft") as HTMLElement).onclick = () => {
				if (!craft(prof, id)) return;
				sure = "";
				se.buff();
				save();
				refresh(id);
				detail(id, `${esc(d.name)}を生成した`);
			};
		}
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

	drawList();
};
