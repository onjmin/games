/**
 * ソフト 1本の 名札。src/<id>/meta.ts が default export する。
 * エントリページ（src/main.ts）は これを 集めて 一覧に 並べる。
 */
export interface GameMeta {
	/** ソフトの 名前 */
	title: string;
	/** ジャンル（アクション・パズル など） */
	genre: string;
	/** 一覧に 出す ひとこと */
	description: string;
	/** 一覧の 絵（import した 画像の URL） */
	thumbnail: string;
	/** ラベルの 色（カードの ふちどり） */
	color: string;
	/** 小さいほど 前に 並ぶ */
	order: number;
	/** 「試作」など、名前の 横に 出す 札 */
	badge?: string;
	/** あそびかたの 短い メモ（一覧の カードに 出す） */
	controls?: string;
}
