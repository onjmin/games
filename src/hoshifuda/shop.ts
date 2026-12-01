// カードパック：ショップと 開封の 演出。
// 開封の 流れは もとの ゲームを まねた（くわしくは RESEARCH.md）：
// 星空に うかぶ 金の 本 →「タッチで ひらく」→ 本が まわって ひらき、光と 玉が あふれる →
// 「1パック目」の 光の 柱 → 裏むきの 6枚が 六角形に ならぶ（レアほど 裏の 光が つよい）→ タッチで 1枚ずつ めくる。
// レジェンドレアは めくると 光が まわり、キャラの 絵の カットインが 入る。

import { artImg, bigArtUrl, warmArt } from "./art";
import { card, type Rarity } from "./engine";
import * as fx from "./fx";
import {
	CHARGE_MAX,
	canFree,
	collectible,
	DUP_GOLD,
	openPack,
	PACK_PRICE,
	PACK_SIZE,
	type Profile,
	type Pull,
	RARITY_NAME,
	RARITY_ORDER,
	RATES,
	today,
} from "./save";
import { se } from "./sound";
import { bigCardHtml, cardHtml, clsColor, esc } from "./view";

type Pay = "free" | "gold" | "ticket";

/** レアリティごとの 光の 色 */
const GLOW: Record<Rarity, string> = {
	N: "#cfd6e6",
	R: "#6cc4ff",
	SR: "#c77dff",
	LR: "#ffb43c",
};

const rarityRank = (r: Rarity) => RARITY_ORDER.indexOf(r);
const best = (pack: Pull[]): Rarity =>
	pack.reduce<Rarity>(
		(m, p) => (rarityRank(p.rarity) > rarityRank(m) ? p.rarity : m),
		"N",
	);

/** 本（表紙は レジェンドレアの 絵を はめこんだ 金の 装丁） */
const bookHtml = (heroId: string, extra = ""): string => `
	<div class="book ${extra}">
		<div class="bk-back"></div>
		<div class="bk-pages"></div>
		<div class="bk-cover">
			<div class="bk-front">
				<span class="bk-corner c1"></span><span class="bk-corner c2"></span><span class="bk-corner c3"></span><span class="bk-corner c4"></span>
				<span class="bk-medal"><img src="${bigArtUrl(card(heroId))}" alt="" draggable="false"></span>
				<span class="bk-title">星札</span>
				<span class="bk-sub">STAR CARDS</span>
			</div>
			<div class="bk-inside"></div>
		</div>
	</div>`;

const skyHtml = (n: number): string =>
	`<div class="sky">${Array.from({ length: n }, () => {
		const s = Math.random() < 0.15 ? 3 : Math.random() < 0.5 ? 2 : 1;
		return `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--s:${s}px;--t:${(1.5 + Math.random() * 3).toFixed(2)}s;--dl:${(-Math.random() * 4).toFixed(2)}s"></i>`;
	}).join("")}</div>`;

const coin = `<i class="coin-ic"></i>`;

export const renderShop = (
	app: HTMLElement,
	prof: Profile,
	save: () => void,
	back: () => void,
): void => {
	const legends = collectible().filter((d) => d.legend);
	const hero = legends[Math.floor(Math.random() * legends.length)].id;
	const draw = () => {
		const left = CHARGE_MAX - prof.charge;
		const free = canFree(prof);
		app.innerHTML = `<div class="shop">
			${skyHtml(50)}
			<header class="shop-top">
				<button class="mini" id="back">◀ ホーム</button>
				<span class="money">${coin}<b>${prof.gold}</b>G</span>
				<span class="money"><i class="tk-ic"></i><b>${prof.tickets}</b>枚</span>
			</header>
			<div class="shop-book">${bookHtml(hero, "idle")}<div class="bk-shadow"></div></div>
			<p class="pack-name">星札パック<small>全${collectible().length}種・1パック ${PACK_SIZE}枚（6枚目は レア以上 確定）</small></p>
			<div class="charge${left <= 1 ? " full" : ""}">
				<span class="ch-label">レジェンドレア チャージ</span>
				<span class="gauge"><i style="width:${((prof.charge / (CHARGE_MAX - 1)) * 100).toFixed(1)}%"></i></span>
				<small>${left <= 1 ? "つぎの パックで レジェンドレア 確定！" : `あと ${left} パックで レジェンドレア 確定`}</small>
			</div>
			<div class="buy">
				${
					free
						? `<button class="buy-btn free" id="free"><b>無料で 1パック</b><small>1日 1回</small></button>`
						: `<button class="buy-btn" disabled><b>無料パック</b><small>あした また ひける</small></button>`
				}
				${prof.tickets > 0 ? `<button class="buy-btn tk" id="tk"><b>パック券で 1パック</b><small>のこり ${prof.tickets}枚</small></button>` : ""}
				<button class="buy-btn" id="one"${prof.gold < PACK_PRICE ? " disabled" : ""}><b>1パック</b><small>${coin}${PACK_PRICE}G</small></button>
				<button class="buy-btn ten" id="ten"${prof.gold < PACK_PRICE * 10 ? " disabled" : ""}><b>10パック</b><small>${coin}${PACK_PRICE * 10}G</small></button>
			</div>
			<p class="shop-note"><button class="link" id="rates">提供割合</button>　ゴールドは 対戦に 勝つと もらえる</p>
		</div><div id="overlay"></div>`;
		const q = (s: string) => app.querySelector(s) as HTMLElement | null;
		(q("#back") as HTMLElement).onclick = back;
		const buy = (n: number, pay: Pay) => {
			if (pay === "free") prof.freeDay = today();
			else if (pay === "ticket") prof.tickets--;
			else prof.gold -= PACK_PRICE * n;
			// さきに 中身を きめて 保存する（開封の とちゅうで 閉じても カードは のこる）
			const packs = Array.from({ length: n }, () => openPack(prof));
			save();
			warmArt(packs.flat().map((p) => p.id));
			se.coin();
			void openSeq(app, packs, hero).then(draw);
		};
		const on = (id: string, f: () => void) => {
			const b = q(id);
			if (b) b.onclick = f;
		};
		on("#free", () => buy(1, "free"));
		on("#tk", () => buy(1, "ticket"));
		on("#one", () => buy(1, "gold"));
		on("#ten", () => buy(10, "gold"));
		on("#rates", () => showRates(app));
	};
	draw();
};

/** 提供割合 */
const showRates = (app: HTMLElement) => {
	const ov = app.querySelector("#overlay") as HTMLElement;
	const all = collectible();
	const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
	const per = (r: Rarity, t: "normal" | "sure") => {
		const n = all.filter((d) => d.rarity === r).length;
		return n ? pct(RATES[t][r] / n) : "-";
	};
	ov.innerHTML = `<div class="modal rates">
		<h2>提供割合</h2>
		<table>
			<tr><th></th><th>1〜5枚目</th><th>6枚目</th><th>種類</th></tr>
			${RARITY_ORDER.slice()
				.reverse()
				.map(
					(r) =>
						`<tr><td><b class="rt rt-${r}">${r}</b> ${RARITY_NAME[r]}</td><td>${pct(RATES.normal[r])}</td><td>${RATES.sure[r] ? pct(RATES.sure[r]) : "-"}</td><td>${all.filter((d) => d.rarity === r).length}</td></tr>`,
				)
				.join("")}
		</table>
		<p class="small">1種あたり：レジェンドレア ${per("LR", "normal")}（6枚目 ${per("LR", "sure")}）・同じ レアリティの なかは 同じ 確率</p>
		<p class="small">レジェンドレアが 出ないまま ${CHARGE_MAX - 1}パック あけると、${CHARGE_MAX}パック目の 6枚目は かならず レジェンドレア（チャージは レジェンドレアが 出ると 0 に もどる）。</p>
		<p class="small">デッキに 入れられる 上限（レジェンドレア 1枚・ほか 2枚）を こえた カードは ゴールドに かわる：${RARITY_ORDER.map((r) => `${r} ${DUP_GOLD[r]}G`).join("・")}</p>
		<h3>レジェンドレア</h3>
		<div class="rate-cards">${all
			.filter((d) => d.legend)
			.map((d) => cardHtml(d))
			.join("")}</div>
		<button class="big-btn" id="close">とじる</button>
	</div>`;
	(ov.querySelector("#close") as HTMLElement).onclick = () => {
		ov.innerHTML = "";
	};
};

// ───────── 開封 ─────────

const tap = (el: HTMLElement): Promise<void> =>
	new Promise((ok) => {
		el.addEventListener("click", () => ok(), { once: true });
	});

const anim = (
	el: Element,
	k: Keyframe[],
	dur: number,
	o: KeyframeAnimationOptions = {},
): Promise<void> =>
	el
		.animate(k, {
			duration: fx.ms(dur),
			fill: "both",
			easing: "ease-out",
			...o,
		})
		.finished.then(
			() => undefined,
			() => undefined,
		);

/** 六角形の ならび（たて長の 画面は たての 六角形） */
const layout = (
	vw: number,
	vh: number,
): { w: number; pts: { x: number; y: number }[] } => {
	const tall = vh >= vw * 0.9;
	const g = 10;
	const fit = (w: number) => {
		const h = w * 1.375;
		const R = tall ? h + g : (h + g) / 0.866;
		const bw = tall ? 1.732 * R + w : 2 * R + w;
		const bh = tall ? 2 * R + h : 1.732 * R + h;
		return { R, ok: bw <= vw - 16 && bh <= vh };
	};
	let w = 130;
	while (w > 40 && !fit(w).ok) w -= 2;
	const { R } = fit(w);
	const pts = Array.from({ length: 6 }, (_, k) => {
		const a = tall
			? -Math.PI / 2 + (k * Math.PI) / 3
			: (k * Math.PI) / 3 - Math.PI / 3;
		return { x: Math.cos(a) * R, y: Math.sin(a) * R };
	});
	return { w, pts };
};

const openSeq = async (
	app: HTMLElement,
	packs: Pull[][],
	hero: string,
): Promise<void> => {
	const root = document.createElement("div");
	root.className = "opening";
	root.innerHTML = `${skyHtml(90)}
		<div class="op-rays"></div>
		<header class="op-top">
			<span class="op-count"></span>
			<button class="mini" id="op-skip">スキップ ▶▶</button>
		</header>
		<div class="op-stage"></div>
		<div class="op-bottom"></div>`;
	app.appendChild(root);
	const stage = root.querySelector(".op-stage") as HTMLElement;
	const bottom = root.querySelector(".op-bottom") as HTMLElement;
	const count = root.querySelector(".op-count") as HTMLElement;
	const rays = root.querySelector(".op-rays") as HTMLElement;
	let skipped = false;
	let wake: () => void = () => undefined;
	(root.querySelector("#op-skip") as HTMLElement).onclick = () => {
		skipped = true;
		wake();
	};
	/** タッチか スキップを まつ */
	const waitTap = (el: HTMLElement) =>
		new Promise<void>((ok) => {
			wake = ok;
			void tap(el).then(ok);
		});
	await anim(root, [{ opacity: 0 }, { opacity: 1 }], 300);

	for (let n = 0; n < packs.length && !skipped; n++) {
		const pack = packs[n];
		const top = best(pack);
		const color = GLOW[top];
		count.textContent =
			packs.length > 1 ? `${n + 1} / ${packs.length} パック` : "";
		rays.style.setProperty("--rc", color);
		rays.classList.remove("on");
		bottom.innerHTML = "";

		// ① 本が うかぶ
		stage.innerHTML = `<div class="op-book">${bookHtml(hero)}<div class="bk-sparkles">${Array.from({ length: 10 }, (_, k) => `<i style="--k:${k}"></i>`).join("")}</div></div><p class="op-touch">タッチで ひらく</p>`;
		const opBook = stage.querySelector(".op-book") as HTMLElement;
		const book = stage.querySelector(".book") as HTMLElement;
		await anim(
			opBook,
			[
				{ transform: "translateY(60px) scale(.6)", opacity: 0 },
				{ transform: "none", opacity: 1 },
			],
			n === 0 ? 600 : 350,
			{ easing: "cubic-bezier(.2,.9,.3,1.2)" },
		);
		opBook.classList.add("float");
		await waitTap(stage);
		if (skipped) break;

		// ② まわって ひらく
		(stage.querySelector(".op-touch") as HTMLElement).remove();
		opBook.classList.remove("float");
		se.whoosh();
		await anim(
			book,
			[
				{ transform: "rotateY(0deg) scale(1)" },
				{ transform: "rotateY(720deg) scale(1.15)" },
			],
			760,
			{ easing: "cubic-bezier(.5,0,.3,1)" },
		);
		book.style.transform = "rotateY(720deg) scale(1.15)";
		const cover = book.querySelector(".bk-cover") as HTMLElement;
		book.style.setProperty("--lc", color);
		book.classList.add("lit");
		(top === "LR" ? se.legend : top === "SR" ? se.buff : se.reveal)();
		await anim(
			cover,
			[{ transform: "rotateY(0deg)" }, { transform: "rotateY(-165deg)" }],
			420,
			{ easing: "cubic-bezier(.3,.7,.4,1)" },
		);
		const c = fx.center(book);
		fx.screenFlash(top === "N" || top === "R" ? "#fff" : color, 420, 0.75);
		rays.classList.add("on");
		fx.ring(c, color, 260, 700);
		fx.burst(c, {
			n: top === "LR" ? 60 : 36,
			chars: ["●", "✦"],
			colors: [color, "#fff", "#ffe9a0"],
			speed: [160, 460],
			gravity: 0,
			dur: 1000,
			size: [4, 10],
		});
		await anim(
			opBook,
			[
				{ transform: "scale(1)", opacity: 1 },
				{ transform: "scale(1.8)", opacity: 0 },
			],
			420,
			{ easing: "ease-in" },
		);

		// ③「nパック目」と 光の 柱
		stage.innerHTML = `<div class="op-label" style="--rc:${color}"><span class="pillar p1"></span><span class="pillar p2"></span><span class="pillar p3"></span><b>${n + 1}パック目</b></div>`;
		const label = stage.querySelector(".op-label") as HTMLElement;
		await anim(
			label,
			[
				{ opacity: 0, transform: "scale(1.4)", filter: "blur(6px)" },
				{ opacity: 1, transform: "none", filter: "none" },
			],
			320,
		);
		await fx.wait(380);
		await anim(label, [{ opacity: 1 }, { opacity: 0 }], 220);

		// ④ 6枚が 六角形に ならぶ
		const box = stage.getBoundingClientRect();
		const { w, pts } = layout(box.width, box.height);
		const k = w / 64;
		stage.innerHTML = pack
			.map(
				(
					p,
					i,
				) => `<div class="oc g-${p.rarity}" data-i="${i}" style="--k:${k};--rc:${GLOW[p.rarity]}">
				<div class="oc-aura"></div>
				<div class="oc-in">
					<div class="oc-back"><span class="ob-frame"></span><span class="ob-star">✦</span></div>
					<div class="oc-front">${cardHtml(card(p.id))}${p.isNew ? `<span class="oc-new">NEW</span>` : ""}${p.gold ? `<span class="oc-gold">+${p.gold}G</span>` : ""}</div>
				</div>
			</div>`,
			)
			.join("");
		const cards = [...stage.querySelectorAll<HTMLElement>(".oc")];
		se.draw();
		await Promise.all(
			cards.map((el, i) =>
				anim(
					el,
					[
						{
							transform: `translate(-50%,-50%) translate(0px,0px) scale(${k * 0.2}) rotate(${(i - 2.5) * 40}deg)`,
							opacity: 0,
						},
						{
							transform: `translate(-50%,-50%) translate(${pts[i].x}px,${pts[i].y}px) scale(${k}) rotate(0deg)`,
							opacity: 1,
						},
					],
					420,
					{ delay: fx.ms(i * 70), easing: "cubic-bezier(.2,.9,.3,1.15)" },
				),
			),
		);
		rays.classList.remove("on");

		// ⑤ めくる（6枚 めくり終わるか スキップで つぎへ）
		const flipped = new Set<number>();
		let busy = Promise.resolve();
		let allOpen: () => void = () => undefined;
		const allDone = new Promise<void>((ok) => {
			allOpen = ok;
			wake = ok;
		});
		const flip = (i: number): Promise<void> => {
			if (flipped.has(i)) return busy;
			flipped.add(i);
			busy = busy
				.then(() => doFlip(cards[i], pack[i]))
				.then(() => {
					if (flipped.size === pack.length) allOpen();
				});
			return busy;
		};
		cards.forEach((el, i) => {
			el.onclick = () => {
				if (flipped.has(i)) showDetail(root, pack[i].id);
				else void flip(i);
			};
		});
		bottom.innerHTML = `<button class="big-btn" id="all">ぜんぶ めくる</button>`;
		const all = bottom.querySelector("#all") as HTMLElement;
		all.onclick = async () => {
			all.remove();
			for (let i = 0; i < pack.length; i++) {
				if (skipped) return;
				if (!flipped.has(i)) await flip(i);
			}
		};
		await allDone;
		if (skipped) break;
		const last = n === packs.length - 1;
		bottom.innerHTML = `<button class="big-btn" id="next">${last ? (packs.length > 1 ? "けっかを 見る" : "OK") : `つぎの パック（${n + 2}/${packs.length}）`}</button>`;
		await waitTap(bottom.querySelector("#next") as HTMLElement);
	}

	// ⑥ まとめ（10パックか スキップ）
	if (packs.length > 1 || skipped)
		await summary(root, stage, bottom, count, packs);
	await anim(root, [{ opacity: 1 }, { opacity: 0 }], 260);
	root.remove();
	fx.clearFx();
};

/** 1枚 めくる */
const doFlip = async (el: HTMLElement, p: Pull): Promise<void> => {
	const d = card(p.id);
	const inner = el.querySelector(".oc-in") as HTMLElement;
	const c = fx.center(el);
	if (p.rarity === "LR") {
		// ためて ふるえる → 光が まわる
		el.classList.add("charge");
		se.whoosh();
		await anim(
			inner,
			[
				{ transform: "rotateY(0) scale(1)" },
				{ transform: "rotateY(0) scale(1.08) translateX(-2px)", offset: 0.2 },
				{ transform: "rotateY(0) scale(1.08) translateX(2px)", offset: 0.4 },
				{ transform: "rotateY(0) scale(1.08) translateX(-2px)", offset: 0.6 },
				{ transform: "rotateY(0) scale(1.08) translateX(2px)", offset: 0.8 },
				{ transform: "rotateY(0) scale(1.1)" },
			],
			620,
			{ easing: "linear" },
		);
	}
	if (p.rarity !== "N") se.reveal();
	else se.pick();
	await anim(
		inner,
		[
			{ transform: `rotateY(0deg) scale(${p.rarity === "LR" ? 1.1 : 1})` },
			{ transform: "rotateY(180deg) scale(1)" },
		],
		p.rarity === "LR" ? 520 : 300,
		{ easing: "cubic-bezier(.4,0,.2,1)" },
	);
	el.classList.remove("charge");
	el.classList.add("open");
	const color = GLOW[p.rarity];
	if (p.rarity === "R") {
		fx.burst(c, {
			n: 10,
			chars: ["✦"],
			colors: [color, "#fff"],
			speed: [50, 140],
			gravity: 0,
			dur: 500,
		});
	} else if (p.rarity === "SR") {
		se.buff();
		fx.ring(c, color, 150, 520);
		fx.burst(c, {
			n: 22,
			chars: ["✦", "★"],
			colors: [color, "#fff", "#ffd76a"],
			speed: [80, 240],
			gravity: 0,
			dur: 700,
		});
	} else if (p.rarity === "LR") {
		se.legend();
		fx.screenFlash("#ffd76a", 360, 0.7);
		fx.ring(c, "#ffd76a", 260, 800);
		fx.burst(c, {
			n: 50,
			chars: ["★", "✦", "●"],
			colors: ["#ffd76a", "#fff", "#ff9a3c", "#ff7ad9", "#86b8ff"],
			speed: [120, 380],
			gravity: 60,
			dur: 1300,
		});
		// キャラの 絵が すべりこむ カットイン（召喚と 同じ 動き）
		await fx.wait(260);
		await fx.summonCutin(
			artImg(d.id, "ca-img", true),
			esc(d.name),
			`★レジェンドレア　${p.isNew ? "NEW!" : `+${p.gold}G`}`,
			clsColor(d),
			innerHeight / 2,
			true,
		);
	}
	if (p.gold) {
		se.coin();
		fx.floatText({ x: c.x, y: c.y - 20 }, `+${p.gold}G`, "gold");
	}
};

/** めくった カードを 大きく 見る */
const showDetail = (root: HTMLElement, id: string) => {
	const d = card(id);
	const box = document.createElement("div");
	box.className = "op-detail";
	box.innerHTML = `<div class="od-card">${bigCardHtml(d)}</div><p>タッチで もどる</p>`;
	root.appendChild(box);
	se.pick();
	box.onclick = () => box.remove();
	(box.querySelector(".od-card") as HTMLElement).animate(
		[
			{ transform: "scale(.5) rotateY(90deg)", opacity: 0 },
			{ transform: "scale(1.5)", opacity: 1 },
		],
		{ duration: 240, easing: "cubic-bezier(.2,.9,.3,1.2)", fill: "both" },
	);
};

/** 引いた カードの まとめ */
const summary = async (
	root: HTMLElement,
	stage: HTMLElement,
	bottom: HTMLElement,
	count: HTMLElement,
	packs: Pull[][],
): Promise<void> => {
	const all = packs
		.flat()
		.sort(
			(a, b) =>
				rarityRank(b.rarity) - rarityRank(a.rarity) ||
				Number(b.isNew) - Number(a.isNew) ||
				card(a.id).cost - card(b.id).cost,
		);
	const gold = all.reduce((s, p) => s + p.gold, 0);
	const n = (r: Rarity) => all.filter((p) => p.rarity === r).length;
	count.textContent = "けっか";
	(root.querySelector("#op-skip") as HTMLElement).style.visibility = "hidden";
	root.querySelector(".op-rays")?.classList.add("on");
	stage.innerHTML = `<div class="op-sum">
		<p class="sum-head">${RARITY_ORDER.slice()
			.reverse()
			.map((r) => `<b class="rt rt-${r}">${r}</b>×${n(r)}`)
			.join("　")}${gold ? `　${coin}+${gold}G` : ""}</p>
		<div class="sum-grid">${all
			.map(
				(p, i) =>
					`<div class="sum-cell${p.rarity === "LR" ? " lr" : ""}" style="--d:${Math.min(i, 40) * 30}ms" data-id="${p.id}">${cardHtml(card(p.id))}${p.isNew ? `<span class="oc-new">NEW</span>` : ""}${p.gold ? `<span class="oc-gold">+${p.gold}G</span>` : ""}</div>`,
			)
			.join("")}</div>
	</div>`;
	for (const el of stage.querySelectorAll<HTMLElement>(".sum-cell"))
		el.onclick = () => showDetail(root, el.dataset.id as string);
	if (n("LR")) {
		se.legend();
		fx.screenFlash("#ffd76a", 300, 0.4);
	} else se.reveal();
	bottom.innerHTML = `<button class="big-btn" id="ok">OK</button>`;
	await tap(bottom.querySelector("#ok") as HTMLElement);
};
