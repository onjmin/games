// エントリページ：src/<id>/meta.ts を 集めて ソフトの 一覧を 並べる。
// ソフトを 足すときは src/<id>/ に index.html と meta.ts を 置くだけで よい（vite.config.ts も 同じ 決まりで 拾う）。

import "./style.css";
import type { GameMeta } from "./shared/gameMeta";

const metas = import.meta.glob<GameMeta>("./*/meta.ts", {
	eager: true,
	import: "default",
});

const softs = Object.entries(metas)
	.map(([path, meta]) => ({ id: path.split("/")[1], meta }))
	.sort((a, b) => a.meta.order - b.meta.order || a.id.localeCompare(b.id));

const el = <K extends keyof HTMLElementTagNameMap>(
	tag: K,
	cls: string,
	text?: string,
): HTMLElementTagNameMap[K] => {
	const e = document.createElement(tag);
	e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};

const list = document.querySelector("#softs");
if (list) {
	for (const { id, meta } of softs) {
		const li = el("li", "");
		const a = el("a", "soft");
		a.href = `${import.meta.env.BASE_URL}${id}/`;
		a.style.setProperty("--soft-color", meta.color);

		const label = el("div", "soft-label");
		const img = el("img", "soft-thumb");
		img.src = meta.thumbnail;
		img.alt = "";
		img.width = 320;
		img.height = 180;
		label.appendChild(img);
		a.appendChild(label);

		const body = el("div", "soft-body");
		const title = el("h2", "soft-title", meta.title);
		if (meta.badge) title.appendChild(el("span", "soft-badge", meta.badge));
		body.append(
			el("p", "soft-genre", meta.genre),
			title,
			el("p", "soft-desc", meta.description),
		);
		if (meta.controls)
			body.appendChild(el("p", "soft-controls", meta.controls));
		a.appendChild(body);
		li.appendChild(a);
		list.appendChild(li);
	}

	// まだ ない ソフトの 空きスロット（棚らしさ）
	const empty = el("li", "");
	const slot = el("div", "soft soft-empty");
	slot.append(el("p", "", "つぎの ソフト"), el("p", "", "じゅんびちゅう…"));
	empty.appendChild(slot);
	list.appendChild(empty);

	// 矢印キーで となりの ソフトへ
	const links = [...list.querySelectorAll<HTMLAnchorElement>("a.soft")];
	addEventListener("keydown", (e) => {
		const i = links.indexOf(document.activeElement as HTMLAnchorElement);
		const step =
			e.key === "ArrowRight" || e.key === "ArrowDown"
				? 1
				: e.key === "ArrowLeft" || e.key === "ArrowUp"
					? -1
					: 0;
		if (!step || links.length === 0) return;
		e.preventDefault();
		const next = i < 0 ? 0 : (i + step + links.length) % links.length;
		links[next].focus();
	});
}
