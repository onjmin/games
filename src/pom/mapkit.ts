// 地図を 書く ための 小さな 道具。ステージの 地図（area*.ts）から 使う。
//
// 部屋は 区切り（同じ 行数の 文字の まとまり）を 左から つないで 作る。
// 区切りの 行数が 足りないぶんは 上に 空を 足す。区切りの 中で 行の 長さが ちがうと 起動時に 止まる。

export const dots = (w: number): string => ".".repeat(w);
export const fill = (ch: string, w: number): string => ch.repeat(w);
export const rep = (row: string, n: number): string[] =>
	Array<string>(n).fill(row);

/** 区切りを 横に つなぐ */
export const join = (...segs: string[][]): string[] => {
	const h = Math.max(...segs.map((s) => s.length));
	const out = Array<string>(h).fill("");
	segs.forEach((seg, i) => {
		const w = seg[0].length;
		for (const r of seg)
			if (r.length !== w)
				throw new Error(`区切り ${i} の 行の 長さが ちがう：${r}`);
		const pad = h - seg.length;
		for (let y = 0; y < h; y++) out[y] += y < pad ? dots(w) : seg[y - pad];
	});
	return out;
};

/** 部屋の 行が みな 同じ 長さか たしかめる（たての 部屋に 使う） */
export const rows = (...r: string[]): string[] => {
	const w = r[0].length;
	for (const x of r)
		if (x.length !== w) throw new Error(`行の 長さが ちがう：${x}`);
	return r;
};
