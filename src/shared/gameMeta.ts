/**
 * ソフト1本の名札。src/<id>/meta.ts が default export する。
 * エントリページ（src/main.ts）はこれを集めて一覧に並べる。
 */
export interface GameMeta {
	/** ソフトの名前 */
	title: string;
	/** ジャンル（アクション・パズルなど） */
	genre: string;
	/** 一覧に出す一言 */
	description: string;
	/** 一覧の絵（import した画像の URL） */
	thumbnail: string;
	/** ラベルの色（カードのふちどり） */
	color: string;
	/** 小さいほど前に並ぶ */
	order: number;
	/** 「試作」など、名前の横に出す札 */
	badge?: string;
	/** 遊び方の短いメモ（一覧のカードに出す） */
	controls?: string;
}
