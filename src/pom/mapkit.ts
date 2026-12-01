// 地図を書くための小さな道具。ステージの地図（area*.ts）から使う。
//
// 部屋は区切り（同じ行数の文字のまとまり）を左からつないで作る。
// 区切りの行数が足りない分は上に空を足す。区切りの中で行の長さが違うと起動時に止まる。

export const dots = (w: number): string => ".".repeat(w);
export const fill = (ch: string, w: number): string => ch.repeat(w);
export const rep = (row: string, n: number): string[] =>
	Array<string>(n).fill(row);

/** 区切りを横につなぐ */
export const join = (...segs: string[][]): string[] => {
	const h = Math.max(...segs.map((s) => s.length));
	const out = Array<string>(h).fill("");
	segs.forEach((seg, i) => {
		const w = seg[0].length;
		for (const r of seg)
			if (r.length !== w) throw new Error(`区切り${i}の行の長さがちがう：${r}`);
		const pad = h - seg.length;
		for (let y = 0; y < h; y++) out[y] += y < pad ? dots(w) : seg[y - pad];
	});
	return out;
};

/** 部屋の行がみな同じ長さか確かめる（縦長の部屋に使う） */
export const rows = (...r: string[]): string[] => {
	const w = r[0].length;
	for (const x of r)
		if (x.length !== w) throw new Error(`行の長さがちがう：${x}`);
	return r;
};
