// 部屋の 地図の しくみ。1文字＝1マス（16px）。地図の 中身は stages.ts。
//
// マス：
//   . 空   # 地面   X 石   = 雲（下から すりぬけ・上に 乗れる）   B ほしブロック（こわせる・すいこめる）
//   ^ トゲ   V 天井の トゲ   I すべる 氷   Z こおりブロック（ほのお・ハンマーで こわれる）
//   C ひびわれ ブロック（いし・ハンマーで こわれる）   R 乗ると くずれる 岩（しばらくで もどる）
//   L 溶岩   T くい（ハンマー・いしで うちこむ）   M バネキノコ   1 2 リズム ブロック（交互に 出る）
//   H 鉄の とびら（スイッチ Q を たたくと しばらく ひらく）
//   J つたの カーテン（剣・ブーメラン・斧で 切れる・ほのお／ドラゴンの 火で もえ広がる）
//   W まるたの かべ（斧だけが 割れる）
// もの：
//   * えらべる コピーの 星（RoomDef.gifts）
//   P はじまり   F 中間の 旗   D つぎの 部屋への 扉   G ゴールの 星   K ボス
//   o 星のかけら   a りんご   u 1UP   S ひみつの たね（ステージに 3つ）   Q スイッチ
//   Y 溶岩の ふんか（すぐ 下が 溶岩）   y つらら（すぐ 上が 天井）
//   _ うきいかだ（しおに のって 上下）   m 横に 動く 床   l たてに 動く 床   | 動く 床の おりかえし
// 敵：
//   w ドングリン   f ヒノコ（ほのお）   c キリハ（ブーメラン）   s ピリリ（でんき）   g イガグリ
//   i ユキマル（こおり）   r ゴロ（いし）   p カサッコ（パラソル）   h トンテン（ハンマー）
//   n プクリ（魚）   k ハサミン（かに）
//   j ナイトン（剣）   x キコリス（斧）   d ドラコロ（ドラゴン・飛ぶ）   v マジョリン（魔女・飛ぶ）
//   e ユニポコ（ユニコーン）
//   b ガーゴ（いせきの 石像。そばを とおると とびかかる）   t スミッコ（水の たこ。すみを ふく）
//   z グリピィ（雪山の グリフォンの ひな。ななめに まいおりる）

import { type Sky, type Theme, TILE } from "./art";
import { type Ability, T } from "./consts";
import type { AnyBossKind, MidKind } from "./rivals";

export interface Spawn {
	ch: string;
	tx: number;
	ty: number;
}

/** 水・溶岩の 高さが かわる 部屋 */
export interface FloodDef {
	kind: "water" | "lava";
	/** 水面の 行（低い とき・高い とき） */
	low: number;
	high: number;
	/** tide：満ち引きを くりかえす　rise：プレイヤーが trigger の 行より 上に 来たら 上がりつづける */
	mode: "tide" | "rise";
	trigger?: number;
	/** rise の はやさ（px／フレーム） */
	speed?: number;
}

/** ときどき 強い 風が ふく 部屋 */
export interface WindDef {
	/** [左の 列, 右の 列, 向き（1＝右へ ふく・-1＝左へ ふく）] */
	zones: [number, number, number][];
	/** しずか → 予告 → 強風 の 長さ（フレーム） */
	calm: number;
	warn: number;
	gust: number;
}

export interface RoomDef {
	rows: string[];
	sky: Sky;
	theme: Theme;
	flood?: FloodDef;
	wind?: WindDef;
	/** ボスの 部屋（曲を かえる） */
	boss?: boolean;
	/** この 部屋の K の ボス（なければ ステージの ボス）。ボスラッシュで 使う */
	bossKind?: AnyBossKind;
	bossHp?: number;
	/** 黒幕に とりつかれた ボス（むらさきに 光る） */
	possessed?: boolean;
	/** 中ボス：x 列から 画面 1つぶんで 画面が とまり、たおすまで すすめない */
	mids?: { x: number; kind: MidKind }[];
	/** カゲポムが 遠くから のぞく（ポムが この 列を こえたら 画面の 右に 出る） */
	peek?: number;
	/** * の 場所に ならべる コピーの 星（左から） */
	gifts?: Ability[];
}

const TILE_OF: Record<string, number> = {
	"#": TILE.GROUND,
	X: TILE.STONE,
	"=": TILE.CLOUD,
	B: TILE.STAR,
	"^": TILE.SPIKE,
	V: TILE.SPIKE_DOWN,
	I: TILE.ICE,
	Z: TILE.ICEBLOCK,
	C: TILE.CRACK,
	R: TILE.CRUMBLE,
	L: TILE.LAVA,
	T: TILE.STAKE,
	M: TILE.BOUNCE,
	"1": TILE.RHYTHM_A,
	"2": TILE.RHYTHM_B,
	H: TILE.GATE,
	J: TILE.VINE,
	W: TILE.WOOD,
};

export class Level {
	readonly w: number;
	readonly h: number;
	readonly tiles: Uint8Array;
	readonly spawns: Spawn[] = [];
	/** 動く 床の おりかえし（| の 場所） */
	private readonly markers = new Set<number>();
	/** リズム ブロック：0 なら 1 が、1 なら 2 が 出ている */
	rhythmPhase = 0;
	hasRhythm = false;
	gateOpen = false;
	hasGate = false;

	constructor(readonly def: RoomDef) {
		const rows = def.rows;
		this.h = rows.length;
		this.w = Math.max(...rows.map((r) => r.length));
		this.tiles = new Uint8Array(this.w * this.h);
		rows.forEach((row, ty) => {
			[...row].forEach((ch, tx) => {
				const t = TILE_OF[ch];
				if (t !== undefined) {
					this.tiles[ty * this.w + tx] = t;
					if (t === TILE.RHYTHM_A || t === TILE.RHYTHM_B) this.hasRhythm = true;
					if (t === TILE.GATE) this.hasGate = true;
				} else if (ch === "|") this.markers.add(ty * this.w + tx);
				else if (ch !== ".") this.spawns.push({ ch, tx, ty });
			});
		});
	}

	get sky(): Sky {
		return this.def.sky;
	}
	get theme(): Theme {
		return this.def.theme;
	}
	get pw(): number {
		return this.w * T;
	}
	get ph(): number {
		return this.h * T;
	}

	/** 左右と 上の 外は 石（出られない）、下の 外は 空（落ちる） */
	get(tx: number, ty: number): number {
		if (tx < 0 || tx >= this.w || ty < 0) return TILE.STONE;
		if (ty >= this.h) return TILE.EMPTY;
		return this.tiles[ty * this.w + tx];
	}

	set(tx: number, ty: number, v: number): void {
		if (tx >= 0 && tx < this.w && ty >= 0 && ty < this.h)
			this.tiles[ty * this.w + tx] = v;
	}

	isMarker(tx: number, ty: number): boolean {
		return this.markers.has(ty * this.w + tx);
	}

	solid(tx: number, ty: number): boolean {
		return this.solidTile(this.get(tx, ty));
	}

	solidTile(t: number): boolean {
		switch (t) {
			case TILE.GROUND:
			case TILE.STONE:
			case TILE.STAR:
			case TILE.ICE:
			case TILE.ICEBLOCK:
			case TILE.CRACK:
			case TILE.CRUMBLE:
			case TILE.STAKE:
			case TILE.BOUNCE:
			case TILE.COOLED:
			case TILE.VINE:
			case TILE.WOOD:
				return true;
			case TILE.RHYTHM_A:
				return this.rhythmPhase === 0;
			case TILE.RHYTHM_B:
				return this.rhythmPhase === 1;
			case TILE.GATE:
				return !this.gateOpen;
			default:
				return false;
		}
	}

	/** 上に 立てる（雲も 入る）。px で 聞く */
	standableAt(x: number, y: number): boolean {
		const tx = Math.floor(x / T);
		const ty = Math.floor(y / T);
		return this.solid(tx, ty) || this.get(tx, ty) === TILE.CLOUD;
	}

	/** その px の マス */
	at(x: number, y: number): number {
		return this.get(Math.floor(x / T), Math.floor(y / T));
	}
}
