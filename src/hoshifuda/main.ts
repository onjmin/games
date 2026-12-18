// 星札デュエル：画面（タイトル・対戦・図鑑）。ルールは engine.ts、CPUは ai.ts、演出の道具は fx.ts。
// 操作はタップ（クリック）かドラッグ：手札→マス／ねらう相手、ユニット→攻撃する相手。
//
// 演出のしくみ：engine が出来事（Ev）ごとにその直後の状態（snap）をのこすので、
// play() が1つずつ盤面を描きなおしながら動きをつける（召喚のカットイン・とびかかり・くだけるなど）。
// 描いている状態は vg（view game）。ふだんは本物の g と同じ。

import "./style.css";
import {
	audioReady,
	bgm,
	isMuted,
	preloadBgm,
	setMuted,
	unlockAudio,
} from "../shared/audio";
import { chooseAction, chooseMulligan, LEVEL_NAME, type Level } from "./ai";
import { arenaCpu, recordArena, renderArena, staleArena } from "./arena";
import { artImg, artUrl, bigArtUrl, leaderUrl, warmArt } from "./art";
import { CARD_LIST, DECKS, LEADERS, leaderOf, SKILLS } from "./cards";
import { downloadReplay, renderChannel } from "./channel";
import type { CustomHost } from "./custom";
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
	SUMMON_ORDER,
	TURN_MS,
	type Unit,
} from "./engine";
import * as fx from "./fx";
import { type GiName, gi } from "./icons";
import {
	ARENA_BGM,
	BATTLE_BGM,
	legendBgm,
	legendFiles,
	legendTheme,
	storyBgm,
	TITLE_BGM,
	voices,
} from "./music";
import {
	canApply,
	KIND_NAME,
	newReplay,
	type Replay,
	saveMine,
} from "./replay";
import {
	applyJobXp,
	applyRank,
	cpuFor,
	DECK_SIZE,
	deckProblem,
	GIFT_DAYS,
	type Gift,
	type GiftItem,
	giftLimit,
	giftName,
	JOB_LV_MAX,
	type JobResult,
	jobNeed,
	jobReward,
	LEGEND_TIER,
	LOGIN_REWARDS,
	loadProfile,
	loginBonus,
	newSeason,
	ordLabel,
	ordTier,
	PACKS,
	type PackKind,
	playDeck,
	pruneGifts,
	type Rank,
	type RankResult,
	rankLabel,
	receiveAll,
	receiveGift,
	type SeasonEnd,
	saveProfile,
	seasonName,
	seasonPeak,
	starterDeck,
	streakBonus,
	TIERS,
	ticketName,
	ticketTotal,
	usingDeck,
	WIN_GOLD,
} from "./save";
import { renderShop } from "./shop";
import { se } from "./sound";
import {
	chapterBgm,
	chapterOf,
	foeName,
	giveReward,
	playScene,
	renderStory,
	rewardText,
	type StoryRun,
	storyDeck,
} from "./story";
import {
	bigCardHtml,
	cardHtml,
	cardText,
	clsColor,
	esc,
	typeName,
	unitMarksHtml,
	unitPeekHtml,
	weaponPeekHtml,
} from "./view";
import {
	effectVoice,
	resultVoice,
	summonVoice,
	transformVoice,
	unitAt,
	unitVoice,
} from "./voice";
import { renderWiki } from "./wiki";

const app = document.querySelector("#app") as HTMLElement;
const SETTINGS_KEY = "hoshifuda:settings";

interface Settings {
	me: Cls;
	cpu: Cls | "random";
	level: Level;
	/** 演出の時間の倍率（1＝ふつう・0.55＝はやい） */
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
// 演出の速さは「ふつう（1）」と「はやい（0.55）」の2つだけ。こわれた値で演出が消えないように
settings.speed = settings.speed < 1 ? 0.55 : 1;
/** ゴールド・カード・デッキ・ランク（save.ts） */
const prof = loadProfile();
// 使用デッキがなければ、前に対戦でえらんでいたリーダー（settings.me）で作る
usingDeck(prof, settings.me);
const mainCls = (): Cls => usingDeck(prof, settings.me).cls;
const saveProf = () => saveProfile(prof);

addEventListener("pointerdown", () => unlockAudio());

/** オリカの召喚ボイス */
const playVoice = (src: string) => {
	if (isMuted()) return;
	const a = new Audio(src);
	a.volume = 0.9;
	a.play().catch(() => {});
};

// ───────── カードの説明 ─────────

const describe = (d: CardDef, cost = d.cost): string => {
	const stat =
		d.type === "unit"
			? ` ${d.atk}/${d.hp}`
			: d.type === "weapon"
				? ` 攻撃${d.atk}・${d.dur}回`
				: "";
	return `<b style="color:${clsColor(d)}">${esc(d.name)}</b> <small>${cost}MP ${typeName(d)}${stat}${d.legend ? " ★レジェンド" : ""}</small><br>${esc(cardText(d) || "（効果なし）")}`;
};

// ───────── ホーム ─────────

/** ランクのしるし（盾と宝石。レジェンドは翼つき） */
const emblemHtml = (tier: number, extra = ""): string =>
	`<span class="emblem e${tier} ${extra}" style="--tc:${TIERS[tier].color}"><span class="em-wing l"></span><span class="em-wing r"></span><span class="em-body"><span class="em-gem"></span></span></span>`;

const starsHtml = (r: Rank): string => {
	if (r.tier >= LEGEND_TIER)
		return `<span class="rk-legend">★レジェンド${r.legendWins}勝</span>`;
	const n = TIERS[r.tier].stars;
	return `<span class="rk-stars">${Array.from({ length: n }, (_, k) => `<i class="${k < r.stars ? "on" : ""}">★</i>`).join("")}</span>`;
};

const moneyHtml = () =>
	`<span class="money"><i class="coin-ic"></i><b>${prof.gold}</b>G</span><span class="money" title="パックの無料チケット"><i class="tk-ic"></i><b>${ticketTotal(prof.tickets)}</b>枚</span>${prof.vouchers ? `<span class="money" title="引換券（好きなカード1枚と交換）"><i class="vc-ic"></i><b>${prof.vouchers}</b>枚</span>` : ""}`;

const LEGENDS = CARD_LIST.filter((d) => d.legend && !d.token);
/** 効果で出てくるカード（山札に入らない） */
const TOKEN_IDS = CARD_LIST.filter((d) => d.token).map((d) => d.id);

/** ストーリーの画面（st があればその筋の章の一覧から） */
const openStory = (st?: StoryRun) => {
	matchId++;
	fx.clearFx();
	bgm(storyBgm("honobono"));
	renderStory(
		app,
		prof,
		showHome,
		(r) => {
			if (!deckReady()) return;
			// 対戦の前の会話
			warmArt([chapterOf(r).foe]);
			preloadBgm([storyBgm(chapterBgm(r, "battle"))]);
			void playScene(
				app,
				chapterOf(r).before,
				mainCls(),
				chapterOf(r).bg,
				chapterBgm(r, "before"),
			).then(() => void startMatch(false, undefined, r));
		},
		st && { story: st.story.id, plot: st.plot.id },
	);
};

/** ログインボーナスのチケットの絵（パックごとの色。n は枚数） */
const ticketHtml = (kind: PackKind, n: number, big = false) =>
	`<span class="lb-tk pk-${kind}${big ? " big" : ""}"><i>FREE</i><b>${esc(PACK_SHORT[kind])}</b><em>×${n}</em></span>`;
const PACK_SHORT: Record<PackKind, string> = {
	base: "星札",
	inmu: "淫夢",
	cookie: "クッキー☆",
};

/**
 * ログインボーナス（1日1回、パックの無料チケット）。7日分の枠をならべ、今日の枠にスタンプを押す。
 * 案内役は使用デッキのリーダー。タッチで閉じる（スキップで演出をとばす）
 */
const showLoginBonus = () => {
	const day = loginBonus(prof);
	if (day === null) return;
	saveProf();
	const r = LOGIN_REWARDS[day];
	const guide = leaderOf(mainCls());
	const ov = app.querySelector("#overlay") as HTMLElement;
	ov.innerHTML = `<div class="login-bonus">
		<button class="mini lb-skip">スキップ ▶▶</button>
		<div class="lb-panel">
			<div class="lb-head"><b>ログインボーナス</b><small>毎日もらえる パック無料チケット</small></div>
			<div class="lb-days">${LOGIN_REWARDS.map(
				(
					x,
					i,
				) => `<div class="lb-day${i < day ? " past" : ""}${i === day ? " now" : ""}${i === LOGIN_REWARDS.length - 1 ? " last" : ""}" style="--k:${i}">
					<span class="lb-dn">${i + 1}日目</span>
					${ticketHtml(x.kind, x.n)}
					<span class="lb-n">${x.n}枚</span>
					${i < day ? `<span class="lb-stamp">済</span>` : ""}
				</div>`,
			).join("")}</div>
		</div>
		<div class="lb-talk">
			<img class="lb-guide" src="${leaderUrl(guide.cls)}" alt="">
			<div class="lb-msg"><b class="lb-name">${esc(guide.name)}</b><p>毎日ログインすると、パックの無料チケットがもらえます！</p></div>
		</div>
		<p class="lb-close">タッチで閉じる</p>
	</div>`;
	const root = ov.firstElementChild as HTMLElement;
	const now = root.querySelector(".lb-day.now") as HTMLElement;
	const msg = root.querySelector(".lb-msg p") as HTMLElement;
	let stamped = false;
	let timer = 0;
	const stamp = () => {
		if (stamped) return;
		stamped = true;
		clearTimeout(timer);
		const st = document.createElement("span");
		st.className = "lb-stamp get";
		st.textContent = "GET";
		now.appendChild(st);
		st.animate(
			[
				{ transform: "rotate(-14deg) scale(3)", opacity: 0 },
				{ transform: "rotate(-14deg) scale(.9)", opacity: 1, offset: 0.7 },
				{ transform: "rotate(-14deg) scale(1)", opacity: 1 },
			],
			{ duration: 320, easing: "ease-in", fill: "both" },
		);
		se.slam();
		setTimeout(() => {
			fx.shake(now, 6, 260);
			const c = fx.center(now);
			fx.ring(c, "#ffcf4c", 120, 500);
			fx.burst(c, {
				n: 28,
				chars: ["★", "✦"],
				colors: ["#ffd76a", "#fff", "#9fe8ff"],
				speed: [100, 280],
				gravity: 160,
				dur: 1100,
				size: [6, 12],
			});
			se.coin();
			// もらったチケットを大きく見せる
			const big = document.createElement("div");
			big.className = "lb-get";
			big.innerHTML = `${ticketHtml(r.kind, r.n, true)}<p>${esc(ticketName(r.kind))}<br><b>${r.n}枚</b> GET！</p>`;
			root.appendChild(big);
			big.animate(
				[
					{
						transform: "translate(-50%,-50%) scale(.3) rotate(-20deg)",
						opacity: 0,
					},
					{
						transform: "translate(-50%,-50%) scale(1.1) rotate(4deg)",
						opacity: 1,
						offset: 0.7,
					},
					{ transform: "translate(-50%,-50%) scale(1) rotate(0)", opacity: 1 },
				],
				{ duration: 480, easing: "cubic-bezier(.2,.9,.3,1.3)", fill: "both" },
			);
			msg.textContent = `今日は「${ticketName(r.kind)}」を${r.n}枚プレゼント！ ホームのプレゼントから受け取って、ショップで1パック引いてみてくださいね。`;
			root.classList.add("done");
		}, 260);
	};
	timer = window.setTimeout(stamp, fx.ms(1100));
	const close = () => {
		ov.innerHTML = "";
		showHome();
	};
	(root.querySelector(".lb-skip") as HTMLElement).onclick = (e) => {
		e.stopPropagation();
		close();
	};
	root.onclick = () => {
		// 演出のとちゅうならスタンプまで進め、押したあとなら閉じる
		if (!stamped) stamp();
		else if (root.classList.contains("done")) close();
	};
};

/** 数字を0から数え上げる（data-n の数まで。数えるあいだ、ときどき音） */
const countUp = (els: HTMLElement[], dur: number, stopped: () => boolean) => {
	if (!els.length) return;
	const t0 = performance.now();
	const d = fx.ms(dur);
	let tick = 0;
	const step = (t: number) => {
		if (stopped()) return;
		const k = Math.min(1, (t - t0) / d);
		for (const el of els)
			el.textContent = String(
				Math.round(Number(el.dataset.n) * (1 - (1 - k) ** 3)),
			);
		if (k < 1) {
			if (t - tick > 70) {
				se.tick();
				tick = t;
			}
			requestAnimationFrame(step);
		}
	};
	requestAnimationFrame(step);
};

/**
 * シーズンの結果発表（月がかわって、はじめてホームを開いたとき。そのシーズンにランクマッチを遊んでいなければ出さない）。
 * 1枚目は表彰式：ドラムロールのあと、最高ランクのしるしが光の中からあらわれ、表彰状に判をおし、成績と報酬を数え上げる（報酬は最高ランクで決まるので、ここには最高ランクだけを出す）。
 * 2枚目は新しいシーズンの開幕：前のランクのしるしが消え、新しいランクのしるしが落ちてくる（シーズン終了時のランクはここに出す）。
 * 演出のとちゅうでタッチするとその枚のおわりまでとばし、おわっていれば次へ。見おわるまでは prof.seasonEnd にのこす
 */
const showSeasonEnd = (s: SeasonEnd, then: () => void) => {
	const { last, next } = s;
	const peak = seasonPeak(last);
	const pt = ordTier(peak);
	const peakName = ordLabel(peak);
	const games = last.sWin + last.sLose;
	const rate = games ? Math.round((last.sWin / games) * 100) : 0;
	const same = last.tier === next.tier && last.sub === next.sub;
	const num = (n: number) => `<em data-n="${n}">0</em>`;
	const gifts = s.gifts.length
		? `<div class="sn-gifts"><p>シーズン報酬</p><div class="sn-gift-list">${s.gifts
				.map((it) =>
					it.type === "gold"
						? `<span class="sn-gift"><i class="coin-ic"></i><b>${num(it.n)}G</b></span>`
						: `<span class="sn-gift">${giftIcon(it)}<b>${esc(giftName(it))}</b></span>`,
				)
				.join(
					"",
				)}</div><small>${gi("present")}プレゼントに届きました</small></div>`
		: "";
	const ov = overlay();
	ov.innerHTML = `<div class="season-end${pt >= LEGEND_TIER ? " legend" : ""}" style="--tc:${TIERS[pt].color}">
		<i class="sn-spot l"></i><i class="sn-spot r"></i>
		<button class="btn sn-skip">スキップ</button>
		<section class="sn-page sn-award">
			<div class="sn-title"><small>シーズン結果発表</small><h2>${seasonName(s.season)}シーズン</h2></div>
			<div class="sn-stage">
				<i class="sn-rays"></i>
				<span class="sn-laurel">${gi("laurels")}</span>
				<span class="sn-emb">${emblemHtml(pt)}</span>
			</div>
			<div class="sn-peak"><small>最高ランク</small><b>${peakName}</b></div>
			<div class="sn-cert">
				<h3>表彰状</h3>
				<p>あなたは${seasonName(s.season)}シーズンのランクマッチで<br><b>${peakName}</b>に到達しました<br>その健闘をたたえ ここに表彰します</p>
				<p class="sn-sign">星札デュエル</p>
				<i class="sn-seal">星札</i>
			</div>
			<div class="sn-stats">
				<span style="--i:0"><small>成績</small><b>${num(last.sWin)}勝${num(last.sLose)}敗</b></span>
				<span style="--i:1"><small>勝率</small><b>${num(rate)}%</b></span>
				${last.tier >= LEGEND_TIER ? `<span style="--i:2"><small>レジェンドで</small><b>${num(last.legendWins)}勝</b></span>` : ""}
			</div>
			${gifts}
		</section>
		<section class="sn-page sn-next${same ? " same" : ""}">
			<div class="sn-title"><small>新しいシーズン開幕</small><h2>${seasonName(next.season)}シーズン</h2></div>
			<div class="sn-swap" style="--tc:${TIERS[next.tier].color}">
				<i class="sn-rays"></i>
				${same ? "" : `<span class="sn-from">${emblemHtml(last.tier)}</span>`}
				<span class="sn-to">${emblemHtml(next.tier)}</span>
			</div>
			<b class="sn-start" style="--tc:${TIERS[next.tier].color}">${rankLabel(next)}からスタート</b>
			<p class="sn-move"><small>シーズン終了時</small>${rankLabel(last)}${same ? "（ランクはそのまま）" : ` ▶ ${rankLabel(next)}`}</p>
			<p class="sn-cheer">めざせ レジェンド！</p>
		</section>
		<p class="sn-tap">タッチで次へ</p>
	</div>`;
	const root = ov.firstElementChild as HTMLElement;
	const $ = (sel: string) => root.querySelector(sel) as HTMLElement;
	const award = $(".sn-award");
	const nextPage = $(".sn-next");
	const tapText = $(".sn-tap");
	let timers: number[] = [];
	const at = (t: number, f: () => void) => {
		timers.push(window.setTimeout(f, fx.ms(t)));
	};
	const stopTimers = () => {
		for (const t of timers) clearTimeout(t);
		timers = [];
	};
	/** 演出のとちゅう（タッチでとばす）か、見おわって次を待っているか */
	let playing = true;
	let page = 0;
	const step = (el: HTMLElement, ...cls: string[]) => el.classList.add(...cls);
	/** とばしたとき：その枚の動き（くりかえすものはのぞく）をすぐおわりの形に */
	const finish = (el: HTMLElement) => {
		for (const a of el.getAnimations({ subtree: true }))
			if (a.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY)
				a.finish();
	};
	const nums = (sel: string) => [
		...root.querySelectorAll<HTMLElement>(`${sel} em[data-n]`),
	];
	const ready = (text: string) => {
		stopTimers();
		playing = false;
		tapText.textContent = text;
		root.classList.add("tap");
	};

	// ── 1枚目：表彰式 ──
	let revealed = false;
	const reveal = () => {
		revealed = true;
		step(award, "a3");
		se.win();
		const c = fx.center($(".sn-emb"));
		fx.screenFlash(TIERS[pt].color, 500, 0.55);
		fx.ring(c, "#fff", 240, 650);
		fx.burst(c, {
			n: 36,
			chars: ["★", "✦"],
			colors: ["#ffd76a", "#fff", TIERS[pt].color],
			speed: [140, 340],
			gravity: 160,
			dur: 1400,
			size: [6, 12],
		});
		fx.confetti(pt >= LEGEND_TIER ? 120 : 70);
		if (pt >= LEGEND_TIER) at(450, se.fortune);
	};
	const stamp = () => {
		step(award, "a5");
		se.slam();
		const seal = $(".sn-seal");
		fx.ring(fx.center(seal), "#e0303a", 80, 420);
		fx.shake($(".sn-cert"), 4, 260);
	};
	const stats = () => {
		step(award, "a6");
		se.reveal();
		countUp(nums(".sn-stats"), 900, () => !root.isConnected || !playing);
	};
	const reward = () => {
		step(award, "a7");
		se.coin();
		const g = $(".sn-gifts");
		fx.burst(fx.center(g), {
			n: 20,
			chars: ["✦"],
			colors: ["#ffd76a", "#fff"],
			speed: [60, 180],
			gravity: 120,
			dur: 900,
			size: [5, 9],
			rise: true,
		});
		countUp(nums(".sn-gifts"), 800, () => !root.isConnected || !playing);
	};
	const endAward = () => {
		step(award, "a1", "a2", "a3", "a4", "a5", "a6", "a7");
		for (const el of nums(".sn-award")) el.textContent = el.dataset.n ?? "";
		ready("タッチで次へ");
	};
	const skipAward = () => {
		stopTimers();
		// とばしても、しるしがあらわれる瞬間の祝福はのこす
		if (!revealed) reveal();
		endAward();
		finish(award);
	};
	const startAward = () => {
		root.classList.remove("tap", "gate");
		se.whoosh();
		at(300, () => step(award, "a2"));
		// ドラムロール（だんだん速く）
		let roll = 500;
		for (let gap = 150; roll < 1600; gap = Math.max(36, gap * 0.82)) {
			at(roll, se.tick);
			roll += gap;
		}
		at(1650, reveal);
		at(2700, () => {
			step(award, "a4");
			se.draw();
		});
		at(3400, stamp);
		at(4000, stats);
		const hasGifts = s.gifts.length > 0;
		if (hasGifts) at(5100, reward);
		at(hasGifts ? 6000 : 5100, endAward);
	};
	step(award, "a1");
	// ページを開いてまだ一度も触れていないと音が出ないので、タッチで幕を開ける
	let gate = !audioReady();
	if (gate) {
		// しるしの影だけ見せて待つ
		step(award, "a2");
		tapText.textContent = "タッチで開く";
		root.classList.add("tap", "gate");
	} else startAward();

	// ── 2枚目：新しいシーズン ──
	const startNext = () => {
		page = 1;
		playing = true;
		root.classList.remove("tap");
		root.classList.add("p2");
		se.whoosh();
		step(nextPage, "b1");
		const to = $(".sn-to");
		const color = TIERS[next.tier].color;
		root.style.setProperty("--tc", color);
		if (same)
			at(1000, () => {
				step(nextPage, "b3");
				se.reveal();
				fx.ring(fx.center(to), color, 160, 550);
			});
		else {
			at(1100, () => {
				step(nextPage, "b2");
				se.glass();
			});
			at(1750, () => {
				step(nextPage, "b3");
				se.slam();
				fx.ring(fx.center(to), color, 180, 550);
				fx.burst(fx.center(to), {
					n: 22,
					chars: ["★"],
					colors: [color, "#fff"],
					speed: [100, 240],
					gravity: 140,
					dur: 1000,
					size: [5, 10],
				});
			});
		}
		at(same ? 1600 : 2400, () => {
			step(nextPage, "b4");
			se.cutStop();
		});
		at(same ? 2000 : 2800, () => ready("タッチで閉じる"));
	};
	const close = () => {
		stopTimers();
		prof.seasonEnd = null;
		saveProf();
		ov.innerHTML = "";
		then();
	};
	$(".sn-skip").onclick = (e) => {
		e.stopPropagation();
		close();
	};
	root.onclick = () => {
		if (gate) {
			gate = false;
			startAward();
		} else if (page === 0) {
			if (playing) skipAward();
			else startNext();
		} else if (playing) {
			step(nextPage, "b1", "b2", "b3", "b4");
			ready("タッチで閉じる");
			finish(nextPage);
		} else close();
	};
};

// ───────── プレゼント ─────────

const HOUR_MS = 60 * 60 * 1000;
/** のこり時間（あと6日・あと5時間・あと30分） */
const leftText = (ms: number): string =>
	ms >= 24 * HOUR_MS
		? `あと${Math.floor(ms / (24 * HOUR_MS))}日`
		: ms >= HOUR_MS
			? `あと${Math.floor(ms / HOUR_MS)}時間`
			: `あと${Math.max(1, Math.ceil(ms / 60000))}分`;

const giftIcon = (it: GiftItem): string =>
	it.type === "gold"
		? `<i class="coin-ic"></i>`
		: it.type === "ticket"
			? ticketHtml(it.pack, it.n)
			: `<i class="vc-ic"></i>`;

/** 受け取ったものをまとめた文（1200G・星札パック無料チケット 3枚 など） */
const gotText = (gs: Gift[]): string => {
	const sum = new Map<string, GiftItem>();
	for (const { item } of gs) {
		const key = item.type === "ticket" ? `t:${item.pack}` : item.type;
		const s = sum.get(key);
		sum.set(key, s ? { ...s, n: s.n + item.n } : { ...item });
	}
	return [...sum.values()].map(giftName).join("・");
};

const giftBtnInner = (): string =>
	`${gi("present")}${prof.gifts.length ? `<i class="badge">${prof.gifts.length}</i>` : ""}`;
const shopBadge = (): string =>
	ticketTotal(prof.tickets) ? `<i class="badge">無料</i>` : "";

/** ホームのゴールド・チケット・バッジを書きなおす（受け取ったあと） */
const refreshHome = () => {
	const m = document.querySelector(".top-money");
	if (m) m.innerHTML = moneyHtml();
	const gb = document.querySelector("#gift");
	if (gb) gb.innerHTML = giftBtnInner();
	const shop = document.querySelector("#shop");
	if (shop) {
		shop.querySelector(".badge")?.remove();
		shop.insertAdjacentHTML("beforeend", shopBadge());
	}
};

/** 受け取ったときの演出 */
const gotFx = (el: Element) => {
	se.coin();
	fx.burst(fx.center(el), {
		n: 18,
		chars: ["★", "✦"],
		colors: ["#ffd76a", "#fff", "#9fe8ff"],
		speed: [80, 220],
		gravity: 200,
		dur: 900,
		size: [5, 10],
	});
};

/** プレゼント（報酬の受け取り）。1通ずつ「受け取る」か「一括受け取り」。期限が切れたものは消える */
const openGifts = () => {
	const ov = overlay();
	let msg = "";
	const draw = () => {
		if (pruneGifts(prof)) saveProf();
		const now = Date.now();
		// 新しく届いたものから。同時に届いたものは届けた順
		const list = [...prof.gifts].sort((a, b) => b.at - a.at || a.id - b.id);
		ov.innerHTML = `<div class="modal gifts">
			<h2>${gi("present")} プレゼント</h2>
			<p class="small">受け取らないまま${GIFT_DAYS}日たつと消えます</p>
			${msg ? `<p class="gift-msg">${esc(msg)}</p>` : ""}
			<div class="gift-list">${
				list.length
					? list
							.map((g) => {
								const left = giftLimit(g) - now;
								return `<div class="gift" data-id="${g.id}">
					<span class="gift-ic">${giftIcon(g.item)}</span>
					<span class="gift-info"><b>${esc(giftName(g.item))}</b><small>${esc(g.from)}</small><small class="gift-left${left < 24 * HOUR_MS ? " soon" : ""}">${leftText(left)}</small></span>
					<button class="btn gift-get">受け取る</button>
				</div>`;
							})
							.join("")
					: `<p class="gift-empty">プレゼントはありません</p>`
			}</div>
			<button class="big-btn" id="gift-all" ${list.length ? "" : "disabled"}>一括受け取り</button>
			<button class="btn" id="gift-close">閉じる</button>
		</div>`;
		for (const row of ov.querySelectorAll<HTMLElement>(".gift")) {
			(row.querySelector(".gift-get") as HTMLElement).onclick = () => {
				const g = receiveGift(prof, Number(row.dataset.id));
				if (g) {
					saveProf();
					gotFx(row);
					msg = `${giftName(g.item)}を受け取りました`;
				}
				draw();
				refreshHome();
			};
		}
		const all = ov.querySelector("#gift-all") as HTMLElement;
		all.onclick = () => {
			const got = receiveAll(prof);
			if (!got.length) return;
			saveProf();
			gotFx(all);
			msg = `${gotText(got)}を受け取りました`;
			draw();
			refreshHome();
		};
		(ov.querySelector("#gift-close") as HTMLElement).onclick = () => {
			ov.innerHTML = "";
		};
	};
	draw();
};

const showHome = () => {
	matchId++;
	watching = null;
	fx.clearFx();
	bgm(TITLE_BGM, voices(TITLE_BGM));
	// 毎月シーズンがかわり、ランクがもどる
	const past = newSeason(prof);
	if (past) saveProf();
	if (staleArena(prof)) saveProf();
	// 受け取らないまま期限が切れたプレゼントは消える
	if (pruneGifts(prof)) saveProf();
	const r = prof.rank;
	const hero = LEGENDS[Math.floor(Math.random() * LEGENDS.length)];
	const cpu = cpuFor(r);
	app.innerHTML = `
	<div class="home">
		<div class="home-bg" style="--hc:${clsColor(hero)}"><div class="hb-rays"></div><img class="hb-hero" src="${bigArtUrl(hero)}" alt=""><div class="hb-fade"></div></div>
		<header class="home-top"><span class="top-money">${moneyHtml()}</span><button class="mini gift-btn" id="gift" aria-label="プレゼント">${giftBtnInner()}</button><button class="mini" id="mute" aria-label="音">${muteIcon()}</button></header>
		<h1 class="logo"><span>星札</span>デュエル</h1>
		<p class="hero-name">${esc(hero.name)}</p>
		<div class="rank-card" style="--tc:${TIERS[r.tier].color}">
			${emblemHtml(r.tier)}
			<div class="rk-info">
				<b class="rk-name">${rankLabel(r)}</b>
				${starsHtml(r)}
				<small>${past ? `新しいシーズン（前は${rankLabel(past.last)}）・` : ""}${r.streak >= 2 ? `${r.streak}連勝中・` : ""}${prof.win}勝${prof.lose}敗</small>
			</div>
		</div>
		${useDeckHtml()}
		<button class="big-btn" id="rank">ランクマッチ<small>相手：CPU（${LEVEL_NAME[cpu.level]}）・勝利で${WIN_GOLD.rank}G</small></button>
		<div class="home-grid">
			<button class="tile" id="shop"><span class="tile-ic">${gi("card-random")}</span>カードパック${shopBadge()}</button>
			<button class="tile" id="deck"><span class="tile-ic">${gi("poker-hand")}</span>デッキ${prof.fresh.length ? `<i class="badge new">NEW</i>` : ""}</button>
			<button class="tile" id="story"><span class="tile-ic">${gi("open-book")}</span>ストーリー</button>
			<button class="tile" id="free"><span class="tile-ic">${gi("sword-clash")}</span>フリー対戦</button>
			<button class="tile" id="arena"><span class="tile-ic">${gi("arena")}</span>闘技場${prof.arena ? `<i class="badge">${prof.arena.cls && prof.arena.picks.length >= 30 ? `${prof.arena.wins}勝${prof.arena.losses}敗` : "デッキ作り"}</i>` : ""}</button>
			<button class="tile" id="wiki"><span class="tile-ic">${gi("scroll-unfurled")}</span>図鑑・ルール</button>
			<button class="tile wide" id="channel"><span class="tile-ic">${gi("tv")}</span>バトルチャンネル<small>対戦のリプレイを見る</small></button>
		</div>
		<div class="row small">
			<label>演出 <select id="spd">
				<option value="1"${settings.speed >= 1 ? " selected" : ""}>ふつう</option>
				<option value="0.55"${settings.speed < 1 ? " selected" : ""}>はやい</option>
			</select></label>
			<a class="btn" href="${import.meta.env.BASE_URL}">ソフト棚へ</a>
			<button class="btn" id="credit">クレジット</button>
			${import.meta.env.DEV ? `<button class="btn" id="custom">オリカ作成</button>` : ""}
		</div>
	</div>
	<div id="overlay"></div>`;
	const q = (s: string) => app.querySelector(s) as HTMLElement;
	// ランクマッチは使用デッキですぐ始める（本家と同じく、デッキは対戦のたびにえらばない）
	q("#rank").onclick = () => {
		saveProf();
		if (!deckReady()) return;
		void startMatch(true);
	};
	q("#free").onclick = pickFree;
	q("#gift").onclick = openGifts;
	q("#arena").onclick = () => openArena();
	q("#channel").onclick = () => openChannel();
	q("#story").onclick = () => openStory();
	q("#usedeck").onclick = openDeck;
	// ログインボーナスはメイン画面を見せてから少しおいて出す（そのあいだに別の画面へ移ったら出さない）。
	// シーズンがおわっていたら、先にシーズンの結果発表
	const ov = q("#overlay");
	setTimeout(() => {
		if (!ov.isConnected || ov.childElementCount) return;
		const s = prof.seasonEnd;
		if (s)
			showSeasonEnd(s, () => {
				refreshHome();
				showLoginBonus();
			});
		else showLoginBonus();
	}, 900);
	q("#shop").onclick = () => renderShop(app, prof, saveProf, showHome);
	q("#deck").onclick = openDeck;
	q("#wiki").onclick = () => renderWiki(app, showHome);
	(q("#spd") as HTMLSelectElement).onchange = () => {
		settings.speed = Number((q("#spd") as HTMLSelectElement).value);
		saveJson(SETTINGS_KEY, settings);
	};
	q("#credit").onclick = () => {
		const ov = overlay();
		ov.innerHTML = `<div class="modal credits">
		<h2>クレジット</h2>
		<ul class="credit-list">
			<li>モンスター素材：<a href="https://xn--zckm7hwc3bw468bgeql23b.jp/" target="_blank" rel="noopener">無料モンスター素材屋 ～商用OKの敵キャラ立ち絵フリー素材～</a></li>
			<li>特技の絵：<a href="https://opengameart.org/content/painterly-spell-icons-part-1" target="_blank" rel="noopener">Painterly Spell Icons</a>（J. W. Bjerk・CC-BY 3.0）</li>
			<li>武器の絵（杖・弓・爪・剣など）：<a href="https://www.metmuseum.org/about-the-met/policies-and-documents/open-access" target="_blank" rel="noopener">メトロポリタン美術館 Open Access</a>（CC0）・<a href="https://commons.wikimedia.org/" target="_blank" rel="noopener">Wikimedia Commons</a>（そろばん・CC0）</li>
			<li>効果音：<a href="https://rpgen.org/" target="_blank" rel="noopener">RPGEN</a></li>
			<li>拡張パックの絵：淫夢アルティメットスターターパック2024・正規化済み汎用クッキー☆静画素材パック・道路標識☆（杉苔さん）・ニコニコ動画のBB・ニコニコ静画・ニコニコ大百科のお絵カキコ</li>
			<li>石像の絵：<a href="https://commons.wikimedia.org/wiki/File:Statue-Augustus_transparent_background.png" target="_blank" rel="noopener">Statue-Augustus transparent background</a>（Omicroñ'R・CC BY-SA 4.0）</li>
			<li>アイコン：<a href="https://game-icons.net/" target="_blank" rel="noopener">game-icons.net</a>（Lorc・Delapouite・Sbed・Skoll・Carl Olsen・Faithtoken ほか・CC BY 3.0）</li>
			<li>拡張パックのボイス：Pandora's Box・クッキー☆音声スターターパック・簡易版BB・音声スターターパック</li>
			<li>ストーリーの曲：ほのぼの神社（ISAo.）とそのアレンジ（YouTube）</li>
		</ul>
		<div class="row"><button class="btn" id="close">閉じる</button></div>
	</div>`;
		(ov.querySelector("#close") as HTMLElement).onclick = () => {
			ov.innerHTML = "";
		};
	};
	q("#mute").onclick = () => {
		setMuted(!isMuted());
		q("#mute").innerHTML = muteIcon();
	};
	if (import.meta.env.DEV)
		q("#custom").onclick = () =>
			void import("./custom").then((m) => m.renderCustom(customHost()));
};

/** オリカ作成の画面にわたすもの */
const customHost = (): CustomHost => ({
	app,
	prof,
	save: saveProf,
	back: showHome,
	test: (t) => void startMatch(false, t),
});

const openDeck = () => renderDeck(app, prof, saveProf, showHome);

/** 闘技場の画面（result：おわったときの報酬） */
const openArena = (result?: Parameters<typeof renderArena>[5]) => {
	const stale = staleArena(prof);
	saveProf();
	// 闘技場は試合のあいだ以外、闘技場の曲
	bgm(ARENA_BGM, voices(ARENA_BGM));
	renderArena(
		app,
		prof,
		saveProf,
		showHome,
		() => void startMatch(false, undefined, undefined, true),
		result ?? stale ?? undefined,
	);
};

/** ホームの使用デッキ（タップでデッキ画面） */
const useDeckHtml = (): string => {
	const dk = usingDeck(prof, settings.me);
	const l = leaderOf(dk.cls);
	const ok = !deckProblem(prof, dk.cls, dk.cards);
	return `<button class="use-deck" id="usedeck" style="--lc:${l.color}">
		<img src="${leaderUrl(l.cls)}" alt="" draggable="false">
		<span class="ud-text"><small>使用デッキ</small><b>${esc(dk.name)}</b><small>${l.job} ${l.name}・${ok ? `${DECK_SIZE}枚` : `<em class="ud-ng">${dk.cards.length}枚・使用不可</em>`}</small></span>
		<span class="ud-go">変更 ▶</span>
	</button>`;
};

/** 使用デッキで対戦できるか。できなければわけを出して、デッキ画面にさそう */
const deckReady = (): boolean => {
	const dk = usingDeck(prof, settings.me);
	const why = deckProblem(prof, dk.cls, dk.cards);
	if (!why) return true;
	const ov = overlay();
	ov.innerHTML = `<div class="modal">
		<h2>このデッキでは対戦できない</h2>
		<p>使用デッキ「${esc(dk.name)}」：${esc(why)}</p>
		<p class="small">デッキは${DECK_SIZE}枚ちょうどでないと使えない。</p>
		<button class="big-btn" id="fix">デッキを直す</button>
		<div class="row"><button class="btn" id="close">戻る</button></div>
	</div>`;
	(ov.querySelector("#fix") as HTMLElement).onclick = () => {
		ov.innerHTML = "";
		openDeck();
	};
	(ov.querySelector("#close") as HTMLElement).onclick = () => {
		ov.innerHTML = "";
	};
	return false;
};

/** フリー対戦のまえ：相手と強さをえらぶ（デッキは使用デッキ） */
const pickFree = () => {
	const ov = overlay();
	const draw = () => {
		const l = leaderOf(mainCls());
		ov.innerHTML = `<div class="modal pick">
			<h2>フリー対戦</h2>
			${useDeckHtml()}
			<p class="lp-style">${esc(l.style)}<br><small>テンションスキル「${esc(SKILLS[l.cls].name)}」：${esc(SKILLS[l.cls].text)}</small></p>
			${`<div class="row">
				<label>相手 <select id="cpu">
					<option value="random">おまかせ</option>
					${LEADERS.map((x) => `<option value="${x.cls}"${settings.cpu === x.cls ? " selected" : ""}>${x.job} ${x.name}</option>`).join("")}
				</select></label>
				<label>強さ <select id="lv">
					${LEVEL_NAME.map((n, i) => `<option value="${i}"${i === settings.level ? " selected" : ""}>${n}</option>`).join("")}
				</select></label>
			</div>`}
			<button class="big-btn" id="go">対戦スタート</button>
			<div class="row"><button class="btn" id="close">戻る</button></div>
		</div>`;
		const q = (s: string) => ov.querySelector(s) as HTMLElement;
		q("#usedeck").onclick = () => {
			ov.innerHTML = "";
			openDeck();
		};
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
			if (!deckReady()) return;
			void startMatch(false);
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

// ───────── 対戦の状態 ─────────

type Mode =
	| { m: "idle" }
	| { m: "hand"; h: number }
	| { m: "place"; h: number; slot: number }
	| { m: "attack"; from: number }
	| { m: "skill" };

let g: Game;
/** 描いている状態（演出中は出来事ごとの snap） */
let vg: Game;
let level: Level = 1;
let mode: Mode = { m: "idle" };
let busy = false;
/** busy になった時刻（そのすぐあとのタップでははやおくりしない） */
let busySince = 0;
let info = "";
/** タップして中身を見ているユニット（uid がちがえばもういない）。w はリーダーの装備中の武器を見ているとき */
let peek: { r: Ref; uid: number; w?: boolean } | null = null;
/**
 * オート（ライバルズ エースのオートプレイにならう）：自分のターンをCPUの頭（つよい）が進める。
 * 手札・攻撃・テンションスキル・ターン終了まで。1手ごとに見なおすので、切ったらつぎの手からは自分で動かす。
 * 対戦をまたいでもオンのまま（自分で切るまで）。
 */
let auto = false;
let cpuCls: Cls = "mg";
/** ランクマッチか（フリー対戦なら星はうごかない） */
let ranked = false;
/** ストーリーの対戦（敵はその章のキャラ） */
let storyRun: StoryRun | undefined;
/** 闘技場の対戦（デッキは闘技場でえらんだ30枚） */
let arenaOn = false;
/** いまの対戦の記録（おわったらバトルチャンネルにのこす。オリカのテスト対戦は記録しない） */
let rec: Replay | null = null;
/** 見ているリプレイ（対戦中は null）。見ているあいだは busy のままで、手は記録どおりに進む */
let watching: { rp: Replay; back: () => void; paused: boolean } | null = null;
/** リプレイのはやさ（演出の時間にかける数） */
const WATCH_SPEEDS = [1, 0.55, 0.25];
let watchSpeed = 0;
/** 盤面に出す名前（リプレイは記録の名前） */
const whoName = (s: Side): string =>
	watching ? watching.rp.names[s] : s === 0 ? "あなた" : "CPU";
/** 相手がリーダーの絵ではなくキャラの絵のとき（ストーリーの敵。リプレイでも同じ絵にする） */
const foeOf = (): { art: string; name: string } | null => {
	if (watching)
		return watching.rp.foe
			? { art: watching.rp.foe, name: watching.rp.names[1] }
			: null;
	if (!storyRun) return null;
	const ch = chapterOf(storyRun);
	return { art: ch.foe, name: foeName(ch) };
};
/** 対戦ごとにふえる番号（こうさん・やりなおしのあと、前の対戦の演出やCPUが動かないように） */
let matchId = 0;
/** さいごに描いたMP・HP・テンション（へった／ふえたところだけ動かす） */
const shown = {
	mana: [0, 0],
	hp: [START_HP, START_HP],
	tension: [0, 0],
};

// 開発サーバーでは、コンソールから対戦の状態を見られるようにする
if (import.meta.env.DEV)
	(window as unknown as { hoshifuda: unknown }).hoshifuda = {
		game: () => g,
		render: () => render(),
		/** いまの対戦を勝ち（0）か負け（1）でおわらせる（結果の演出を確かめる） */
		end: (w: 0 | 1) => {
			g.winner = w;
			g.p[w === 0 ? 1 : 0].hp = 0;
			matchId++;
			overlay().innerHTML = "";
			void gameOver();
		},
	};

/** 音のボタンの絵（鳴っている・消している） */
const muteIcon = () => gi(isMuted() ? "speaker-off" : "speaker");
const muteLabel = () => `${muteIcon()} ${isMuted() ? "音なし" : "音あり"}`;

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

/** オリカのテスト対戦（リーダー・デッキ・最初の手札に入れるカード） */
export interface TestRun {
	cls: Cls;
	deck: string[];
	hand: string[];
}
let testRun: TestRun | undefined;

/** 最初の手札にカードを入れる（山札のカードと入れかえる） */
const putInHand = (game: Game, ids: string[]) => {
	const p = game.p[0];
	for (const id of ids) {
		if (p.hand.some((h) => h.id === id)) continue;
		const di = p.deck.indexOf(id);
		const k = p.hand.findIndex((h) => !ids.includes(h.id));
		if (di < 0 || k < 0) continue;
		p.deck[di] = p.hand[k].id;
		p.hand[k] = { id, cost: card(id).cost };
	}
};

const startMatch = async (
	rk: boolean,
	test?: TestRun,
	st?: StoryRun,
	arena = false,
) => {
	matchId++;
	peek = null;
	const my = matchId;
	watching = null;
	ranked = rk;
	testRun = test;
	storyRun = st;
	arenaOn = arena && !!prof.arena?.cls;
	let cpuDeck: string[];
	if (arenaOn && prof.arena) {
		prof.arena.playing = true;
		saveProf();
		const c = arenaCpu(prof.arena);
		cpuCls = c.cls;
		level = c.level;
		cpuDeck = c.deck;
	} else if (st) {
		const ch = chapterOf(st);
		cpuCls = ch.cls;
		level = ch.level;
		cpuDeck = storyDeck(ch);
	} else if (rk) {
		// ランクが上がるほどCPUがかしこく、デッキも完成形になる
		const c = cpuFor(prof.rank);
		cpuCls = randomCls();
		level = c.level as Level;
		cpuDeck = c.full ? DECKS[cpuCls] : starterDeck(cpuCls);
	} else {
		cpuCls = settings.cpu === "random" ? randomCls() : settings.cpu;
		level = settings.level;
		cpuDeck = DECKS[cpuCls];
	}
	const dk = usingDeck(prof, settings.me);
	const ar = arenaOn ? prof.arena : null;
	const myCls = ar?.cls ?? test?.cls ?? dk.cls;
	const myDeck = ar ? [...ar.picks] : (test?.deck ?? playDeck(dk));
	warmArt([...myDeck, ...cpuDeck, ...TOKEN_IDS]);
	// 淫夢・クッキー☆のレジェンドレアのテーマ曲（ファイル）は、出たときすぐ鳴るように先に取っておく
	preloadBgm(legendFiles([...myDeck, ...cpuDeck, ...TOKEN_IDS]));
	fx.setSpeed(settings.speed);
	fx.setRush(false);
	fx.clearFx();
	const seed = (Math.random() * 2 ** 32) >>> 0;
	g = new Game(myCls, myDeck, cpuCls, cpuDeck, seed);
	g.setup();
	if (test) putInHand(g, test.hand);
	const cpuMull = chooseMulligan(g, 1);
	rec = test
		? null
		: newReplay({
				kind: arenaOn ? "arena" : st ? "story" : rk ? "rank" : "free",
				cls: [myCls, cpuCls],
				decks: [myDeck, cpuDeck],
				names: ["あなた", st ? foeName(chapterOf(st)) : "CPU"],
				ranks: [rk ? rankLabel(prof.rank) : "", `CPU（${LEVEL_NAME[level]}）`],
				foe: st ? chapterOf(st).foe : undefined,
				seed,
				first: g.first,
			});
	if (rec) rec.mull[1] = [...cpuMull];
	g.mulligan(1, cpuMull);
	vg = g;
	wallSeen = new Set();
	wallPend.clear();
	shown.mana = [0, 0];
	shown.hp = [START_HP, START_HP];
	shown.tension = [g.p[0].tension, g.p[1].tension];
	mode = { m: "idle" };
	busy = true;
	info = "";
	app.innerHTML = `<div class="board" id="board"></div><div id="overlay"></div>`;
	if (st) bgm(storyBgm(chapterBgm(st, "battle")));
	else bgm(BATTLE_BGM, voices(BATTLE_BGM));
	render();
	await vsIntro();
	if (my !== matchId) return;
	await coinToss();
	if (my !== matchId) return;
	showMulligan();
};

// ───────── 描く ─────────

/** いまのモードでねらえる相手（マスの空き含む） */
const currentTargets = (): { refs: Ref[]; slots: number[] } => {
	if (busy) return { refs: [], slots: [] };
	const me = g.p[0];
	switch (mode.m) {
		case "hand": {
			const h = me.hand[mode.h];
			if (!h || g.costOf(0, h) > me.mana) return { refs: [], slots: [] };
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
			const t = g.skillOf(0).target;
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
		return `<div class="slot${slotTgt ? " slot-tgt" : ""}${tgt ? " tgt" : ""}" ${ref}><span class="slot-mark"><b>${SUMMON_ORDER.indexOf(i) + 1}</b>${i < 3 ? "前" : "後"}</span></div>`;
	const d = card(u.id);
	const has = (k: Kw) => !u.silenced && u.kw.includes(k);
	const live = !busy && g.cur === 0 && vg === g;
	const cls = [
		"slot",
		"unit",
		d.legend ? "legend" : "",
		has("taunt") && i < 3 ? "taunt" : "",
		has("metal") ? "metal" : "",
		has("stealth") ? "stealth" : "",
		has("poison") ? "poison" : "",
		u.poisoned ? "poisoned" : "",
		u.frozen ? "frozen" : "",
		u.asleep ? "asleep" : "",
		u.doomAt !== undefined ? "doomed" : "",
		u.vuln && !u.silenced ? "vuln" : "",
		u.silenced ? "silenced" : "",
		u.bld ? "building" : "",
		has("hardMetal") ? "metal" : "",
		vg.blocked(s, i) ? "blocked" : "",
		s === 0 && live && g.canUnitAttack(0, i) ? "ready" : "",
		mode.m === "attack" && mode.from === i && s === 0 ? "sel" : "",
		tgt ? "tgt" : "",
	]
		.filter(Boolean)
		.join(" ");
	const marks = unitMarksHtml(d, u);
	// 名前の前の状態のアイコン（名前の場所がせまいので、いちばん大事なものを1つ）
	const st: [string, GiName] | undefined = u.asleep
		? ["asleep", "night-sleep"]
		: u.doomAt !== undefined
			? ["doomed", "candle-light"]
			: u.vuln && !u.silenced
				? ["vuln", "broken-shield"]
				: u.frozen
					? ["frozen", "snowflake-2"]
					: u.poisoned
						? ["poisoned", "death-skull"]
						: undefined;
	return `<div class="${cls}" ${ref} style="--cc:${clsColor(d)};--bob:${(i * 0.37) % 1}s">
		<span class="u-art">${artImg(u.id, "u-img")}</span>
		${has("taunt") && i < 3 ? `<span class="u-wall" data-k="${s}:${u.uid}" aria-hidden="true"><i class="w-ring"></i><i class="w-top"></i></span>` : ""}
		${u.frozen ? '<span class="u-ice" aria-hidden="true"></span>' : ""}${u.asleep ? '<span class="u-zzz" aria-hidden="true"><i>Z</i><i>z</i><i>z</i></span>' : ""}${u.poisoned ? `<span class="u-poison" aria-hidden="true">${"<i></i>".repeat(7)}</span>` : ""}
		<span class="u-name">${st ? `<i class="u-st st-${st[0]}">${gi(st[1])}</i>` : ""}${esc(d.name)}</span>
		<span class="u-marks">${marks}</span>
		<span class="u-atk${u.atk > (d.atk ?? 0) ? " up" : ""}">${u.atk}</span>
		<span class="u-hp${u.hp < u.maxHp ? " hurt" : u.maxHp > (d.hp ?? 0) ? " up" : ""}">${Math.max(0, u.hp)}</span>
	</div>`;
};

// ───────── におうだちの石垣 ─────────
/** さいごに描いた石垣（`側:uid`） */
let wallSeen = new Set<string>();
/** 新しく効いて、まだ組み上げていない石垣（描くときはかくしておく） */
const wallPend = new Set<string>();

/** 描いたあとに、新しく出た石垣をさがしてかくす（演出中でなければすぐ組み上げる） */
const syncWalls = () => {
	const now = new Set<string>();
	for (const w of document.querySelectorAll<HTMLElement>(
		"#board .unit .u-wall",
	)) {
		const k = w.dataset.k ?? "";
		now.add(k);
		if (!wallSeen.has(k)) wallPend.add(k);
		if (wallPend.has(k)) w.classList.add("w-pend");
	}
	for (const k of wallPend) if (!now.has(k)) wallPend.delete(k);
	wallSeen = now;
	if (!busy && wallPend.size) void raiseWalls();
};

/** かくしておいた石垣を組み上げる（召喚なら着地のあと。そのあいだ次の出来事は待つ） */
const raiseWalls = async (): Promise<void> => {
	const ws = [...wallPend]
		.map((k) =>
			document.querySelector<HTMLElement>(`#board .u-wall[data-k="${k}"]`),
		)
		.filter((w): w is HTMLElement => !!w);
	wallPend.clear();
	await Promise.all(
		ws.map((w) =>
			fx.buildWall(w, {
				rise: () => se.wallRise(0.8),
				done: () => se.wallDone(),
			}),
		),
	);
};

/** まほうのせいすい（あれば） */
const extrasHtml = (s: Side): string => {
	const p = vg.p[s];
	const out: string[] = [];
	if (s === 1 && p.seisui)
		out.push(
			`<span class="x-sei" title="まほうのせいすい">${gi("holy-water")}</span>`,
		);
	return out.length ? `<div class="extras">${out.join("")}</div>` : "";
};

// ───────── 持ち時間 ─────────
/** 自分のターンののこり時間（演出中は止まる。0 になったらターンを終える） */
let turnLeft = TURN_MS;
/** のこりがこれより少なくなったら、のこり時間のバーを出してターン終了ボタンを赤くする */
const LATE_MS = 30_000;
let timerAt = 0;
/** 自分のターンで、のこり30秒を切っているか */
const late = (): boolean => g.cur === 0 && vg === g && turnLeft < LATE_MS;
/** 自分の欄の上のふちの、のこり時間のプログレスバー（のこり30秒から。右はしの時計にむかってへる） */
const turnBarHtml = (): string =>
	late()
		? `<div class="turn-bar"><span class="tb-track"><i style="--left:${turnLeft / LATE_MS}"></i></span><span class="tb-clock">${gi("stopwatch")}</span></div>`
		: "";
/** 時間切れ：帯で知らせてからターンを終える */
const timeUp = async (): Promise<void> => {
	const my = matchId;
	mode = { m: "idle" };
	peek = null;
	aimTo = null;
	busy = true;
	busySince = performance.now();
	render();
	se.ng();
	await fx.bannerFx("時間切れ", "#ff7a6a");
	if (my !== matchId) return;
	busy = false;
	await act({ t: "end" });
};
setInterval(() => {
	const now = performance.now();
	const dt = now - timerAt;
	timerAt = now;
	if (!g || g.winner !== null || g.cur !== 0 || busy || auto || testRun) return;
	if (document.hidden || document.querySelector("#overlay .modal")) return;
	const before = turnLeft;
	turnLeft -= Math.min(dt, 1000);
	if (turnLeft <= 0) {
		turnLeft = TURN_MS;
		void timeUp();
		return;
	}
	if (before >= LATE_MS && turnLeft < LATE_MS) {
		se.ng();
		render();
		return;
	}
	if (turnLeft >= LATE_MS) return;
	// 1秒ごとに時計の音（のこり10秒からは大きく高く）
	const sec = Math.ceil(turnLeft / 1000);
	if (sec < Math.ceil(before / 1000)) {
		if (sec <= 10) se.clockLate(sec <= 5 ? 1.35 : 1.2);
		else se.clock();
	}
	const bar = document.querySelector<HTMLElement>(".turn-bar i");
	if (!bar) return render();
	bar.style.setProperty("--left", `${turnLeft / LATE_MS}`);
}, 250);

const barHtml = (s: Side, tgt: boolean, acts: Action[]): string => {
	const p = vg.p[s];
	const l = leaderOf(p.cls);
	const foe = s === 1 ? foeOf() : null;
	const atk = vg.leaderAtk(s);
	const live = !busy && g.cur === 0 && vg === g;
	const ready = s === 0 && live && g.canLeaderAttack(0);
	const sel = s === 0 && mode.m === "attack" && mode.from === -1;
	const pm = shown.mana[s];
	// 最大MPをこえたぶん（このターンだけふえたMP）は色をかえる
	const gems = Array.from(
		{ length: Math.max(p.maxMana, p.mana, 1) },
		(_, k) => {
			const on = k < p.mana;
			const anim =
				on && k >= pm
					? ` gain" style="animation-delay:${(k - pm) * 50}ms`
					: !on && k < pm
						? " spend"
						: "";
			return `<i class="${on ? "on" : ""}${k >= p.maxMana ? " bonus" : ""}${anim}"></i>`;
		},
	).join("");
	const pt = shown.tension[s];
	const tens = Array.from({ length: MAX_TENSION }, (_, k) => {
		const on = k < p.tension;
		return `<i class="${on ? "on" : ""}${on && k >= pt ? " lit" : ""}${p.tension >= MAX_TENSION ? " max" : ""}"></i>`;
	}).join("");
	const hpCls = `${p.hp <= 10 ? " low" : ""}${p.hp !== shown.hp[s] ? (p.hp < shown.hp[s] ? " bump-d" : " bump-h") : ""}`;
	const wall = vg.wall(s)
		? `<span class="wall-badge" title="ウォール：リーダーは攻撃されない">${gi("brick-wall")}</span>`
		: "";
	const leader = `<div class="leader${tgt ? " tgt" : ""}${ready ? " ready" : ""}${sel ? " sel" : ""}${p.tempAtk > 0 ? " fired" : ""}" data-s="${s}" data-i="-1" style="--lc:${l.color}">
		<span class="l-ring"></span>
		<span class="l-face c-${p.cls}"><img class="l-img${foe ? " foe" : ""}" src="${foe ? artUrl(foe.art) : leaderUrl(p.cls)}" alt="" draggable="false"></span>
		<span class="l-hp${hpCls}">${Math.max(0, p.hp)}</span>
		${atk > 0 ? `<span class="l-atk">${atk}</span>` : ""}
		${p.weapon ? `<span class="l-weapon" title="${esc(card(p.weapon.id).name)}">${artImg(p.weapon.id, "w-img")}<b>${p.weapon.dur}</b></span>` : ""}
	</div>`;
	const stats = `<div class="stats">
		<div class="who">${watching ? `${esc(whoName(s))}　${l.job}${foe ? "" : ` ${l.name}`}` : `${whoName(s)}　${l.job} ${foe ? esc(foe.name) : l.name}`} ${wall}</div>
		<div class="mana"><span>MP ${p.mana}/${p.maxMana}</span>${gems}</div>
		<div class="tension${p.tension >= MAX_TENSION ? " full" : ""}"><span>テンション</span>${tens}</div>
		${extrasHtml(s)}
	</div>
	<div class="deck" data-deck="${s}" title="山札"><span class="deck-back"></span><b>${p.deck.length}</b></div>`;
	let btns = "";
	if (s === 0 && !watching) {
		const full = p.tension >= MAX_TENSION;
		const tOk = live && acts.some((a) => a.t === "tension");
		const endOk = live;
		const nothing =
			endOk && !acts.some((a) => a.t === "play" || a.t === "attack");
		const sOk = live && acts.some((a) => a.t === "seisui");
		btns = `<div class="btns">
			${p.seisui ? `<button class="sei-btn" id="seisui" title="まほうのせいすい：このターンだけMP+1（後攻だけ・1回）" ${sOk ? "" : "disabled"}>${gi("holy-water")}<small>MP+1</small></button>` : ""}
			<button class="t-btn${full ? " full" : ""}${mode.m === "skill" ? " sel" : ""}" id="tension" ${tOk ? "" : "disabled"}>
				${full ? `スキル<br><small>${esc(vg.skillOf(0).name)}</small>` : "テンション<br><small>1MP</small>"}
			</button>
			<button class="end-btn${nothing ? " hint" : ""}${late() ? " late" : ""}" id="end" ${endOk ? "" : "disabled"}>ターン<br>終了</button>
		</div>`;
	}
	return `<div class="bar bar-${s}" style="--lc:${l.color}">${s === 0 ? turnBarHtml() : ""}${leader}${stats}${btns}</div>`;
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
				vg.costOf(0, h),
				// 自分のターンに、いま使えるカードは緑に光る（can）。
				// MPは足りるが、ねらう相手がいない・場がいっぱいなどで今は使えないカードは黄色のふち（afford）
				`${vg !== g || !acts.length ? "" : playable(i, acts) ? "can" : vg.costOf(0, h) <= me.mana ? "afford" : ""}${sel ? " sel" : ""}`,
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
		// 自分の側をえらぶとき（ユニットを出す・味方をねらう）は、拡大したカードを上に出して盤面をかくさない
		const mine =
			(mode.m === "hand" && d.type === "unit") ||
			d.target === "ally" ||
			d.target === "allyUnit";
		preview = `<div class="preview${mine ? " up" : ""}">${bigCardHtml(d, g.costOf(0, h))}</div>`;
		if (mode.m === "place")
			infoHtml = `${esc(d.name)}：ねらう相手を選んでください`;
		else if (!playable(mode.h, acts))
			infoHtml =
				g.costOf(0, h) > g.p[0].mana
					? `MPがたりない（${g.costOf(0, h)}MP）`
					: "今は使えません";
		else if (d.type === "unit") infoHtml = "出すマスを選んでください";
		else if (d.target && g.targets(0, d.target).length)
			infoHtml = "ねらう相手を選んでください";
		else {
			infoHtml = "「使う」を押すと使います";
			infoBtns += `<button class="mini go" id="use">使う</button>`;
		}
	}
	if (mode.m === "attack") infoHtml = "攻撃する相手を選んでください";
	// 場のユニットをタップしたら（攻撃をえらんだときも）中身を出す
	const pr =
		mode.m === "attack" && mode.from >= 0
			? { s: 0 as Side, i: mode.from }
			: peek?.r;
	const pu = pr ? vg.unitAt(pr) : null;
	if (
		pr &&
		pu &&
		(mode.m === "attack" || (mode.m === "idle" && pu.uid === peek?.uid))
	)
		preview = `<div class="preview peek">${unitPeekHtml(card(pu.id), pu, pr.s === 1)}</div>`;
	// 装備中の武器をタップしたら、その中身を出す
	const pw = peek?.w ? vg.p[peek.r.s].weapon : null;
	if (peek?.w && pw && mode.m === "idle")
		preview = `<div class="preview peek">${weaponPeekHtml(card(pw.id), pw, peek.r.s === 1)}</div>`;
	if (mode.m === "skill")
		infoHtml = `「${esc(g.skillOf(0).name)}」：ねらう相手を選んでください`;
	if (busy && g?.cur === 1 && !fx.rush && !watching)
		infoBtns += `<span class="skip-hint">タップではやおくり</span>`;
	board.innerHTML = `
		<div class="arena" style="--c0:${leaderOf(vg.p[0].cls).color};--c1:${leaderOf(vg.p[1].cls).color}"><span class="mote"></span><span class="mote"></span><span class="mote"></span><span class="mote"></span><span class="mote"></span><span class="mote"></span></div>
		<div class="top">
			<button class="mini" id="menu">≡</button>
${
	watching
		? `<span class="rp-tag">リプレイ</span><button class="mini rp-btn${watching.paused ? " on" : ""}" id="rp-pause">${watching.paused ? "▶ 再生" : "❙❙ 止める"}</button><button class="mini rp-btn" id="rp-speed">はやさ ×${watchSpeed + 1}</button>`
		: `<button class="mini auto-btn${auto ? " on" : ""}" id="auto" aria-pressed="${auto}">オート${auto ? " ON" : ""}</button>`
}
			<div class="cpu-hand">${cpuHand}</div>
			<div class="turn-no">ターン${Math.max(1, Math.ceil(vg.turn / 2))}</div>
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
	syncWalls();
	bind();
	updateAim();
};

// ───────── 自分の操作 ─────────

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
	// 装備中の武器をタップしたら中身を見る（何かをえらんでいるときはリーダーのタップとしてあつかう）
	board.querySelectorAll<HTMLElement>(".l-weapon").forEach((el) => {
		el.onclick = (e) => {
			if (mode.m !== "idle" || performance.now() - dragEnded < 400) return;
			e.stopPropagation();
			const s = Number(el.closest<HTMLElement>("[data-s]")?.dataset.s) as Side;
			peek =
				peek?.w && peek.r.s === s
					? null
					: { r: { s, i: -1 }, uid: -1, w: true };
			info = "";
			render();
		};
	});
	const on = (id: string, f: () => void) => {
		const el = board.querySelector(`#${id}`) as HTMLElement | null;
		if (el) el.onclick = f;
	};
	on("cancel", cancelSel);
	on("use", () => {
		if (mode.m === "hand") void act({ t: "play", h: mode.h });
	});
	on("end", () => {
		mode = { m: "idle" };
		void act({ t: "end" });
	});
	on("tension", onTension);
	on("seisui", () => {
		mode = { m: "idle" };
		void act({ t: "seisui" });
	});
	on("menu", showMenu);
	on("auto", toggleAuto);
	on("rp-pause", () => {
		if (!watching) return;
		watching.paused = !watching.paused;
		render();
	});
	on("rp-speed", () => {
		watchSpeed = (watchSpeed + 1) % WATCH_SPEEDS.length;
		fx.setSpeed(WATCH_SPEEDS[watchSpeed]);
		render();
	});
	board.onpointerdown = (e) => {
		// はやおくりは、相手のターンになってすこしたってから、何もない所をタップしたときだけ
		// （ターン終了の押しなおしや、ユニット・カードを見るタップではやおくりしない）
		const t = e.target as HTMLElement;
		if (t.closest("[data-h],[data-s],button,select,.preview")) return;
		if (performance.now() - busySince < 800) return;
		if (busy && g.cur === 1 && !fx.rush && !watching) {
			fx.setRush(true);
			const h = board.querySelector(".skip-hint");
			h?.remove();
		}
	};
	// カード・マス・ボタンのない所をタップしたら、えらんでいるものをやめる
	board.onclick = (e) => {
		const t = e.target as HTMLElement;
		if (t.closest("[data-h],[data-s],button,select,.preview")) return;
		if (peek) {
			peek = null;
			if (busy || mode.m === "idle") return render();
		}
		if (mode.m === "idle" || busy) return;
		cancelSel();
	};
};

/** えらんでいるもの（手札・攻撃・スキル）をやめる */
const cancelSel = () => {
	if (mode.m === "idle") return;
	mode = { m: "idle" };
	info = "";
	aimTo = null;
	render();
};

/** ドラッグ：手札やユニットを押したまま相手の上ではなす */
let drag: { x: number; y: number; moved: boolean } | null = null;
/** ドラッグを空振りでやめた時刻（直後のクリックで選びなおさないように） */
let dragEnded = 0;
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
		const under = document.elementsFromPoint(ev.clientX, ev.clientY);
		// 手札の上ではなしたら使わない（手札をなぞって見ているだけ）
		const onHandArea = under[0]?.closest?.("#board .hand");
		const el = (onHandArea ? [] : under).find(
			(x) => (x as HTMLElement).dataset?.s !== undefined,
		) as HTMLElement | undefined;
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
		// ねらう相手のいない所ではなしたら、やめる（ドラッグのあとのクリックも無視する）
		dragEnded = performance.now();
		cancelSel();
	};
	addEventListener("pointermove", move);
	addEventListener("pointerup", up);
};

/** ねらいの矢印（手札・攻撃・スキルをえらんでいるあいだ） */
let aimTo: fx.Pt | null = null;
// 盤面の外をタップしても、見ているユニットの中身を閉じる
addEventListener("click", (e) => {
	const board = boardEl();
	const t = e.target as Node;
	// タップで盤面が描き直されると、押した要素はもう外れている（盤面の中を押した）
	if (!peek || !board || !t.isConnected || board.contains(t)) return;
	peek = null;
	render();
});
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
	if (!fromDrag && performance.now() - dragEnded < 400) return false;
	if (!fromDrag) se.pick();
	peek = null;
	if (!fromDrag && (mode.m === "hand" || mode.m === "place") && mode.h === h) {
		// 同じカードをもう一度タップしたら、やめる（見るだけのつもりで使ってしまわないように。使うのは「使う」ボタン）
		cancelSel();
		return false;
	}
	mode = { m: "hand", h };
	render();
	return playable(h, myLegal());
};

const onTension = () => {
	if (g.cur !== 0 || busy) return;
	const p = g.p[0];
	if (p.tension >= MAX_TENSION && g.skillOf(0).target) {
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
	if (performance.now() - dragEnded < 400) return;
	const { refs, slots } = currentTargets();
	const isTarget = refs.some((x) => sameRef(x, r));
	// えらんだユニット（リーダー）・マスをもう一度タップしたら、やめる
	if (
		(mode.m === "attack" && r.s === 0 && r.i === mode.from) ||
		(mode.m === "place" && r.s === 0 && r.i === mode.slot) ||
		(mode.m === "skill" && r.s === 0 && r.i < 0 && !isTarget)
	) {
		cancelSel();
		return;
	}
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
	peek = u ? { r, uid: u.uid } : null;
	if (u) info = "";
	else if (r.i < 0) {
		const p = vg.p[r.s];
		const l = leaderOf(p.cls);
		const w = p.weapon
			? `　武器：${card(p.weapon.id).name}（攻撃${p.weapon.atk}・のこり${p.weapon.dur}回）`
			: "";
		const sk = vg.skillOf(r.s);
		info = `<b style="color:${l.color}">${l.job} ${l.name}</b> <small>HP ${p.hp}/${START_HP}${w}</small><br>スキル「${esc(sk.name)}」：${esc(sk.text)}`;
	} else info = "";
	render();
};

/** 自分の手を実行 */
const act = async (a: Action) => {
	if (busy || g.cur !== 0) return;
	const my = matchId;
	mode = { m: "idle" };
	info = "";
	peek = null;
	aimTo = null;
	busy = true;
	busySince = performance.now();
	render();
	rec?.acts.push(structuredClone(a));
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
	if (auto) void autoStep();
};

const toggleAuto = () => {
	auto = !auto;
	if (auto) {
		mode = { m: "idle" };
		peek = null;
		aimTo = null;
	}
	render();
	if (auto) void autoStep();
};

/** オートの1手（打ったら afterPlayback からまた呼ばれる） */
const autoStep = async () => {
	const my = matchId;
	await fx.wait(380);
	if (!auto || my !== matchId || busy || g.cur !== 0 || g.winner !== null)
		return;
	await act(chooseAction(g, 2));
};

// ───────── 演出の再生 ─────────

const show = (e: Ev) => {
	if (e.snap) vg = e.snap;
	render();
};

type Of<K extends Ev["k"]> = Extract<Ev, { k: K }>;

type Hit = Of<"dmg"> | Of<"metal"> | Of<"guard"> | Of<"poisoned">;
const HIT_KS: Ev["k"][] = ["dmg", "metal", "guard", "poisoned"];

/** ダメージ・メタルボディ・毒の見た目（要素はいま描かれているもの） */
const hitFx = (e: Hit) => {
	const el = elOf(e.ref);
	const p = el ? fx.center(el) : null;
	if (!p) return;
	if (e.k === "metal") {
		fx.floatText({ x: p.x, y: p.y - 36 }, "メタルボディ", "metal");
		fx.ring(p, "#dfe8f2", 120, 400);
		fx.burst(p, {
			n: 14,
			chars: ["◆", "◇"],
			colors: ["#ffffff", "#b8c6d6"],
			speed: [60, 150],
			size: [5, 8],
			gravity: 60,
		});
		se.glass();
		return;
	}
	if (e.k === "guard") {
		fx.floatText({ x: p.x, y: p.y - 36 }, "ダメージ0", "metal");
		fx.ring(p, "#9fe8ff", 120, 400);
		se.guard();
		return;
	}
	if (e.k === "poisoned") {
		fx.floatText({ x: p.x, y: p.y + 22 }, "毒", "poison");
		fx.burst(p, {
			n: 12,
			chars: ["●", "○"],
			colors: ["#9be35a", "#5fae2e", "#d8ffb0"],
			speed: [30, 90],
			size: [4, 8],
			rise: true,
		});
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

/** 連続する出来事をひとまとめに */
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
				if (mine) turnLeft = TURN_MS;
				(mine ? se.turn : se.enemyTurn)();
				void fx.bannerFx(
					`${whoName(e.side)}のターン`,
					mine ? "#ffd76a" : "#ff7a6a",
					`ターン${Math.ceil((e.snap?.turn ?? 1) / 2)}`,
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
				if (d.type !== "unit" && d.voice) playVoice(d.voice);
				if (d.type !== "unit") summonVoice(d.id);
				if (d.type === "spell" && d.cutin) {
					// レジェンドレアにかかわる特技：カットインと専用の演出
					se.whoosh();
					setTimeout(se.legend, fx.ms(270));
					await fx.summonCutin(
						artImg(d.id, "ca-img", true),
						esc(d.name),
						`${esc(cardText(d))}　★レジェンドの力`,
						clsColor(d),
						fieldCenterY(e.target ? e.target.s : ((1 - e.side) as Side)),
						true,
					);
					const aim = tgt ?? ptOf({ s: (1 - e.side) as Side, i: -1 });
					if (aim) {
						se.hit();
						await fx.punches(aim);
					}
				}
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
						// 武器は呪文の音を出さない（装備の音は weapon のイベントで鳴る）
						if (d.type === "weapon") se.play();
						else if (!d.cutin) se.spell();
						const to =
							d.type === "weapon" ? ptOf({ s: 0, i: -1 }) : (tgt ?? null);
						// カットインで見せた特技は、カードをもう一度飛ばさない
						if (!d.cutin) await fx.showCard(bigCardHtml(d), from, 380, to);
					}
				} else {
					const ch = document.querySelectorAll("#board .cpu-hand i")[e.h];
					const from = ch ? fx.center(ch) : null;
					show(e);
					if (d.type !== "unit") {
						if (d.cutin) {
							// カットインで見せた特技は、カードをもう一度飛ばさない
						} else {
							se.reveal();
							const to =
								d.type === "weapon" ? ptOf({ s: 1, i: -1 }) : (tgt ?? null);
							await fx.showCard(bigCardHtml(d), from, 900, to);
						}
					} else if (!d.legend) {
						// CPUのユニットはカードを見せてから場へ（レジェンドはカットインで見せる）
						se.reveal();
						const to = e.slot !== undefined ? ptOf({ s: 1, i: e.slot }) : null;
						await fx.showCard(bigCardHtml(d), from, 560, to);
					}
				}
				if (d.type === "spell") {
					const c = clsColor(d);
					const caster = ptOf({ s: e.side, i: -1 });
					if (d.id === "ck_mspark" && tgt && caster) {
						// マスタースパーク：自分のリーダーから敵へ太い光の帯
						se.big();
						await fx.beam(caster, tgt);
					} else if (tgt) {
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
			case "trig":
				effectVoice(e.id, e.death);
				break;
			case "summon": {
				show(e);
				const el = elOf(e.ref);
				if (!el) break;
				const d = card(e.id);
				const c = clsColor(d);
				if (e.hand && d.voice) playVoice(d.voice);
				summonVoice(d.id, e.snap, e.ref);
				if (d.legend && !d.token) {
					// レジェンドレアが出たら、試合の BGM をそのテーマに（後から出たほうで上書き）。ストーリーでも同じ
					const m = legendBgm(d.id);
					bgm(m, voices(m));
				}
				if (((e.hand || e.cheat) && d.legend) || d.cutin) {
					// レジェンドレア（とそれにかかわるトークン）だけキャラの絵がすべりこむカットイン
					el.style.visibility = "hidden";
					se.whoosh();
					setTimeout(se.legend, fx.ms(270));
					await fx.summonCutin(
						artImg(d.id, "ca-img", true),
						esc(d.name),
						`${d.atk} / ${d.hp}　${d.legend ? "★レジェンドレア" : "★レジェンドの力"}`,
						c,
						fieldCenterY(e.ref.s),
						true,
					);
					el.style.visibility = "";
				}
				setTimeout(se.land, fx.ms(250));
				await fx.landUnit(
					el,
					c,
					(e.hand || !!e.cheat) && (d.cost >= 5 || !!d.legend),
				);
				break;
			}
			case "bounce": {
				// 場のユニットが持ち主の手札へ飛んでいく
				const el = elOf(e.ref);
				const to = document.querySelector(
					e.ref.s === 0 ? "#board .hand" : "#board .cpu-hand",
				);
				se.bounce();
				if (el && to) {
					const p = fx.center(el);
					fx.floatText(p, "手札へ", "seal");
					const fly = fx.flyCard(el, fx.center(to), 420);
					show(e);
					await fly;
				} else show(e);
				break;
			}
			case "transform": {
				show(e);
				const el = elOf(e.ref);
				if (el) {
					const d = card(e.id);
					const c = clsColor(d);
					// 変身の台詞（ばけものYUH姉貴への覚醒など）があればそれを鳴らす
					const said = transformVoice(d.id);
					// テーマ曲のある姿（KBTIT（卍解）など）に変身したら、BGM もその曲に
					const m = legendTheme(d.id);
					if (m) bgm(m, voices(m));
					if (d.cutin) {
						// レジェンドレアの変身した姿は、召喚と同じカットインとボイス
						if (!said) summonVoice(d.id, e.snap, e.ref);
						el.style.visibility = "hidden";
						se.whoosh();
						setTimeout(se.legend, fx.ms(270));
						await fx.summonCutin(
							artImg(d.id, "ca-img", true),
							esc(d.name),
							`${d.atk} / ${d.hp}　★レジェンドの力`,
							c,
							fieldCenterY(e.ref.s),
							true,
						);
						el.style.visibility = "";
					}
					se.transform();
					fx.floatText(fx.center(el), d.name, "buff");
					setTimeout(se.land, fx.ms(250));
					await fx.landUnit(el, c, true);
				}
				break;
			}
			case "swap": {
				show(e);
				se.swap();
				for (const u of e.snap?.units(e.side) ?? []) {
					const el = elOf(u);
					if (el) fx.flashEl(el, "#6ac8ff");
				}
				const p = { x: innerWidth / 2, y: fieldCenterY(e.side) };
				fx.floatText(p, "前後いれかえ", "ice");
				fx.ring(p, "#6ac8ff", 160, 500);
				await fx.wait(480);
				break;
			}
			case "attack": {
				unitVoice(unitAt(e.snap, e.from), "attack");
				const fromEl = elOf(e.from);
				const toEl = elOf(e.to);
				if (!fromEl || !toEl) break;
				if (e.from.s === 1) {
					fx.aimArrow(fx.center(fromEl), fx.center(toEl), "#ff4c4c", 520);
					await fx.wait(440);
				}
				const hits = take(evs, i + 1, HIT_KS) as Hit[];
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
			case "metal":
			case "guard":
			case "poisoned": {
				const hits = take(evs, i, HIT_KS) as Hit[];
				i += hits.length - 1;
				for (const h of hits)
					if (h.k === "dmg") unitVoice(unitAt(h.snap, h.ref), "hurt");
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
				// 弱体化（-N/-N）は強化とは逆に、紫のしずくが沈む
				const down = (b: (typeof bs)[number]) =>
					b.k === "buff" && (b.atk < 0 || b.hp < 0);
				if (bs.some(down)) se.debuff();
				else se.buff();
				for (const b of bs) {
					const p = ptOf(b.ref);
					if (!p) continue;
					const txt =
						b.k === "buff"
							? `${b.atk >= 0 ? "+" : ""}${b.atk}/${b.hp >= 0 ? "+" : ""}${b.hp}`
							: KW_NAME[b.kw];
					const dn = down(b);
					fx.floatText(p, txt, dn ? "dmg" : "buff");
					fx.burst(p, {
						n: 10,
						chars: dn ? ["▼", "•"] : ["✦", "▲"],
						colors: dn ? ["#a35cff", "#5a2a8a"] : ["#ffd76a", "#fff3c0"],
						rise: !dn,
						speed: [30, 80],
						gravity: dn ? 60 : -20,
						dur: 700,
						size: [4, 8],
						spread: 26,
					});
					fx.flashEl(elOf(b.ref), dn ? "#a35cff" : "#ffd76a");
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
					fx.floatText(p, gi("death-skull"), "dmg");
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
					fx.floatText(p, "攻撃不能", "ice");
					fx.burst(p, {
						n: 14,
						chars: [gi("snowflake-2"), "✧"],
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
			case "sleep": {
				show(e);
				const p = ptOf(e.ref);
				if (p) {
					se.sleep();
					fx.floatText(p, "眠り", "sleep");
					fx.burst(p, {
						n: 8,
						chars: [gi("night-sleep"), "z"],
						colors: ["#c9b8ff", "#fff"],
						speed: [20, 60],
						gravity: -40,
						dur: 900,
						size: [8, 12],
					});
				}
				await fx.wait(340);
				break;
			}
			case "vuln": {
				show(e);
				const p = ptOf(e.ref);
				if (p) {
					se.vuln();
					fx.floatText(p, "受けるダメージ2倍", "seal");
				}
				await fx.wait(300);
				break;
			}
			case "doom": {
				show(e);
				const p = ptOf(e.ref);
				if (p) {
					se.doom();
					fx.floatText(p, "死相", "seal");
					fx.burst(p, {
						n: 8,
						chars: [gi("candle-light")],
						colors: ["#c8b0e0", "#fff"],
						speed: [20, 60],
						gravity: -30,
						dur: 800,
						size: [8, 12],
					});
				}
				await fx.wait(340);
				break;
			}
			case "wake": {
				show(e);
				const p = ptOf(e.ref);
				if (p) fx.floatText(p, "目を覚ました", "sleep");
				await fx.wait(200);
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
				for (const d of ds) unitVoice(d.id, "death");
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
				// レジェンドレアの武器（邪剣・夜逝魔衝音）も、出したら BGM をそのテーマに
				if (card(e.id).legend) {
					const m = legendBgm(e.id);
					bgm(m, voices(m));
				}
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
				// ストーリーの相手は、そのキャラの絵と名前でカットインする
				const foe = e.side === 1 ? foeOf() : null;
				await fx.skillCutin(
					`<img class="sc-img${foe ? " foe" : ""}" src="${foe ? artUrl(foe.art) : leaderUrl(p.cls)}" alt="">`,
					`${l.job} ${foe ? foe.name : l.name}`,
					e.name,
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
				const [a, b] = m ? m[1].split(/\s*／\s*/) : ["上の効果", "下の効果"];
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
						chars: [gi("flame")],
						colors: ["#ffb03a", "#ff6a2a", "#ffe14c"],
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
					"手札がいっぱい！",
					"seal",
				);
				await fx.wait(600);
				break;
			}
			case "mana": {
				show(e);
				(e.n < 0 ? se.manaDown : se.mana)();
				const m = document.querySelector(`#board .bar-${e.side} .mana`);
				if (m) {
					const p = fx.center(m);
					fx.floatText(
						p,
						e.n < 0 ? `MP${e.n}` : e.max ? `最大MP+${e.n}` : `MP+${e.n}`,
						e.n < 0 ? "seal" : "buff",
					);
					fx.burst(p, {
						n: 12,
						chars: ["◆"],
						colors: ["#bfe4ff", "#6ab8ff", "#fff"],
						rise: true,
						speed: [30, 90],
						gravity: -20,
						dur: 600,
						size: [4, 8],
					});
				}
				await fx.wait(420);
				break;
			}
			case "give": {
				const prevN = document.querySelectorAll("#board [data-h]").length;
				show(e);
				const fromSel =
					e.from === "deck"
						? `#board [data-deck="${e.side === 0 ? 1 : 0}"]`
						: e.from === "hand"
							? e.side === 0
								? "#board .cpu-hand"
								: "#board .hand"
							: `#board .bar-${e.side} .leader`;
				const src = document.querySelector(fromSel);
				if (e.side === 0) {
					const cards = document.querySelectorAll("#board [data-h]");
					const el = cards[cards.length - 1];
					if (el && cards.length > prevN) {
						(e.from ? se.steal : se.draw)();
						if (e.from) fx.floatText(fx.center(el), "ぬすんだ！", "buff");
						await fx.drawCard(el, src ? fx.center(src) : fx.center(el));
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
					if (e.from && src)
						fx.floatText(fx.center(src), "ぬすまれた！", "seal");
					await fx.wait(e.from ? 420 : 140);
				}
				break;
			}
			case "cost": {
				show(e);
				if (e.side === 0) {
					se.discount();
					const hand = document.querySelector("#board .hand");
					if (hand) fx.floatText(fx.center(hand), `コスト-${e.n}`, "buff");
					for (const el of document.querySelectorAll(
						"#board .hand .c-cost.down",
					))
						fx.flashEl(el.closest("[data-h]"), "#6ab8ff");
				}
				await fx.wait(e.side === 0 ? 420 : 120);
				break;
			}
			case "exile": {
				const el = elOf(e.ref);
				const gh = el ? fx.ghost(el) : null;
				show(e);
				se.exile();
				if (gh) {
					fx.floatText(fx.center(gh), "消滅", "seal");
					await fx.shatter(gh, "#8a5cff");
				} else await fx.wait(300);
				break;
			}
			case "move": {
				show(e);
				const p = ptOf(e.to);
				if (p)
					fx.floatText(
						p,
						e.steal
							? "味方になった！"
							: e.pull
								? "引き出された！"
								: "入れかわった！",
						"buff",
					);
				await fx.wait(300);
				break;
			}
			case "seisui": {
				show(e);
				// せいすいを飲む音（このあとの「MP+1」は MP がふえる音）
				se.drink();
				const m = document.querySelector(`#board .bar-${e.side} .mana`);
				if (m) fx.floatText(fx.center(m), "まほうのせいすい", "buff");
				await fx.wait(380);
				break;
			}
			case "finisher": {
				show(e);
				se.finisher();
				await fx.bannerFx("必殺技！", "#ff5c3c", card(e.id).name);
				break;
			}
			case "fatigue": {
				show(e);
				const deck = document.querySelector(`#board [data-deck="${e.side}"]`);
				if (deck) fx.floatText(fx.center(deck), `山札がない！`, "seal");
				await fx.wait(400);
				break;
			}
		}
		// この出来事で新しくにおうだちが効いたら（召喚・前後いれかえなど）、石垣を組み上げてから次へ
		if (wallPend.size && my === matchId) await raiseWalls();
	}
	vg = g;
	render();
	if (wallPend.size && my === matchId) await raiseWalls();
};

// ───────── CPUのターン ─────────

/** これから打つ手の説明（s：打つ側。リプレイでは下側の手にも出す） */
const describeCpuAction = (a: Action, s: Side = 1): string => {
	const p = g.p[s];
	const who = esc(whoName(s));
	if (a.t === "play") {
		const h = p.hand[a.h];
		return `${who}：${describe(card(h.id), g.costOf(s, h))}`;
	}
	if (a.t === "attack") {
		const name =
			a.from < 0 ? "リーダー" : card((p.field[a.from] as Unit).id).name;
		const to =
			a.to.i < 0
				? `${esc(whoName(a.to.s))}のリーダー`
				: esc(card((g.unitAt(a.to) as Unit).id).name);
		return `${who}：<b>${esc(name)}</b> が <b>${to}</b> を攻撃！`;
	}
	if (a.t === "tension") {
		const sk = g.skillOf(s);
		return p.tension >= MAX_TENSION
			? `${who}：テンションスキル「${esc(sk.name)}」<br>${esc(sk.text)}`
			: `${who}：テンションをためた`;
	}
	if (a.t === "seisui") return `${who}：まほうのせいすい（MP+1）`;
	return `${who}：ターン終了`;
};

// ───────── リプレイ（バトルチャンネル） ─────────

const openChannel = (tab?: Parameters<typeof renderChannel>[5]) => {
	matchId++;
	watching = null;
	fx.clearFx();
	fx.setSpeed(settings.speed);
	bgm(TITLE_BGM, voices(TITLE_BGM));
	renderChannel(
		app,
		prof,
		saveProf,
		showHome,
		(rp, again) => void watchReplay(rp, again),
		tab,
	);
};

/** リプレイを止めているあいだ待つ（やめたら false） */
const replayGate = async (my: number): Promise<boolean> => {
	while (my === matchId && watching?.paused)
		await new Promise((r) => setTimeout(r, 120));
	return my === matchId;
};

/** リプレイを見おわった・とちゅうで止まったときの画面 */
const replayEnd = (broken: boolean) => {
	const w = watching;
	if (!w) return;
	const rp = w.rp;
	bgm(null);
	const res =
		g.winner === 2
			? "引き分け"
			: g.winner === 3
				? "両者敗北"
				: `${esc(rp.names[g.winner === 0 ? 0 : 1])}の勝ち`;
	const ov = overlay();
	ov.innerHTML = `<div class="modal result ${broken ? "draw" : "win"}">
		<h2 class="rp-end">${broken ? "再生できない" : res}</h2>
		<p>${broken ? "記録したあとでカードが変わったので、ここから先は再生できない" : `${KIND_NAME[rp.kind]}・${leaderOf(rp.cls[0]).job} vs ${leaderOf(rp.cls[1]).job}・${Math.ceil(g.turn / 2)}ターン${rp.resign ? "・こうさん" : ""}`}</p>
		<button class="big-btn" id="rp-again">もう一度見る</button>
		<button class="btn" id="rp-save">${gi("save")} テキストで保存</button>
		<button class="btn" id="rp-back">戻る</button>
	</div>`;
	(ov.querySelector("#rp-again") as HTMLElement).onclick = () =>
		void watchReplay(rp, w.back);
	(ov.querySelector("#rp-save") as HTMLElement).onclick = () =>
		void downloadReplay(rp);
	(ov.querySelector("#rp-back") as HTMLElement).onclick = () => leaveReplay();
};

/** リプレイをやめて、もとの画面へ */
const leaveReplay = () => {
	const w = watching;
	if (!w) return;
	matchId++;
	watching = null;
	fx.clearFx();
	fx.setSpeed(settings.speed);
	w.back();
};

/** リプレイを見る：記録した種で同じ対戦をはじめ、記録した手を順に打つ */
const watchReplay = async (rp: Replay, back: () => void) => {
	matchId++;
	const my = matchId;
	rec = null;
	peek = null;
	ranked = false;
	testRun = undefined;
	storyRun = undefined;
	arenaOn = false;
	watching = { rp, back, paused: false };
	cpuCls = rp.cls[1];
	const ids = [...rp.decks[0], ...rp.decks[1], ...TOKEN_IDS];
	warmArt(ids);
	preloadBgm(legendFiles(ids));
	fx.setSpeed(WATCH_SPEEDS[watchSpeed]);
	fx.setRush(false);
	fx.clearFx();
	g = new Game(rp.cls[0], rp.decks[0], rp.cls[1], rp.decks[1], rp.seed);
	g.setup();
	g.mulligan(1, [...rp.mull[1]]);
	vg = g;
	wallSeen = new Set();
	wallPend.clear();
	shown.mana = [0, 0];
	shown.hp = [START_HP, START_HP];
	shown.tension = [g.p[0].tension, g.p[1].tension];
	mode = { m: "idle" };
	busy = true;
	busySince = performance.now();
	info = "";
	app.innerHTML = `<div class="board" id="board"></div><div id="overlay"></div>`;
	bgm(BATTLE_BGM, voices(BATTLE_BGM));
	render();
	await vsIntro();
	if (my !== matchId) return;
	await coinToss();
	if (my !== matchId) return;
	g.mulligan(0, [...rp.mull[0]]);
	render();
	g.start();
	await play(g.events.splice(0));
	let broken = false;
	for (const a of rp.acts) {
		if (!(await replayGate(my))) return;
		if (g.winner !== null) break;
		// カードが変わっていて打てない手が出たら、そこで止める
		if (!canApply(g, a)) {
			broken = true;
			break;
		}
		info = describeCpuAction(a, g.cur);
		render();
		await fx.wait(a.t === "end" ? 560 : 320);
		if (!(await replayGate(my))) return;
		try {
			g.apply(a);
		} catch {
			broken = true;
			break;
		}
		await play(g.events.splice(0));
	}
	if (my !== matchId) return;
	info = "";
	if (!broken && g.winner === null && rp.resign) {
		g.winner = 1;
		g.p[0].hp = 0;
	}
	if (g.winner === null) broken = true;
	vg = g;
	render();
	if (!broken)
		for (const s of [0, 1] as Side[]) {
			if (g.p[s].hp > 0) continue;
			const el = elOf({ s, i: -1 });
			if (el) await fx.leaderBreak(el, leaderOf(g.p[s].cls).color);
		}
	if (my !== matchId) return;
	replayEnd(broken);
};

const cpuTurn = async () => {
	const my = matchId;
	if (!busy) busySince = performance.now();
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
		rec?.acts.push(structuredClone(a));
		g.apply(a);
		await play(g.events.splice(0));
		if (my !== matchId) return;
	}
	// 念のため：手が多すぎたらターンを終える
	if (g.cur === 1 && g.winner === null) {
		rec?.acts.push({ t: "end" });
		g.apply({ t: "end" });
		await play(g.events.splice(0));
	}
	info = "";
	await afterPlayback();
};

// ───────── はじまりの演出 ─────────

const vsIntro = async () => {
	const ov = overlay();
	const me = leaderOf(g.p[0].cls);
	const op = leaderOf(g.p[1].cls);
	const foe = foeOf();
	const rp = watching?.rp;
	// リプレイでは、記録の名前とランクを出す
	const whoOp = rp
		? `${esc(rp.names[1])}${rp.ranks[1] && rp.names[1] !== "CPU" ? `（${esc(rp.ranks[1])}）` : rp.ranks[1] ? `・${esc(rp.ranks[1])}` : ""}`
		: storyRun
			? `${esc(storyRun.plot.title)} 第${storyRun.index + 1}話`
			: `CPU（${LEVEL_NAME[level]}）`;
	const whoMe = rp
		? `${esc(rp.names[0])}${rp.ranks[0] ? `（${esc(rp.ranks[0])}）` : ""}`
		: "あなた";
	ov.innerHTML = `<div class="vs">
		<div class="vs-side vs-op" style="--lc:${op.color}"><img class="vs-img${foe ? " foe" : ""}" src="${foe ? artUrl(foe.art) : leaderUrl(op.cls)}" alt=""><span class="vs-name">${op.job}<b>${foe ? esc(foe.name) : op.name}</b></span><span class="vs-who">${whoOp}</span>${ranked ? `<span class="vs-rank">${rankLabel(prof.rank)}</span>` : ""}</div>
		<div class="vs-side vs-me" style="--lc:${me.color}"><img class="vs-img" src="${leaderUrl(me.cls)}" alt=""><span class="vs-name">${me.job}<b>${me.name}</b></span><span class="vs-who">${whoMe}</span></div>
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
	const who = esc(whoName(0));
	(ov.querySelector(".coin-text") as HTMLElement).innerHTML = first
		? `${who}が <b>先攻</b>！`
		: `${who}は <b>後攻</b>（テンション2・まほうのせいすいつき）`;
	await fx.wait(1300);
	ov.innerHTML = "";
};

const showMulligan = () => {
	const ov = overlay();
	const swap = new Set<number>();
	let first = true;
	const draw = () => {
		ov.innerHTML = `<div class="modal">
			<h2>${g.first === 0 ? "あなたは先攻" : "あなたは後攻"}：最初の手札</h2>
			<p>交換したいカードをタップ（1回だけ引きなおせる）</p>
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
			<div class="mull-info" id="minfo">カードをタップすると説明が出ます</div>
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
			if (rec) rec.mull[0] = [...swap];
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
	// リプレイ中は、メニューを開いているあいだ止める
	const w = watching;
	const wasPaused = !!w?.paused;
	if (w) w.paused = true;
	ov.innerHTML = `<div class="modal">
		<h2>${w ? "リプレイ" : "メニュー"}</h2>
		<button class="big-btn" id="back">つづける</button>
		<button class="btn" id="rules">図鑑・ルール</button>
		<button class="btn" id="mute">${muteLabel()}</button>
		<button class="btn" id="quit">${w ? "見るのをやめる" : "こうさんする"}</button>
	</div>`;
	(ov.querySelector("#back") as HTMLElement).onclick = () => {
		ov.innerHTML = "";
		if (w) {
			w.paused = wasPaused;
			render();
		}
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
	const mute = ov.querySelector("#mute") as HTMLElement;
	mute.onclick = () => {
		setMuted(!isMuted());
		mute.innerHTML = muteLabel();
	};
	(ov.querySelector("#quit") as HTMLElement).onclick = () => {
		if (w) return leaveReplay();
		// こうさんは負け（ランクマッチなら星もへる）
		if (g.winner !== null) return;
		if (rec) rec.resign = true;
		g.winner = 1;
		g.p[0].hp = 0;
		matchId++;
		ov.innerHTML = "";
		void gameOver();
	};
};

/** けっか画面のランク（紋章の下に星が弧にならぶ） */
const arcStars = (r: Rank): string => {
	if (r.tier >= LEGEND_TIER) return starsHtml(r);
	const n = TIERS[r.tier].stars;
	return `<span class="rk-stars rk-arc">${Array.from({ length: n }, (_, k) => {
		const d = k - (n - 1) / 2;
		return `<i class="${k < r.stars ? "on" : ""}" style="--y:${(-d * d * 3).toFixed(1)}px;--r:${(d * 8).toFixed(1)}deg">★</i>`;
	}).join("")}</span>`;
};
const rankStageHtml = (r: Rank): string =>
	`${emblemHtml(r.tier)}<b class="rk-name">${rankLabel(r)}</b>${arcStars(r)}`;

/**
 * ランクの結果の演出（録画の流れ）
 * - 勝ち：星がともる →（星がそろったら）「ランクアップ！」の字が横からすべりこむ → 光がはじけて紋章が替わる
 *   → 連勝ボーナスがあれば「連勝ボーナス ★獲得！」の字のあとに星がともる
 * - 負け：星が光ってから消える。段が下がるときは「ランクダウン…」の字のあとに紋章が沈んで替わる（録画に降格の場面はない）
 */
const playRank = async (
	ov: HTMLElement,
	res: RankResult,
	live: () => boolean,
): Promise<void> => {
	const stage = ov.querySelector<HTMLElement>(".rk-stage");
	const core = stage?.querySelector<HTMLElement>(".rk-core");
	if (!stage || !core) return;
	/** とちゅうで画面が替わったらやめる */
	const pause = async (t: number) => {
		await fx.wait(t);
		if (!live() || !stage.isConnected) throw new Error("gone");
	};
	const star = (k: number) =>
		core.querySelectorAll<HTMLElement>(".rk-arc i")[k] as
			| HTMLElement
			| undefined;
	const banner = async (text: string, cls: string, hold: number) => {
		const b = document.createElement("div");
		b.className = `rk-banner ${cls}`;
		b.textContent = text;
		stage.appendChild(b);
		se.whoosh();
		b.animate(
			[
				{ transform: "translateX(-70%)", opacity: 0 },
				{ transform: "none", opacity: 1 },
			],
			{ duration: fx.ms(260), easing: "ease-out", fill: "both" },
		);
		await pause(260 + hold);
		b.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(25%)" }], {
			duration: fx.ms(200),
			fill: "both",
		});
		await pause(200);
		b.remove();
	};
	const light = async (k: number) => {
		const el = star(k);
		if (!el) return;
		el.classList.add("on");
		se.coin();
		el.animate(
			[
				{ scale: "3", opacity: 0.2, filter: "brightness(1.6)" },
				{ scale: "1", opacity: 1, filter: "none" },
			],
			{ duration: fx.ms(260), easing: "ease-in" },
		);
		const c = fx.center(el);
		fx.ring(c, "#fff6c0", 70, 360);
		fx.burst(c, {
			n: 12,
			chars: ["★", "✦"],
			colors: [TIERS[res.after.tier].color, "#fff", "#ffd76a"],
			speed: [60, 180],
			gravity: 0,
			dur: 600,
		});
		await pause(520);
	};
	/** 紋章と星を新しいランクのものに替える */
	const swap = (r: Rank) => {
		core.innerHTML = rankStageHtml(r);
		stage.style.setProperty("--tc", TIERS[r.tier].color);
	};
	const rankUp = async (next: Rank) => {
		await banner("ランクアップ！", "up", 650);
		const color = TIERS[next.tier].color;
		(res.tierUp ? se.legend : se.spell)();
		// 画面ぜんたいの光は目にきついので弱くする
		fx.screenFlash("#ffd98a", 700, res.tierUp ? 0.22 : 0.14);
		const b = document.createElement("div");
		b.className = "rk-burst";
		stage.appendChild(b);
		b.animate(
			[
				{ scale: "0.1", opacity: 0, rotate: "0deg" },
				{ scale: "1", opacity: 0.6, offset: 0.35 },
				{ scale: "1.5", opacity: 0, rotate: "40deg" },
			],
			{ duration: fx.ms(900), easing: "ease-out", fill: "both" },
		);
		setTimeout(() => b.remove(), fx.ms(950));
		await pause(300);
		swap(next);
		const em = core.querySelector<HTMLElement>(".emblem");
		if (em) {
			em.animate([{ scale: "2.2", filter: "brightness(1.5)" }, {}], {
				duration: fx.ms(420),
				easing: "cubic-bezier(.2,.9,.3,1.3)",
			});
			const c = fx.center(em);
			fx.ring(c, color, 200, 700);
			fx.burst(c, {
				n: res.tierUp ? 40 : 22,
				chars: ["★", "✦"],
				colors: [color, "#fff", "#ffd76a"],
				speed: [100, 320],
				gravity: 120,
				dur: 1400,
			});
		}
		await pause(800);
	};
	await pause(900);
	if (res.before.tier < LEGEND_TIER) {
		if (res.delta > 0) {
			const bonus = streakBonus(res.after.streak, res.before.tier);
			let cur: Rank = { ...res.before };
			let risen = false;
			for (let i = 0; i < res.delta; i++) {
				if (i === 1 && bonus > 0)
					await banner("連勝ボーナス ★獲得！", "bonus", 450);
				await light(cur.stars);
				cur.stars++;
				if (res.up && !risen && cur.stars >= TIERS[cur.tier].stars) {
					risen = true;
					cur = { ...res.after, stars: 0 };
					await rankUp(cur);
					if (cur.tier >= LEGEND_TIER) break;
				}
			}
		} else if (res.down) {
			await banner("ランクダウン…", "down", 650);
			se.debuff();
			fx.screenFlash("#16226a", 600, 0.3);
			core.animate(
				[
					{ transform: "none", opacity: 1, filter: "none" },
					{
						transform: "translateY(26px)",
						opacity: 0,
						filter: "grayscale(1) brightness(.5)",
					},
				],
				{ duration: fx.ms(420), easing: "ease-in", fill: "forwards" },
			);
			await pause(430);
			swap(res.after);
			for (const a of core.getAnimations()) a.cancel();
			core.animate([{ transform: "translateY(-18px)", opacity: 0 }, {}], {
				duration: fx.ms(320),
				easing: "ease-out",
			});
			await pause(400);
		} else if (res.delta < 0) {
			const el = star(res.before.stars - 1);
			if (el) {
				se.hit();
				el.animate([{}, { scale: "1.6", filter: "brightness(1.6)" }], {
					duration: fx.ms(240),
					fill: "forwards",
				});
				await pause(240);
				el.classList.remove("on");
				el.getAnimations().forEach((a) => {
					a.cancel();
				});
				el.animate([{ scale: "1.6" }, { scale: "1" }], {
					duration: fx.ms(260),
					easing: "ease-in",
				});
				fx.burst(fx.center(el), {
					n: 10,
					chars: ["★"],
					colors: ["#8aa0c8", "#fff"],
					speed: [40, 140],
					gravity: 300,
					dur: 700,
				});
				await pause(400);
			}
		}
	}
	const after = ov.querySelector<HTMLElement>(".rk-after");
	if (after) after.hidden = false;
};

const jobPct = (lv: number, xp: number): string =>
	`${Math.min(100, (xp / jobNeed(lv)) * 100).toFixed(1)}%`;
const jobNextHtml = (lv: number): string =>
	lv >= JOB_LV_MAX
		? "レベルは最大"
		: `レベル${lv + 1}到達で <b>${esc(giftName(jobReward(lv + 1)))}</b> 獲得！`;
/** けっか画面の職業経験値（はじめは対戦のまえの数字を見せて、演出でのばす） */
const jobBoxHtml = (res: JobResult): string => {
	const l = leaderOf(res.cls);
	const b = res.before;
	return `<div class="jx" style="--lc:${l.color}">
		<div class="jx-head"><small>職業経験値</small><b>${l.job}</b><span>レベル <i class="jx-lv">${b.lv}</i></span></div>
		<div class="jx-bar"><i style="width:${jobPct(b.lv, b.xp)}"></i></div>
		<div class="jx-row"><span>次のレベルまで <b class="jx-left">${jobNeed(b.lv) - b.xp}</b>P</span><em class="jx-gain">${res.gain ? `+${res.gain}P` : ""}</em></div>
		<p class="jx-next">${jobNextHtml(b.lv)}</p>
	</div>`;
};

/**
 * 職業経験値の演出（録画の流れ）
 * バーがのびて「次のレベルまで」の数字がへる → いっぱいになったらレベルの数字が上がり、
 * 「レベルアップ！」の字が横からすべりこむ → 次の報酬の行が替わり、のこりの経験値でまたのびる
 */
const playJob = async (
	ov: HTMLElement,
	res: JobResult,
	live: () => boolean,
): Promise<void> => {
	const box = ov.querySelector<HTMLElement>(".jx");
	if (!box || !res.gain) return;
	const q = (s: string) => box.querySelector(s) as HTMLElement;
	const bar = q(".jx-bar i");
	const left = q(".jx-left");
	const pause = async (t: number) => {
		await fx.wait(t);
		if (!live() || !box.isConnected) throw new Error("gone");
	};
	/** レベル lv のバーを from から to までのばす */
	const grow = async (lv: number, from: number, to: number) => {
		const need = jobNeed(lv);
		const dur = fx.ms(Math.max(350, ((to - from) / need) * 1100));
		const t0 = performance.now();
		for (;;) {
			const k = Math.min(1, (performance.now() - t0) / dur);
			const x = from + (to - from) * k;
			bar.style.width = jobPct(lv, x);
			left.textContent = String(Math.round(need - x));
			if (k >= 1) break;
			await new Promise((r) => setTimeout(r, 16));
			if (!live() || !box.isConnected) throw new Error("gone");
		}
	};
	await pause(300);
	se.mana();
	let lv = res.before.lv;
	let xp = res.before.xp;
	for (const up of res.ups) {
		await grow(lv, xp, jobNeed(lv));
		lv = up.lv;
		xp = 0;
		const n = q(".jx-lv");
		n.textContent = String(lv);
		n.animate([{ scale: "2.2", color: "#fff" }, {}], {
			duration: fx.ms(360),
			easing: "ease-out",
		});
		bar.style.width = "0%";
		left.textContent = String(jobNeed(lv));
		se.buff();
		fx.burst(fx.center(n), {
			n: 14,
			chars: ["★", "✦"],
			colors: ["#ffd76a", "#fff"],
			speed: [60, 200],
			gravity: 60,
			dur: 800,
		});
		const b = document.createElement("div");
		b.className = "rk-banner lvup";
		b.textContent = "レベルアップ！";
		box.appendChild(b);
		b.animate(
			[
				{ transform: "translateX(-70%)", opacity: 0 },
				{ transform: "none", opacity: 1 },
			],
			{ duration: fx.ms(260), easing: "ease-out", fill: "both" },
		);
		await pause(900);
		b.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(25%)" }], {
			duration: fx.ms(200),
			fill: "both",
		});
		// もらった報酬を見せてから、次の報酬に替える
		const next = q(".jx-next");
		next.innerHTML = `レベル${lv}の報酬 <b>${esc(giftName(up.item))}</b> 獲得！`;
		next.animate([{ scale: "1.25", color: "#fff" }, {}], {
			duration: fx.ms(400),
			easing: "ease-out",
		});
		se.coin();
		await pause(900);
		b.remove();
		next.innerHTML = jobNextHtml(lv);
	}
	if (lv < JOB_LV_MAX) await grow(lv, xp, res.after.xp);
	await pause(500);
	q(".jx-gain").animate([{ opacity: 1 }, { opacity: 0 }], {
		duration: fx.ms(400),
		fill: "forwards",
	});
};

const gameOver = async () => {
	const my = matchId;
	busy = true;
	mode = { m: "idle" };
	vg = g;
	render();
	const w = g.winner;
	const win = w === 0;
	// リプレイをバトルチャンネルにのこす
	let myRec: Replay | null = null;
	if (rec && w !== null) {
		rec.winner = w;
		rec.turns = Math.ceil(g.turn / 2);
		rec.at = Date.now();
		saveMine(rec);
		myRec = rec;
		rec = null;
	}
	// 記録・ゴールド・ランク
	// 両者敗北（おたがいのリーダーのHPが同時に0）はどちらの負けにもなる
	if (w === 0) prof.win++;
	else if (w === 1 || w === 3) prof.lose++;
	// 闘技場は勝ってもゴールドなし（おわったときに報酬）。引き分けは数えない
	const gold = win && !arenaOn ? (ranked ? WIN_GOLD.rank : WIN_GOLD.free) : 0;
	prof.gold += gold;
	if (prof.arena) prof.arena.playing = false;
	const arenaEnd = arenaOn && w !== 2 ? recordArena(prof, win) : null;
	const arenaRec = arenaEnd ?? prof.arena;
	const res = ranked && w !== 2 ? applyRank(prof, win) : null;
	// 職業経験値は勝っても負けてももらえる（オリカのためし打ちではもらえない）
	const job =
		w !== null && !testRun
			? applyJobXp(prof, g.p[0].cls, Math.ceil(g.turn / 2))
			: null;
	const st = storyRun;
	const sReward =
		st && win ? giveReward(prof, st.story, st.plot, st.index) : null;
	saveProf();
	bgm(null);
	// 負けた側のリーダーがくだける
	for (const s of [0, 1] as Side[]) {
		if (g.p[s].hp > 0) continue;
		const el = elOf({ s, i: -1 });
		if (el) await fx.leaderBreak(el, leaderOf(g.p[s].cls).color);
	}
	if (my !== matchId) return;
	(win ? se.win : se.lose)();
	if (st && w !== 2) {
		const foe = chapterOf(st).foe;
		setTimeout(() => my === matchId && resultVoice(foe, !win), 600);
	}
	const ov = overlay();
	const tierUp = !!res?.tierUp;
	const note = res
		? `${res.before.tier >= LEGEND_TIER ? `${res.delta >= 0 ? "+" : ""}${res.delta}pt` : res.delta > 0 ? `星+${res.delta}` : res.delta < 0 ? "星-1" : ""}${streakBonus(res.after.streak, res.before.tier) > 0 && res.delta > 0 ? `<span class="rk-streak">${res.after.streak}連勝ボーナス 星+${streakBonus(res.after.streak, res.before.tier)}</span>` : ""}`
		: "";
	// はじめは対戦のまえのランクを見せて、演出で今のランクへ動かす
	const rankBlock = res
		? `<div class="rk-stage" style="--tc:${TIERS[res.before.tier].color}"><div class="rk-core">${rankStageHtml(res.before.tier >= LEGEND_TIER ? res.after : res.before)}</div></div>
		<div class="rk-after" hidden>
		${note ? `<small class="rk-note">${note}</small>` : ""}
		${
			tierUp
				? `<p class="tier-up" style="--tc:${TIERS[res.after.tier].color}">ランクアップ！${TIERS[res.after.tier].name}${
						res.reward.gold
							? `<small>報酬：${res.reward.gold}G・${PACKS.filter(
									(p) => res.reward.tickets[p.kind],
								)
									.map(
										(p) =>
											`${esc(ticketName(p.kind))}${res.reward.tickets[p.kind]}枚`,
									)
									.join(
										"・",
									)}${res.reward.vouchers ? `・引換券${res.reward.vouchers}枚` : ""}</small>`
							: ""
					}</p>`
				: res.up
					? `<p class="tier-up sub">段が上がった！</p>`
					: res.down
						? `<p class="tier-down">段が下がった…</p>`
						: ""
		}</div>`
		: "";
	ov.innerHTML = `<div class="modal result ${win ? "win" : w === 2 ? "draw" : "lose"}">
		${win ? `<div class="rays"></div>` : ""}
		<h2>${w === 2 ? "引き分け" : w === 3 ? "両者敗北" : win ? "勝利！" : "敗北…"}</h2>
		<p>${st ? `${esc(st.story.title)}「${esc(st.plot.title)}」第${st.index + 1}話` : arenaOn ? `闘技場 ${arenaRec?.wins ?? 0}勝${arenaRec?.losses ?? 0}敗` : ranked ? "ランクマッチ" : "フリー対戦"}・${leaderOf(g.p[0].cls).job} vs ${leaderOf(cpuCls).job}（${LEVEL_NAME[level]}）・${Math.ceil(g.turn / 2)}ターン</p>
		${rankBlock}
		${job ? jobBoxHtml(job) : ""}
		${gold ? `<p class="gold-get"><i class="coin-ic"></i>+${gold}G</p>` : ""}
		${sReward && st ? `<p class="tier-up sub">はじめてのクリア！<small>報酬：${esc(rewardText(st.story, sReward))}</small></p>` : ""}
		${arenaEnd ? `<p class="tier-up">闘技場おわり！<small>報酬：パックの無料チケット${arenaEnd.packs}枚・${arenaEnd.gold}G</small></p>` : ""}
		${(tierUp && res?.reward.gold) || sReward || arenaEnd || job?.ups.length ? `<p class="gift-note">${gi("present")}報酬はホームのプレゼントに届きました</p>` : ""}
		${
			arenaOn
				? `${arenaEnd ? "" : `<button class="big-btn" id="arena-next">次の対戦</button>`}<button class="btn" id="arena-back">闘技場へ</button>`
				: st
					? win
						? `<button class="big-btn" id="story-next">つづきへ</button>`
						: `<button class="big-btn" id="again">もう一度</button><button class="btn" id="story-back">ストーリーへ</button>`
					: `<button class="big-btn" id="again">次の対戦</button><button class="btn" id="home">ホームへ</button>`
		}
		${myRec ? `<button class="btn" id="replay">${gi("tv")} この対戦のリプレイを見る</button>` : ""}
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
	// 星がともる・消える、ランクが上がる・下がる演出
	void (async () => {
		const live = () => my === matchId;
		if (res) await playRank(ov, res, live);
		else await fx.wait(900);
		if (job && live()) await playJob(ov, job, live);
	})().catch(() => {});
	const on = (sel: string, f: () => void) => {
		const b = ov.querySelector(sel) as HTMLElement | null;
		if (b) b.onclick = f;
	};
	on("#again", () => void startMatch(ranked, testRun, st));
	on("#arena-next", () => void startMatch(false, undefined, undefined, true));
	on("#arena-back", () => openArena(arenaEnd ?? undefined));
	on("#home", showHome);
	on("#replay", () => {
		if (!myRec) return;
		// 見おわったら、この対戦のあとに行くはずだった画面へ
		const wasArena = arenaOn;
		void watchReplay(myRec, () =>
			wasArena ? openArena() : st ? openStory(st) : showHome(),
		);
	});
	on("#story-back", () => openStory(st));
	on("#story-next", () => {
		if (!st) return;
		// 勝ったあとの会話を見てから、ストーリーの画面へもどる
		ov.innerHTML = "";
		void playScene(
			app,
			chapterOf(st).after,
			g.p[0].cls,
			chapterOf(st).bg,
			chapterBgm(st, "after"),
		).then(() => openStory(st));
	});
};

// オリカは開発サーバー（pnpm dev）のときだけ読みこむ。ビルドには入らない
if (import.meta.env.DEV)
	void import("./custom").then((m) => {
		m.initCustom(prof, saveProf);
		showHome();
	});
else showHome();
