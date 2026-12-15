// カードパック：ショップと開封の演出。
// 開封の流れはもとのゲームをまねた（くわしくは RESEARCH.md）：
// 星空にうかぶカードパック→「タッチであける」→パックがふるえて上の帯がやぶれ、光と玉があふれる→
// 「1パック目」の光の柱→裏むきの6枚が六角形にならび、光るカードの色が変わる→タッチで1枚ずつめくる。
// 裏の光はライバルズとおなじ（白はレア、青はスーパーレア、オレンジはレジェンドレア）。
// レジェンドレアはときどき白や光なしで伏せてあり、めくると（光なしなら魔法陣が出て）オレンジに変わる。
// レジェンドレアはゆっくり開き、光がまわって、キャラの絵のカットインが入る。

import { artImg, artUrl, bigArtUrl, warmArt } from "./art";
import { card, type Rarity } from "./engine";
import * as fx from "./fx";
import {
	CHARGE_MAX,
	openPack,
	PACK_PRICE,
	PACK_SIZE,
	PACKS,
	type PackKind,
	type Profile,
	type Pull,
	packCards,
	RARITY_LABEL,
	RARITY_NAME,
	RARITY_ORDER,
	RATES,
	ticketName,
} from "./save";
import { se } from "./sound";
import { bigCardHtml, cardHtml, clsColor, esc, relatedHtml } from "./view";
import { openCardInfo } from "./wiki";

type Pay = "gold" | "ticket";

/** レアリティごとの裏の光の色（ライバルズとおなじ：白はレア、青はスーパーレア、オレンジはレジェンドレア） */
const GLOW: Record<Rarity, string> = {
	N: "#cfd6e6",
	R: "#ffffff",
	SR: "#4ca4ff",
	LR: "#ff8a1c",
};

/**
 * 裏で見せるレアリティ。レジェンドレアはときどき白（レア）や光なしで伏せておき、
 * めくるときにオレンジに変わる（ライバルズの「白く光るカードがオレンジに光ってゆっくり開く」「魔法陣」）
 */
const disguise = (p: Pull): Rarity => {
	if (p.rarity !== "LR") return p.rarity;
	const r = Math.random();
	return r < 0.25 ? "R" : r < 0.4 ? "N" : "LR";
};

const rarityRank = (r: Rarity) => RARITY_ORDER.indexOf(r);

/**
 * パックの表紙（パックごとに色・柄・ロゴ・キャラがちがう）。
 * cast は [まんなか, 左, 右]。基本パックはレジェンドレアから3体えらぶ
 */
const COVER: Record<
	PackKind,
	{ logo: string; kicker: string; code: string; tag: string; cast?: string[] }
> = {
	base: {
		logo: "星札",
		kicker: "STAR CARDS",
		code: "BASE SET",
		tag: "基本パック",
	},
	inmu: {
		logo: "淫夢",
		kicker: "MIDSUMMER NIGHT",
		code: "EX-01",
		tag: "拡張パック 第1弾",
		cast: ["im_yajuu", "im_mur", "im_kmr"],
	},
	cookie: {
		logo: "クッキー☆",
		kicker: "COOKIE PARTY",
		code: "EX-02",
		tag: "拡張パック 第2弾",
		cast: ["ck_knn", "ck_alc", "ck_rrm"],
	},
};

/**
 * カードパック（上下をギザギザに圧着したホイルの袋）。開封では上の圧着（.pk-crimp.t）をやぶる。
 * 表：パックごとの柄（.pk-bg）・回る光・3体のキャラ（まんなかが大きく、左右はうしろ）・ロゴ・枚数のバッジ・きらめき・ホロ
 */
const packHtml = (cast: string[], kind: PackKind, extra = ""): string => {
	const c = COVER[kind];
	const [mid, left, right] = cast;
	const img = (id: string, cls: string) =>
		id
			? `<img class="pk-hero ${cls}" src="${cls === "c" ? bigArtUrl(card(id)) : artUrl(id)}" alt="" draggable="false">`
			: "";
	return `
	<div class="pack pk-${kind} ${extra}">
		<div class="pk-face">
			<div class="pk-bg"></div>
			<div class="pk-rays"></div>
			${img(left, "l")}${img(right, "r")}
			<div class="pk-glow"></div>
			${img(mid, "c")}
			<div class="pk-spark"></div>
			<div class="pk-logo"><small>星札デュエル</small><b>${c.logo}</b><i>${c.kicker}</i></div>
			<div class="pk-burst"><b>${PACK_SIZE}</b>枚入</div>
			<div class="pk-set"><span>${c.code}</span><span>${c.tag}</span></div>
			<div class="pk-holo"></div>
			<div class="pk-pillow"></div>
		</div>
		<div class="pk-crimp b"></div>
		<div class="pk-crimp t"><span>✂ OPEN</span></div>
		<div class="pk-light"></div>
	</div>`;
};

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
	let kind: PackKind = "base";
	/** パックごとの表紙のキャラ（基本パックはレジェンドレアから3体） */
	const heroes = Object.fromEntries(
		PACKS.map((p) => {
			const l = packCards(p.kind)
				.filter((d) => d.legend)
				.map((d) => d.id)
				.sort(() => Math.random() - 0.5);
			return [p.kind, COVER[p.kind].cast ?? l.slice(0, 3)];
		}),
	) as Record<PackKind, string[]>;
	const draw = () => {
		const hero = heroes[kind];
		const pk = PACKS.find((p) => p.kind === kind) ?? PACKS[0];
		const left = CHARGE_MAX - prof.charge[kind];
		app.innerHTML = `<div class="shop">
			${skyHtml(50)}
			<header class="shop-top">
				<button class="mini" id="back">◀ ホーム</button>
				<span class="money">${coin}<b>${prof.gold}</b>G</span>
				<span class="money" title="${esc(ticketName(kind))}"><i class="tk-ic"></i><b>${prof.tickets[kind]}</b>枚</span>
			</header>
			<div class="pack-tabs">${PACKS.map((p) => `<button class="chip${p.kind === kind ? " on" : ""}" data-pk="${p.kind}">${esc(p.name)}</button>`).join("")}</div>
			<div class="shop-book">${packHtml(hero, kind, "idle")}<div class="bk-shadow"></div></div>
			<p class="pack-name">${esc(pk.name)}<small>${esc(pk.desc)}。1パック${PACK_SIZE}枚（6枚目はレア以上）</small></p>
			<div class="charge${left <= 1 ? " full" : ""}">
				<span class="ch-label">レジェンドレアチャージ</span>
				<span class="gauge"><i style="width:${((prof.charge[kind] / (CHARGE_MAX - 1)) * 100).toFixed(1)}%"></i></span>
				<small>${left <= 1 ? "次のパックでレジェンドレア確定" : `あと${left}パックでレジェンドレア確定`}</small>
			</div>
			<div class="buy">
				${prof.tickets[kind] > 0 ? `<button class="buy-btn tk" id="tk"><b>無料チケットで<wbr>1パック</b><small>${esc(ticketName(kind))} のこり${prof.tickets[kind]}枚</small></button>` : ""}
				${prof.tickets[kind] > 1 ? `<button class="buy-btn tk" id="tkall"><b>無料チケットで<wbr>${Math.min(prof.tickets[kind], 10)}パック</b><small>まとめて使う</small></button>` : ""}
				<button class="buy-btn" id="one"${prof.gold < PACK_PRICE ? " disabled" : ""}><b>1パック</b><small>${coin}${PACK_PRICE}G</small></button>
				<button class="buy-btn ten" id="ten"${prof.gold < PACK_PRICE * 10 ? " disabled" : ""}><b>10パック</b><small>${coin}${PACK_PRICE * 10}G</small></button>
			</div>
			<p class="shop-note"><button class="link" id="rates">提供割合</button></p>
		</div><div id="overlay"></div>`;
		const q = (s: string) => app.querySelector(s) as HTMLElement | null;
		(q("#back") as HTMLElement).onclick = back;
		const buy = (n: number, pay: Pay) => {
			if (pay === "ticket") prof.tickets[kind] -= n;
			else prof.gold -= PACK_PRICE * n;
			// さきに中身をきめて保存する（開封のとちゅうで閉じてもカードはのこる）
			const packs = Array.from({ length: n }, () => openPack(prof, kind));
			save();
			warmArt(packs.flat().map((p) => p.id));
			se.coin();
			void openSeq(app, packs, hero, kind).then(draw);
		};
		const on = (id: string, f: () => void) => {
			const b = q(id);
			if (b) b.onclick = f;
		};
		on("#tk", () => buy(1, "ticket"));
		// チケットを何枚も持っているときは、まとめて（10枚まで）使える
		on("#tkall", () => buy(Math.min(prof.tickets[kind], 10), "ticket"));
		on("#one", () => buy(1, "gold"));
		on("#ten", () => buy(10, "gold"));
		on("#rates", () => showRates(app, kind));
		for (const b of app.querySelectorAll<HTMLElement>("[data-pk]"))
			b.onclick = () => {
				kind = b.dataset.pk as PackKind;
				se.pick();
				draw();
			};
	};
	draw();
};

/** 提供割合 */
const showRates = (app: HTMLElement, kind: PackKind) => {
	const ov = app.querySelector("#overlay") as HTMLElement;
	const all = packCards(kind);
	const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
	ov.innerHTML = `<div class="modal rates">
		<h2>提供割合（${esc(PACKS.find((p) => p.kind === kind)?.name ?? "")}）</h2>
		<table>
			<tr><th></th><th>1〜5枚目</th><th>6枚目</th><th>種類</th></tr>
			${RARITY_ORDER.slice()
				.reverse()
				.map(
					(r) =>
						`<tr><td><b class="rt rt-${r}">${RARITY_LABEL[r]}</b> ${RARITY_NAME[r]}</td><td>${pct(RATES.normal[r])}</td><td>${RATES.sure[r] ? pct(RATES.sure[r]) : "-"}</td><td>${all.filter((d) => d.rarity === r).length}</td></tr>`,
				)
				.join("")}
		</table>
		<p class="small">レジェンドレアが${CHARGE_MAX - 1}パック続けて出なかったときは、次のパックで必ず1枚出ます（チャージはパックの種類ごとに数えます）。</p>
		<h3>レジェンドレア</h3>
		<div class="rate-cards">${all
			.filter((d) => d.legend)
			.map(
				(d) => `<div class="rate-card" data-id="${d.id}">${cardHtml(d)}</div>`,
			)
			.join("")}</div>
		<p class="small">カードをタッチすると詳細を見られます。</p>
		<button class="big-btn" id="close">閉じる</button>
	</div>`;
	for (const el of ov.querySelectorAll<HTMLElement>(".rate-card"))
		el.onclick = () => showDetail(ov, el.dataset.id as string);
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

/**
 * パックを輪の中に入れて、まわりを光の玉が回る（土星の輪のように少しかたむける）。
 * 下の半分が手前、上の半分が奥。奥の玉は小さく暗くして、パックのうしろを通す。
 */
const orbit = (wrap: HTMLElement, pw: number): void => {
	const rx = pw * 0.73;
	const ry = rx * 0.35;
	const tilt = (-10 * Math.PI) / 180;
	const steps = 36;
	const frames: Keyframe[] = Array.from({ length: steps + 1 }, (_, j) => {
		const a = (j / steps) * Math.PI * 2;
		const x0 = Math.cos(a) * rx;
		const y0 = Math.sin(a) * ry;
		const x = x0 * Math.cos(tilt) - y0 * Math.sin(tilt);
		const y = x0 * Math.sin(tilt) + y0 * Math.cos(tilt);
		const front = Math.sin(a);
		return {
			transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(0.7 + 0.3 * front).toFixed(2)})`,
			opacity: 0.7 + 0.3 * front,
			zIndex: front > 0 ? 2 : 0,
		};
	});
	for (let k = 0; k < 10; k++) {
		const d = document.createElement("i");
		wrap.appendChild(d);
		d.animate(frames, { duration: 3600, iterations: Infinity, delay: -k * 360 });
	}
};

/** 六角形のならび（たて長の画面はたての六角形） */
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
	hero: string[],
	kind: PackKind,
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
	/** タッチかスキップをまつ */
	const waitTap = (el: HTMLElement) =>
		new Promise<void>((ok) => {
			wake = ok;
			void tap(el).then(ok);
		});
	await anim(root, [{ opacity: 0 }, { opacity: 1 }], 300);

	for (let n = 0; n < packs.length && !skipped; n++) {
		const pack = packs[n];
		const shown = pack.map(disguise);
		// パックの光は、裏で見せるいちばん上のレアリティ（伏せたレジェンドレアは明かさない）
		const top = shown.reduce<Rarity>(
			(m, r) => (rarityRank(r) > rarityRank(m) ? r : m),
			"N",
		);
		const color = GLOW[top];
		count.textContent =
			packs.length > 1 ? `${n + 1} / ${packs.length}パック` : "";
		rays.style.setProperty("--rc", color);
		rays.classList.remove("on");
		bottom.innerHTML = "";

		// ① パックがうかぶ
		stage.innerHTML = `<div class="op-book">${packHtml(hero, kind)}<div class="bk-sparkles"></div></div><p class="op-touch">タッチであける</p>`;
		const opBook = stage.querySelector(".op-book") as HTMLElement;
		const book = stage.querySelector(".pack") as HTMLElement;
		orbit(
			stage.querySelector(".bk-sparkles") as HTMLElement,
			book.offsetWidth,
		);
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

		// ② ふるえて、上の帯をやぶる
		(stage.querySelector(".op-touch") as HTMLElement).remove();
		opBook.classList.remove("float");
		se.whoosh();
		await anim(
			book,
			[
				{ transform: "rotate(0) scale(1)" },
				{ transform: "rotate(-4deg) scale(1.04)" },
				{ transform: "rotate(4deg) scale(1.06)" },
				{ transform: "rotate(-3deg) scale(1.08)" },
				{ transform: "rotate(2deg) scale(1.1)" },
				{ transform: "rotate(0) scale(1.1)" },
			],
			520,
			{ easing: "linear" },
		);
		book.style.transform = "scale(1.1)";
		const tear = book.querySelector(".pk-crimp.t") as HTMLElement;
		book.style.setProperty("--lc", color);
		book.classList.add("lit");
		(top === "LR" ? se.legend : top === "SR" ? se.buff : se.reveal)();
		await anim(
			tear,
			[
				{ transform: "none", opacity: 1 },
				{
					transform: "translate(25%, -30%) rotate(14deg)",
					opacity: 1,
					offset: 0.35,
				},
				{ transform: "translate(140%, -120%) rotate(40deg)", opacity: 0 },
			],
			480,
			{ easing: "cubic-bezier(.3,.6,.4,1)" },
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

		// ③「nパック目」と光の柱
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

		// ④ 6枚が六角形にならぶ
		const box = stage.getBoundingClientRect();
		const { w, pts } = layout(box.width, box.height);
		const k = w / 64;
		stage.innerHTML = pack
			.map(
				(
					p,
					i,
				) => `<div class="oc g-N" data-i="${i}" style="--k:${k};--rc:${GLOW[shown[i]]}">
				<div class="oc-aura"></div>
				<div class="oc-in">
					<div class="oc-back"><span class="ob-frame"></span><span class="ob-star">✦</span></div>
					<div class="oc-front${p.premium ? " premium" : ""}">${cardHtml(card(p.id))}${p.isNew ? `<span class="oc-new">NEW</span>` : ""}${p.premium ? `<span class="oc-prem">プレミアム</span>` : ""}</div>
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

		// ④' 並んだカードの色が変わる（光るものだけ、ひとつずつ）
		for (let i = 0; i < pack.length; i++) {
			const r = shown[i];
			if (r === "N" || skipped) continue;
			await fx.wait(r === "LR" ? 380 : 200);
			cards[i].classList.replace("g-N", `g-${r}`);
			(r === "LR" ? se.legend : r === "SR" ? se.buff : se.reveal)();
			const c = fx.center(cards[i]);
			fx.ring(c, GLOW[r], r === "LR" ? 160 : 90, 480);
			if (r !== "R")
				fx.burst(c, {
					n: r === "LR" ? 30 : 14,
					chars: ["✦", "●"],
					colors: [GLOW[r], "#fff"],
					speed: [60, r === "LR" ? 260 : 160],
					gravity: 0,
					dur: 600,
					size: [3, 7],
				});
		}

		// ⑤ めくる（6枚めくり終わるかスキップでつぎへ）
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
				.then(() => doFlip(cards[i], pack[i], shown[i]))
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
		bottom.innerHTML = `<button class="big-btn" id="all">すべてめくる</button>`;
		const all = bottom.querySelector("#all") as HTMLElement;
		// 光っていないカードだけめくる。光るカードは自分でタッチしてめくる
		all.onclick = async () => {
			all.remove();
			for (let i = 0; i < pack.length; i++) {
				if (skipped) return;
				if (!flipped.has(i) && shown[i] === "N") await flip(i);
			}
			if (flipped.size < pack.length && !skipped)
				bottom.innerHTML = `<p class="op-hint">光るカードをタッチ！</p>`;
		};
		await allDone;
		if (skipped) break;
		const last = n === packs.length - 1;
		bottom.innerHTML = `<button class="big-btn" id="next">${last ? (packs.length > 1 ? "結果を見る" : "OK") : `次のパック（${n + 2}/${packs.length}）`}</button>`;
		await waitTap(bottom.querySelector("#next") as HTMLElement);
	}

	// ⑥ まとめ（10パックかスキップ）
	if (packs.length > 1 || skipped)
		await summary(root, stage, bottom, count, packs);
	await anim(root, [{ opacity: 1 }, { opacity: 0 }], 260);
	root.remove();
	fx.clearFx();
};

/** 1枚めくる（shown は裏で見せていたレアリティ） */
const doFlip = async (
	el: HTMLElement,
	p: Pull,
	shown: Rarity,
): Promise<void> => {
	const d = card(p.id);
	const inner = el.querySelector(".oc-in") as HTMLElement;
	const c = fx.center(el);
	if (p.rarity === "LR" && shown !== "LR") {
		// 伏せていたレジェンドレア：光っていなければ魔法陣が出て、白く光っていればそのまま、オレンジに変わる
		if (shown === "N") {
			const mc = document.createElement("div");
			mc.className = "oc-circle";
			el.prepend(mc);
			se.whoosh();
			await anim(
				mc,
				[
					{ transform: "scale(0) rotate(0deg)", opacity: 0 },
					{ transform: "scale(1) rotate(180deg)", opacity: 1 },
				],
				700,
				{ easing: "cubic-bezier(.2,.8,.3,1)" },
			);
		}
		el.style.setProperty("--rc", GLOW.LR);
		el.classList.remove(`g-${shown}`);
		el.classList.add("g-LR");
		se.legend();
		fx.screenFlash(GLOW.LR, 300, 0.5);
		fx.ring(c, GLOW.LR, 200, 600);
		await fx.wait(380);
	}
	if (p.rarity === "LR") {
		// ためてふるえる→光がまわる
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
		// レジェンドレアはゆっくり開く
		p.rarity === "LR" ? 1100 : 300,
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
		// キャラの絵がすべりこむカットイン（召喚と同じ動き）
		await fx.wait(260);
		await fx.summonCutin(
			artImg(d.id, "ca-img", true),
			esc(d.name),
			`★レジェンドレア${p.isNew ? "　NEW!" : ""}`,
			clsColor(d),
			innerHeight / 2,
			true,
		);
	}
};

/** めくったカードを大きく見る */
const showDetail = (root: HTMLElement, id: string) => {
	const d = card(id);
	const box = document.createElement("div");
	box.className = "op-detail";
	box.innerHTML = `<button class="dd-x" aria-label="閉じる">×</button><div class="od-card">${bigCardHtml(d)}</div>${relatedHtml(d)}<p>タッチで戻る</p>`;
	root.appendChild(box);
	se.pick();
	box.onclick = (e) => {
		const rel = (e.target as HTMLElement).closest<HTMLElement>("[data-rel]");
		if (rel) openCardInfo(rel.dataset.rel as string);
		else box.remove();
	};
	(box.querySelector(".od-card") as HTMLElement).animate(
		[
			{ transform: "scale(.5) rotateY(90deg)", opacity: 0 },
			{ transform: "scale(1.5)", opacity: 1 },
		],
		{ duration: 240, easing: "cubic-bezier(.2,.9,.3,1.2)", fill: "both" },
	);
};

/** 引いたカードのまとめ */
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
	const n = (r: Rarity) => all.filter((p) => p.rarity === r).length;
	count.textContent = "結果";
	(root.querySelector("#op-skip") as HTMLElement).style.visibility = "hidden";
	root.querySelector(".op-rays")?.classList.add("on");
	stage.innerHTML = `<div class="op-sum">
		<p class="sum-head">${RARITY_ORDER.slice()
			.reverse()
			.map((r) => `<b class="rt rt-${r}">${RARITY_LABEL[r]}</b>×${n(r)}`)
			.join("　")}</p>
		<div class="sum-grid">${all
			.map(
				(p, i) =>
					`<div class="sum-cell${p.rarity === "LR" ? " lr" : ""}" style="--d:${Math.min(i, 40) * 30}ms" data-id="${p.id}">${cardHtml(card(p.id))}${p.isNew ? `<span class="oc-new">NEW</span>` : ""}${p.premium ? `<span class="oc-prem">プレミアム</span>` : ""}</div>`,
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
