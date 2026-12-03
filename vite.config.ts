import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";
import { localFile } from "./vite-local-file";
import { record } from "./vite-record";

/**
 * ソフトは src/<id>/ に置く。index.html と meta.ts があるフォルダを1本のソフトとしてビルドに入れる
 * （src/shared のように index.html がないフォルダは共通の部品）。
 * フォルダを足すだけで、ビルドにもトップページの一覧にも出る（一覧は src/main.ts が meta.ts を集める）。
 */
const SRC = join(import.meta.dirname, "src");
const softs = readdirSync(SRC, { withFileTypes: true })
	.filter((d) => d.isDirectory() && existsSync(join(SRC, d.name, "index.html")))
	.map((d) => d.name);

// GitHub Pages（https://onjmin.github.io/games/）ではサブパスで配信する。
export default defineConfig({
	root: SRC,
	base: process.env.GITHUB_PAGES ? "/games/" : "/",
	publicDir: join(import.meta.dirname, "public"),
	// 開発サーバーだけ：オリカの絵・音声をPCのファイルのパスで読む。戦車の訓練記録を recordings/ に書く
	plugins: [localFile(), record()],
	// NO_HMR=1 で自動リロードを止める（テストプレイ中に、ほかの編集でページが読み直されないように）
	server: process.env.NO_HMR ? { hmr: false, watch: null } : undefined,
	build: {
		outDir: join(import.meta.dirname, "build"),
		emptyOutDir: true,
		target: "es2022",
		// @onjmin/dtm（約800KB）は最初のBGMが要るときに動的 import で読む別チャンクなので警告しない
		chunkSizeWarningLimit: 1000,
		rolldownOptions: {
			input: {
				index: join(SRC, "index.html"),
				...Object.fromEntries(
					softs.map((id) => [id, join(SRC, id, "index.html")]),
				),
			},
		},
	},
});
