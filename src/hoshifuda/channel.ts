// バトルチャンネルの画面：リプレイの一覧（自分の対戦・職業ごとのみんなの対戦）、デッキの確認とコピー、リプレイの共有。
// ならびはライバルズのリプレイ観戦の画面（職業のタブ・VSの札・先攻後攻・WIN・デッキ確認・観戦・共有）にならう。
// 記録のしくみは replay.ts。

import { artUrl, leaderUrl } from "./art";
import { LEADERS, leaderOf } from "./cards";
import { type Cls, card, type Side } from "./engine";
import { gi } from "./icons";
import {
	cardsHash,
	cpuReplays,
	decodeReplay,
	encodeReplay,
	HOUR_MS,
	KIND_NAME,
	loadMine,
	MINE_MAX,
	makeCpu,
	type Replay,
	removeMine,
	replayFileName,
	replayText,
	saveMine,
	slotNow,
} from "./replay";
import { owned, type Profile, sortCards } from "./save";
import { se } from "./sound";
import { cardHtml, esc } from "./view";
import { openCardInfo } from "./wiki";

const whenText = (at: number): string => {
	const d = new Date(at);
	const p = (n: number) => `${n}`.padStart(2, "0");
	return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** その側が勝ったか（引き分け・両者敗北はどちらも勝ちではない） */
const wonBy = (rp: Replay, s: Side): boolean => rp.winner === s;

const sideHtml = (rp: Replay, s: Side): string => {
	const l = leaderOf(rp.cls[s]);
	const img = s === 1 && rp.foe ? artUrl(rp.foe) : leaderUrl(l.cls);
	return `<div class="bc-side bc-s${s}${wonBy(rp, s) ? " win" : ""}" style="--lc:${l.color}">
		<img src="${img}" alt="" draggable="false">
		${wonBy(rp, s) ? `<b class="bc-win">WIN</b>` : ""}
		<span class="bc-name">${esc(rp.names[s])}</span>
		<span class="bc-job">${l.job}${rp.ranks[s] ? `・${esc(rp.ranks[s])}` : ""}</span>
		<span class="bc-turn">${rp.first === s ? "先攻" : "後攻"}</span>
		<button class="mini bc-deck" data-deck="${s}">デッキ確認</button>
	</div>`;
};

const rowHtml = (rp: Replay, k: number, mine: boolean): string => {
	const end = rp.winner === 2 ? "引き分け" : rp.winner === 3 ? "両者敗北" : "";
	return `<div class="bc-card" data-k="${k}">
		<div class="bc-meta">${rp.shared ? `<b class="bc-tag">共有</b>` : ""}${KIND_NAME[rp.kind]}・${rp.turns}ターン${end ? `・${end}` : ""}${rp.resign ? "・こうさん" : ""}・${whenText(rp.at)}${rp.cards !== cardsHash() ? `<em title="カードが変わったので、とちゅうで止まるかもしれない">旧カード</em>` : ""}</div>
		<div class="bc-vs">
			${sideHtml(rp, 0)}
			<div class="bc-mid">
				<span class="bc-x">VS</span>
				<button class="bc-watch">観戦</button>
				<span class="bc-acts"><button class="mini bc-share" title="共有コードをコピー" aria-label="共有">${gi("share")}</button><button class="mini bc-save" title="テキストファイルで保存" aria-label="テキストで保存">${gi("save")}</button>${mine ? `<button class="mini bc-del" aria-label="削除">×</button>` : ""}</span>
			</div>
			${sideHtml(rp, 1)}
		</div>
	</div>`;
};

/** デッキの中身（コストの順。同じカードは枚数をまとめる） */
const deckHtml = (ids: string[]): string => {
	const cnt = new Map<string, number>();
	for (const id of sortCards(ids)) cnt.set(id, (cnt.get(id) ?? 0) + 1);
	return [...cnt]
		.map(
			([id, n]) =>
				`<span class="bc-dc" data-id="${id}">${cardHtml(card(id))}${n > 1 ? `<b>×${n}</b>` : ""}</span>`,
		)
		.join("");
};

/** リプレイをテキストファイルにしてダウンロードする */
export const downloadReplay = async (rp: Replay): Promise<void> => {
	// 先頭の BOM は、Windows のメモ帳などで文字化けしないように
	const blob = new Blob(["\uFEFF", await replayText(rp)], {
		type: "text/plain;charset=utf-8",
	});
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = replayFileName(rp);
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
};

type Tab = "mine" | Cls;

export const renderChannel = (
	app: HTMLElement,
	prof: Profile,
	save: () => void,
	back: () => void,
	/** リプレイを見る（もどるときは again を呼ぶ） */
	watch: (rp: Replay, again: () => void) => void,
	tab: Tab = "mine",
): void => {
	/** 画面をはなれたら、作りかけの「みんなの対戦」を止める */
	let gen = 0;
	const ov = () => app.querySelector("#overlay") as HTMLElement;
	const close = () => {
		ov().onclick = null;
		ov().innerHTML = "";
	};
	const again = () => renderChannel(app, prof, save, back, watch, tab);

	const showDeck = (rp: Replay, s: Side) => {
		const l = leaderOf(rp.cls[s]);
		const ids = rp.decks[s];
		const lack = [...new Set(ids)].reduce(
			(n, id) =>
				n + Math.max(0, ids.filter((x) => x === id).length - owned(prof, id)),
			0,
		);
		const draw = (msg = "") => {
			ov().innerHTML = `<div class="modal bc-deckview" style="--lc:${l.color}">
				<h2>${esc(rp.names[s])}のデッキ<small>${l.job} ${l.name}・${ids.length}枚</small></h2>
				<div class="bc-dlist">${deckHtml(ids)}</div>
				<p class="bc-note${msg ? " on" : ""}">${msg || (lack ? `持っていないカードが${lack}枚ある（コピーしても、そろうまで使えない）` : "カードをタッチで説明")}</p>
				<button class="big-btn" id="copy">このデッキをコピー</button>
				<div class="row"><button class="btn" id="close">閉じる</button></div>
			</div>`;
			for (const el of ov().querySelectorAll<HTMLElement>("[data-id]"))
				el.onclick = () => openCardInfo(el.dataset.id as string);
			(ov().querySelector("#close") as HTMLElement).onclick = close;
			(ov().querySelector("#copy") as HTMLElement).onclick = () => {
				const to = prof.decks.indexOf(null);
				if (to < 0) {
					se.ng();
					draw("デッキの枠がいっぱいでコピーできない");
					return;
				}
				prof.decks[to] = {
					cls: rp.cls[s],
					name: `${rp.names[s]}のデッキ`.slice(0, 16),
					cards: sortCards(ids),
				};
				save();
				se.buff();
				draw(`デッキの枠${to + 1}にコピーした`);
				(ov().querySelector("#copy") as HTMLButtonElement).disabled = true;
			};
		};
		draw();
		ov().onclick = (e) => {
			if (e.target === ov()) close();
		};
	};

	const showShare = async (rp: Replay) => {
		const code = await encodeReplay(rp);
		let copied = false;
		try {
			await navigator.clipboard.writeText(code);
			copied = true;
		} catch {
			// コピーできなければ、下の欄から自分でコピーしてもらう
		}
		ov().innerHTML = `<div class="modal">
			<h2>リプレイの共有</h2>
			<p>${copied ? "共有コードをコピーした。" : "下の共有コードをコピーして、"}見せたい人にわたして「コード入力」から読みこんでもらう</p>
			<textarea class="bc-code" readonly rows="4">${esc(code)}</textarea>
			<div class="row"><button class="btn" id="close">閉じる</button></div>
		</div>`;
		const ta = ov().querySelector("textarea") as HTMLTextAreaElement;
		ta.onclick = () => ta.select();
		(ov().querySelector("#close") as HTMLElement).onclick = close;
		if (copied) se.buff();
	};

	const showImport = () => {
		ov().innerHTML = `<div class="modal">
			<h2>リプレイの読みこみ</h2>
			<p>共有コードか、保存したテキストの中身をはりつける。<br>保存したテキストファイルをえらんでもよい</p>
			<textarea class="bc-code" rows="4" placeholder="HFR1.…"></textarea>
			<label class="btn bc-file">テキストファイルをえらぶ<input type="file" id="file" accept=".txt,text/plain" hidden></label>
			<p class="bc-note" id="msg"></p>
			<button class="big-btn" id="ok">読みこむ</button>
			<div class="row"><button class="btn" id="close">やめる</button></div>
		</div>`;
		const ta = ov().querySelector("textarea") as HTMLTextAreaElement;
		(ov().querySelector("#close") as HTMLElement).onclick = close;
		const load = async (src: string, ng: string) => {
			const rp = await decodeReplay(src);
			if (!rp) {
				se.ng();
				const m = ov().querySelector("#msg") as HTMLElement;
				m.textContent = ng;
				m.classList.add("on");
				return;
			}
			// 自分の対戦としてのこっているものは、そのままにする（共有のしるしで上書きしない）
			if (!loadMine().some((x) => x.id === rp.id && !x.shared)) saveMine(rp);
			se.buff();
			tab = "mine";
			draw();
		};
		(ov().querySelector("#ok") as HTMLElement).onclick = () =>
			void load(ta.value, "このコードは読めない");
		const file = ov().querySelector("#file") as HTMLInputElement;
		file.onchange = async () => {
			const f = file.files?.[0];
			if (!f) return;
			// リプレイのテキストは小さい。大きすぎるファイルは読まない
			const src = f.size > 1_000_000 ? "" : await f.text();
			void load(src, "このファイルにはリプレイが入っていない");
		};
	};

	const draw = () => {
		const my = ++gen;
		const mine = tab === "mine";
		const list = mine ? loadMine() : cpuReplays(tab as Cls);
		const next = new Date((slotNow() + 1) * HOUR_MS);
		const body = !list
			? `<p class="bc-empty">${gi("tv")}<br>対戦を受信中…</p>`
			: list.length
				? list.map((rp, k) => rowHtml(rp, k, mine)).join("")
				: `<p class="bc-empty">${gi("tv")}<br>まだ対戦の記録がない<br><small>対戦すると、直近${MINE_MAX}戦がここにのこる</small></p>`;
		app.innerHTML = `<div class="deck-ed bc">
			<header class="dk-top">
				<button class="mini" id="back">◀ ホーム</button>
				<span class="dk-title">バトルチャンネル<small>最近の対戦をリプレイで見られる</small></span>
				<button class="mini" id="import">読みこみ</button>
			</header>
			<div class="bc-tabs">
				<button class="bc-tab${mine ? " on" : ""}" data-tab="mine" title="自分の対戦">${gi("crown")}<small>自分</small></button>
				${LEADERS.map((l) => `<button class="bc-tab${tab === l.cls ? " on" : ""}" data-tab="${l.cls}" style="--lc:${l.color}" title="${l.job}"><img src="${leaderUrl(l.cls)}" alt="" draggable="false"><small>${l.job}</small></button>`).join("")}
			</div>
			<div class="bc-sub"><b>${mine ? "自分の対戦" : `${leaderOf(tab as Cls).job}の対戦`}</b><span>${mine ? `直近${MINE_MAX}戦` : `次の更新時刻 ${next.getHours()}:00`}</span></div>
			<div class="bc-list">${body}</div>
		</div><div id="overlay"></div>`;
		(app.querySelector("#back") as HTMLElement).onclick = () => {
			gen++;
			back();
		};
		(app.querySelector("#import") as HTMLElement).onclick = showImport;
		for (const b of app.querySelectorAll<HTMLElement>(".bc-tab"))
			b.onclick = () => {
				tab = b.dataset.tab as Tab;
				se.pick();
				draw();
			};
		for (const el of app.querySelectorAll<HTMLElement>(".bc-card")) {
			const rp = (list as Replay[])[Number(el.dataset.k)];
			(el.querySelector(".bc-watch") as HTMLElement).onclick = () => {
				gen++;
				watch(rp, again);
			};
			(el.querySelector(".bc-share") as HTMLElement).onclick = () =>
				void showShare(rp);
			(el.querySelector(".bc-save") as HTMLElement).onclick = () => {
				se.buff();
				void downloadReplay(rp);
			};
			for (const b of el.querySelectorAll<HTMLElement>(".bc-deck"))
				b.onclick = () => showDeck(rp, Number(b.dataset.deck) as Side);
			const del = el.querySelector<HTMLElement>(".bc-del");
			if (del)
				del.onclick = () => {
					if (!del.classList.contains("warn")) {
						del.classList.add("warn");
						del.textContent = "消す";
						se.pick();
						return;
					}
					removeMine(rp.id);
					se.coin();
					draw();
				};
		}
		// みんなの対戦がまだなら、画面を出してから1戦ずつ作る
		if (!list && !mine) {
			const cls = tab as Cls;
			const step = () => {
				if (my !== gen) return;
				if (makeCpu(cls)) draw();
				else setTimeout(step, 30);
			};
			setTimeout(step, 60);
		}
	};
	draw();
};
