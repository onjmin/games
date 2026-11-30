import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";

/**
 * ソフトの 置き場は src/<id>/。index.html と meta.ts が あるフォルダを 1本の ソフトとして ビルドに 入れる
 * （src/shared のように index.html が ないフォルダは 共通の 部品）。
 * フォルダを 足すだけで、ビルドにも エントリページの 一覧にも 出る（一覧は src/main.ts が meta.ts を 集める）。
 */
const SRC = join(import.meta.dirname, "src");
const softs = readdirSync(SRC, { withFileTypes: true })
	.filter((d) => d.isDirectory() && existsSync(join(SRC, d.name, "index.html")))
	.map((d) => d.name);

// GitHub Pages（https://onjmin.github.io/games/）では サブパス配信に なる。
export default defineConfig({
	root: SRC,
	base: process.env.GITHUB_PAGES ? "/games/" : "/",
	publicDir: join(import.meta.dirname, "public"),
	// NO_HMR=1 で 自動リロードを 止める（テストプレイ中に ほかの 編集で ページが 読み直されないように）
	server: process.env.NO_HMR ? { hmr: false, watch: null } : undefined,
	build: {
		outDir: join(import.meta.dirname, "build"),
		emptyOutDir: true,
		target: "es2022",
		// @onjmin/dtm（約 800KB）は 最初の BGM が 要るときに 動的 import で 読む 別チャンクなので 警告しない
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
