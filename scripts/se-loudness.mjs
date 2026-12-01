// 効果音の大きさ（ラウドネス）を測り、src/<id>/sound.ts の LOUD の表を書きかえる（鳴らし方は src/shared/sfx.ts）。
//   node scripts/se-loudness.mjs <ソフトのid（hoshifuda・pom）> [--dry-run]
//
// - src/<ソフトのid>/*.ts の def("<id>", ...) の素材を public/<ソフトのid>/se/<id>.mp3 から読む。
//   なければ RPGEN（rpgen-search の CDN）から取ってきてそこに置く（素材を足すときはこれで落とせる）。
// - ffmpeg で 48 kHz・ステレオにして ebur128（EBU R128 / ITU-R BS.1770）で M-max と true peak を測る。
//   モノラルは L=R にする（ゲームでは Web Audio が左右に同じ大きさで鳴らすため。-ac 2 だと 3 dB 下がってしまう）。
//   M は 400 ms たまるまで出ないので、末尾に 3 秒の無音を足して測る。
// - L = M-max ＋ 10·log10(400 / 有音 ms)。有音 ms は 10 ms ごとに大きいほうのチャンネルの RMS が
//   -50 dBFS を超える時間（200〜400 に丸める）。耳は約 200 ms までの音をエネルギーで足して感じるので、
//   短い音は M-max が小さく出すぎる分を足す（roguelike の scripts/measure-loudness.mjs と同じ）。
// - 頭の無音 = 有音の最初の 10 ms の 10 ms 手前まで。
// ffmpeg と ffprobe が PATH に要る。

import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAME = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!GAME) throw new Error("ソフトのid（hoshifuda・pom）を書いてください");
const SRC = join(ROOT, `src/${GAME}/sound.ts`);
const CACHE = join(ROOT, `public/${GAME}/se`);
const BEGIN = "// <loudness>";
const END = "// </loudness>";
const RATE = 48000;
const HOP = RATE / 100;
const dryRun = process.argv.includes("--dry-run");

const run = (cmd, argv, binary = false) => {
	const r = spawnSync(cmd, argv, {
		encoding: binary ? "buffer" : "utf8",
		maxBuffer: 1 << 28,
	});
	if (r.error) throw new Error(`${cmd} を実行できません: ${r.error.message}`);
	return r;
};
const round = (x) => Math.round(x * 10) / 10;

const src = readFileSync(SRC, "utf8");
// def("<id>", ...) は sound.ts のほか、同じソフトのほかのファイル（ボス・ミニゲーム）にもある
const dir = join(ROOT, `src/${GAME}`);
const all = readdirSync(dir)
	.filter((f) => f.endsWith(".ts"))
	.map((f) => readFileSync(join(dir, f), "utf8"))
	.join("\n");
const ids = [
	...new Set([...all.matchAll(/def\(\s*"([\w-]+)"/g)].map((m) => m[1])),
];
// 素材名（いまの表のコメント）はそのまま残す
const names = Object.fromEntries(
	[...src.matchAll(/^\s*"?([\w-]+)"?: \[[^\]]*\], \/\/ (.+)$/gm)].map((m) => [
		m[1],
		m[2],
	]),
);
mkdirSync(CACHE, { recursive: true });

const rows = [];
for (const id of ids) {
	const f = join(CACHE, `${id}.mp3`);
	if (!existsSync(f)) {
		const r = await fetch(
			`https://rpgen-search.pages.dev/data/audio/sound/${id}.mp3`,
		);
		if (!r.ok) throw new Error(`${id} を取れません（${r.status}）`);
		writeFileSync(f, Buffer.from(await r.arrayBuffer()));
		if (!names[id]) {
			const meta = await fetch(
				`https://rpgen-search.pages.dev/api/rpgen/sounds/${id}`,
			)
				.then((x) => x.json())
				.catch(() => null);
			if (meta?.title) names[id] = meta.title;
		}
	}
	const chs = Number.parseInt(
		run("ffprobe", [
			"-v",
			"error",
			"-select_streams",
			"a:0",
			"-show_entries",
			"stream=channels",
			"-of",
			"csv=p=0",
			f,
		]).stdout,
	);
	const st = chs === 1 ? "pan=stereo|c0=c0|c1=c0," : "";
	const e = run("ffmpeg", [
		"-hide_banner",
		"-nostats",
		"-loglevel",
		"verbose",
		"-i",
		f,
		"-ar",
		String(RATE),
		"-af",
		`${st}apad=pad_dur=3,ebur128=peak=true:framelog=verbose`,
		"-f",
		"null",
		"-",
	]).stderr;
	const ms = [...e.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
	const mmax = Math.max(...ms);
	const tp = Number(e.match(/True peak:\s*\n\s*Peak:\s*(-?[\d.]+)/)?.[1]);
	const raw = run(
		"ffmpeg",
		[
			"-hide_banner",
			"-i",
			f,
			"-ar",
			String(RATE),
			"-af",
			`${st}anull`,
			"-ac",
			"2",
			"-f",
			"f32le",
			"-",
		],
		true,
	).stdout;
	const s = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
	const n = s.length / 2;
	let active = 0;
	let first = -1;
	for (let i = 0; i + HOP <= n; i += HOP) {
		let a = 0;
		let b = 0;
		for (let k = i; k < i + HOP; k++) {
			a += s[2 * k] ** 2;
			b += s[2 * k + 1] ** 2;
		}
		if (10 * Math.log10(Math.max(a, b) / HOP + 1e-12) > -50) {
			active += 10;
			if (first < 0) first = i / RATE;
		}
	}
	const act = Math.min(400, Math.max(200, active));
	const L = round(mmax + 10 * Math.log10(400 / act));
	const head = Math.round(Math.max(0, first - 0.01) * 1000);
	rows.push({ id, L, tp: round(tp), head });
	console.log(
		`${id}\tL ${L}\tTP ${round(tp)}\t頭 ${head} ms\t${names[id] ?? ""}`,
	);
}

const key = (id) => (/^[A-Za-z_$][\w$]*$/.test(id) ? id : `"${id}"`);
const table = rows
	.map(
		(r) =>
			`\t${key(r.id)}: [${r.L}, ${r.tp}, ${r.head}],${names[r.id] ? ` // ${names[r.id]}` : ""}`,
	)
	.join("\n");
const a = src.indexOf(BEGIN);
const b = src.indexOf(END);
if (a < 0 || b < 0) throw new Error(`sound.ts に ${BEGIN} 〜 ${END} がない`);
const next = `${src.slice(0, a + BEGIN.length)}\n${table}\n\t${src.slice(b)}`;
if (dryRun) console.log("（--dry-run なので書きかえない）");
else {
	writeFileSync(SRC, next);
	console.log(`${rows.length} 音ぶんを書きかえた`);
}
