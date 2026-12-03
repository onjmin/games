// ポム（プレイヤー）。
//
// 動きの決まり：
// - ←→：移動。同じ向きを素早く2回押すとダッシュ（押している間続く。空中でも勢いが残る）。
// - A：ジャンプ。空中でもう一度Aでふくらむ（ふくらむとAの連打で飛び続けられる）。
//   ドラゴンのときはふくらまずに羽ばたく（ふくらむより速く飛べる）。
//   着地の直前に押したAはジャンプの先行入力にする（ふくらまない）。
//   ふくらみはB・↓・Cで空気の玉にして吐き出す。
// - ↓：しゃがむ（当たり判定が低くなる・強風でも踏ん張れる）。しゃがんでAかBでスライディング（どの能力でも同じ）。
//   雲や動く床の上では↓＋Aで下りる。
// - B：吸いこむ（能力なし）。口に入れたらBで星を吐く・↓で飲みこむ（能力があればコピー）。
//   Bを押したままならまとめて吸いこむ（数が多いほど強い星）。違う能力を2つ以上飲みこむとコピールーレット。
//   能力があるとBは能力の技。どの能力も同じ組み合わせで技が変わる：
//     B（地面）・ダッシュ中B・空中B・↑＋B・空中で↓＋B・Bを押し続けて離す（ため）。
//   技の一覧は consts.ts の ABILITY_HINT。つなげられる技（剣の3連続など）は技の途中でB。
// - C：能力をなかま（ヘルパー）にして呼び出す。なかまがいるときや↓＋Cは能力を星にして捨てる。
// - 捨てるボタン（V・Backspace・パッドのセレクト・画面の「すてる」）：能力を星にして捨てる。
//   能力がないときにCでなかまを戻して、その能力をもらう。
// - ダメージを受けると能力は星になって飛び出す。口に入れたものはそのまま。
//
// 場所の決まり：
// - 水の中：Aで泳ぐ（水面近くでAなら水から飛び出す）。Bはどの能力でも水鉄砲
//   （↑＋Bで上・↓＋Bで下へ。下へ撃つと少し浮き上がる）。ふくらみは抜ける。
// - 氷の床：滑る（こおりのスケートは長く滑れる）。バネキノコ：跳ねる（Aを押しているともっと高く）。
// - 強風：押される。しゃがむ・壁の陰・いしで耐える。パラソルで空中にいると風に乗って遠くへ。
// - 溶岩：痛くて高く跳ね上がる（無敵中でも跳ねる）。トゲ（床・天井）：痛い（ユニコーンの突進中は平気）。
//
// 技のしくみ：this.act に今出している技（MOVESの1つ）を入れ、毎フレーム step() で動かす。
// 技は長さ（len）で終わる。dive の技は着地で終わり、diveLand() で着地の技（地をはう波など）を出す。

import type { Button, Input } from "../shared/input";
import { drawSprite, type Sprite } from "../shared/pixel";
import {
	items,
	type PomPose,
	pomSprite,
	TILE,
	type Weapon,
	weaponSprite,
} from "./art";
import {
	type Ability,
	BOUNCE,
	BOUNCE_HI,
	DASH,
	FLAP,
	GRAVITY,
	JUMP,
	MAX_FALL,
	MAX_HP,
	PUFF_FALL,
	PUFF_GRAVITY,
	SLIDE,
	STROKE,
	SWIM_FALL,
	SWIM_GRAVITY,
	SWIM_V,
	T,
	WALK,
} from "./consts";
import {
	AbilityStar,
	AirPuff,
	Boomerang,
	type Box,
	drawZaps,
	type Entity,
	Fireball,
	Flame,
	FlyingBlock,
	freezeFoe,
	hitArea,
	IceShard,
	MagicPlatform,
	MagicStar,
	overlap,
	Shockwave,
	StarShot,
	SwordWave,
	smashTile,
	ThrownAxe,
	type Tool,
	WaterShot,
	type WaveLook,
} from "./entities";
import { Helper } from "./helper";
import { se } from "./sound";
import type { World } from "./world";

export type Mode =
	| "normal"
	| "puffed"
	| "inhale"
	| "full"
	| "swallow"
	| "exhale"
	| "slide"
	| "stone";

type HurtKind = "enemy" | "spike" | "ceil" | "lava";

const SUCK_RANGE = 60;
/** 1つ吸いこんでから、まだ引き寄せているものを待つ長さ（Bを押したまま） */
const GULP_WAIT = 40;
/** 2回押しでダッシュになる間隔（フレーム） */
const DOUBLE_TAP = 14;
const SLIDE_T = 26;
/** でんきの膜が大放電になるまで（フレーム） */
const SPARK_FULL = 50;
/** ため：Bを押し続けて技が出せるようになるまで（フレーム） */
const CHARGE: Partial<Record<Ability, number>> = {
	sword: 40,
	axe: 50,
	hammer: 45,
	cutter: 40,
	witch: 45,
};
/** ためている見た目になるまで */
const CHARGE_SHOW = 14;

type MoveId =
	| "hamSwing"
	| "hamSpin"
	| "hamUp"
	| "hamPound"
	| "hamGiga"
	| "paraSwing"
	| "paraSwing2"
	| "paraTwirl"
	| "paraRush"
	| "paraHeli"
	| "paraDive"
	| "fireDash"
	| "fireRise"
	| "fireMeteor"
	| "iceSkate"
	| "iceSpikes"
	| "iceStomp"
	| "sparkBurst"
	| "sparkRush"
	| "sparkBolt"
	| "sparkDrop"
	| "cutChop"
	| "cutDash"
	| "cutDrop"
	| "rockUp"
	| "sw1"
	| "sw2"
	| "sw3"
	| "swThrust"
	| "swSpin"
	| "swRise"
	| "swPlunge"
	| "swWave"
	| "axChop"
	| "axSlam"
	| "axAir"
	| "axDrop"
	| "axWhirl"
	| "dTriple"
	| "dDive"
	| "wBroom"
	| "wLift"
	| "wBurst"
	| "uCharge"
	| "uUpper"
	| "uGallop"
	| "uStomp";

interface MoveDef {
	/** 長さ（フレーム）。dive は着地まで */
	len: number;
	/** 技の間に←→で動ける速さ */
	mv?: number;
	/** 横の勢いは技が決める */
	free?: boolean;
	/** 無敵（初めからこのフレームまで。トゲも平気・溶岩は別） */
	inv?: number;
	/** 下へ降りる技：着地で終わる */
	dive?: boolean;
	/** Aでジャンプして抜けられる（勢いは残る） */
	jumpOut?: boolean;
	/** この技の途中でBを押すとつながる技と、つなげられるフレーム */
	next?: MoveId;
	link?: number;
	/** くるくる回る（向きを交互に描く） */
	spin?: boolean;
	/** 壁にぶつかると跳ね返って終わる */
	bump?: boolean;
	/** ぶつかった壁がこの道具で壊せるなら壊して進む */
	tool?: Tool;
	pose?: PomPose;
	grav?: number;
	fall?: number;
}

const DIVE = 240;

const MOVES: Record<MoveId, MoveDef> = {
	// ハンマー：たたく・ぐるぐる・かちあげ・じならし・おおきづち（ため）
	hamSwing: { len: 20, mv: 0.6 },
	hamSpin: { len: 36, free: true, spin: true, bump: true, tool: "hammer" },
	hamUp: { len: 22, mv: 0.6 },
	hamPound: { len: DIVE, mv: 0.4, dive: true, fall: 7, pose: "dive" },
	hamGiga: { len: 34, mv: 0 },
	// パラソル：3連続振り・たて突進・くるくる上昇・かさおとし
	paraSwing: { len: 16, mv: 0.8, next: "paraSwing2", link: 6 },
	paraSwing2: { len: 16, mv: 0.8, next: "paraTwirl", link: 6 },
	paraTwirl: { len: 26, mv: 1, spin: true },
	paraRush: { len: 30, free: true, bump: true, jumpOut: true, tool: "star" },
	paraHeli: { len: 34, mv: 1.2 },
	paraDive: { len: DIVE, mv: 0.6, dive: true, fall: 6, pose: "dive" },
	// ほのお（B押しっぱなしの火の息は技でなく holdB）
	fireDash: {
		len: 26,
		free: true,
		inv: 26,
		bump: true,
		tool: "fire",
		grav: 0.1,
		fall: 1,
	},
	fireRise: { len: 24, mv: 1 },
	fireMeteor: { len: DIVE, mv: 0.5, dive: true, fall: 6.5, pose: "dive" },
	// こおり
	iceSkate: { len: 44, free: true, bump: true, jumpOut: true, pose: "slide" },
	iceSpikes: { len: 18, mv: 0 },
	iceStomp: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
	// でんき
	sparkBurst: { len: 22, mv: 0, inv: 22 },
	sparkRush: {
		len: 24,
		free: true,
		inv: 24,
		bump: true,
		tool: "star",
		grav: 0.12,
		fall: 1.2,
	},
	sparkBolt: { len: 26, mv: 0 },
	sparkDrop: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
	// ブーメラン（投げるのは技でなくすぐ出る）
	cutChop: { len: 12, mv: 0.6 },
	cutDash: { len: 22, free: true, spin: true, bump: true, tool: "blade" },
	cutDrop: { len: DIVE, mv: 0.6, dive: true, fall: 5, spin: true },
	// いし（石になる・ごろごろは mode "stone"）
	rockUp: { len: 26, mv: 0.8, inv: 16 },
	// 剣
	sw1: { len: 13, mv: 0.5, next: "sw2", link: 5 },
	sw2: { len: 13, mv: 0.5, next: "sw3", link: 5 },
	sw3: { len: 20, free: true },
	swThrust: { len: 18, free: true, bump: true, tool: "blade" },
	swSpin: { len: 20, mv: 1, spin: true, grav: 0.12, fall: 1.2 },
	swRise: { len: 22, mv: 0.8 },
	swPlunge: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
	swWave: { len: 18, mv: 0 },
	// 斧
	axChop: { len: 26, free: true, next: "axSlam", link: 14 },
	axSlam: { len: 32, mv: 0 },
	axAir: { len: 22, mv: 1, grav: 0.18 },
	axDrop: { len: DIVE, mv: 0.4, dive: true, fall: 6.5, pose: "dive" },
	axWhirl: { len: 64, mv: 1.1, spin: true },
	// ドラゴン（火の玉と火の息はすぐ出る・羽ばたきはA）
	dTriple: { len: 16, mv: 0.5 },
	dDive: {
		len: DIVE,
		free: true,
		inv: DIVE,
		dive: true,
		fall: 6,
		pose: "dive",
	},
	// 魔女（星と足場はすぐ出る）
	wBroom: {
		len: 36,
		free: true,
		bump: true,
		tool: "star",
		jumpOut: true,
		grav: 0,
		fall: 0,
		pose: "ride",
	},
	wLift: { len: 22, mv: 1.4, grav: 0, pose: "ride" },
	wBurst: { len: 18, mv: 0 },
	// ユニコーン
	uCharge: {
		len: 30,
		free: true,
		inv: 99,
		bump: true,
		tool: "star",
		jumpOut: true,
	},
	uUpper: { len: 22, mv: 0.8, inv: 12 },
	uGallop: {
		len: 18,
		free: true,
		inv: 18,
		bump: true,
		tool: "star",
		grav: 0,
		fall: 0,
	},
	uStomp: { len: DIVE, mv: 0.5, dive: true, fall: 6, pose: "dive" },
};

/** ユニコーンの技（虹の跡が残る） */
const RAINBOW_MOVES = new Set<MoveId>([
	"uCharge",
	"uUpper",
	"uGallop",
	"uStomp",
]);
const RAINBOW = [
	"#ff6a6a",
	"#ffb84a",
	"#ffe14d",
	"#7ad85a",
	"#5ab0ff",
	"#b88aff",
];

/** 今出している技 */
interface Act {
	id: MoveId;
	/** 技を始めてからのフレーム（0から） */
	k: number;
	len: number;
	/** この技でもう当てた相手 */
	hit: Set<Entity>;
	/** 技ごとのメモ（ダッシュから出した・稲妻の先など） */
	n: number;
}

/** そのフレームの動きの数値（技や場所で変わる） */
interface Phys {
	maxV: number;
	acc: number;
	grav: number;
	maxFall: number;
	freeX: boolean;
}

/** 武器の描き方 */
interface WeaponDraw {
	kind: Weapon;
	/** 0〜15（0＝前・4＝下・12＝上） */
	step: number;
	x: number;
	y: number;
	/** 体の後ろに描く */
	back: boolean;
	scale?: number;
}

export class Player {
	x = 0;
	y = 0;
	readonly w = 12;
	readonly h = 12;
	vx = 0;
	vy = 0;
	dir = 1;
	onGround = false;
	/** 乗っている動く床 */
	ride: Entity | null = null;
	hp = MAX_HP;
	inv = 0;
	stun = 0;
	mode: Mode = "normal";
	modeT = 0;
	ability: Ability = "none";
	/** 口の中身。kinds＝飲みこんだ違う能力（2つ以上でコピールーレット） */
	mouth: { ability: Ability; count: number; kinds: Ability[] } | null = null;
	/** コピールーレット：list を順に回す（i＝今のもの） */
	roulette: { list: Ability[]; i: number; t: number; at: number } | null = null;
	/** 口に入ってから経った時間（吸いこみ中に2つ目・3つ目を待つ） */
	private gulpT = 0;
	dying = false;
	t = 0;
	dashing = false;
	ducking = false;
	swimming = false;
	/** パラソルでふわり中 */
	gliding = false;
	/** ドラゴンの羽ばたきで飛んでいる */
	flying = false;

	private coyote = 0;
	private jumpHeld = false;
	private jumpBuf = 0;
	private dropT = 0;
	private landT = 0;
	private walkT = 0;
	private flapT = 0;
	private throwT = 0;
	private holdT = 0;
	private tapDir = 0;
	private tapT = -99;
	private dashDir = 0;
	/** スライディングを当てた直後：触っても痛くない */
	private guardT = 0;
	/** 大技のあとのすき（動けない） */
	private lagT = 0;
	/** 今出している技 */
	private act: Act | null = null;
	/** 技の途中で押したB（次の技へつなぐ） */
	private bufB = 0;
	/** B押しっぱなしの技（火の息・氷の息・でんきの膜・ドラゴンの火） */
	private holding = false;
	/** Bを押し続けたフレーム（ため） */
	private chargeT = 0;
	/** 空中で1回だけの技を使った印（着地で戻る） */
	private airUsed = new Set<string>();
	/** いし：ごろごろ転がる残り・ずしんと落ちる */
	private roll = 0;
	private rollAng = 0;
	private heavy = false;
	/** 虹の跡 */
	private trail: { x: number; y: number; t: number }[] = [];
	/** Aを今押しているか（バネキノコで高く跳ねる） */
	private jumpHeldNow = false;
	firing = false;
	sparking = false;
	freezing = false;
	private boomerang: Boomerang | null = null;
	private axe: ThrownAxe | null = null;
	private stars: MagicStar[] = [];
	private slab: MagicPlatform | null = null;

	get cx(): number {
		return this.x + this.w / 2;
	}
	get cy(): number {
		return this.y + this.h / 2;
	}
	get bottom(): number {
		return this.y + this.h;
	}

	/** 敵に当たる箱（体より少し小さい。しゃがみ・スライディングは低い） */
	hitbox(): { x: number; y: number; w: number; h: number } {
		const low = this.ducking || this.mode === "slide";
		return low
			? { x: this.x + 1, y: this.y + 5, w: this.w - 2, h: this.h - 5 }
			: { x: this.x + 1, y: this.y + 1, w: this.w - 2, h: this.h - 1 };
	}

	placeAt(cx: number, bottom: number): void {
		this.x = cx - this.w / 2;
		this.y = bottom - this.h;
		this.vx = 0;
		this.vy = 0;
		this.dir = 1;
		this.mode = "normal";
		this.modeT = 0;
		this.mouth = null;
		this.roulette = null;
		this.stun = 0;
		this.inv = 60;
		this.guardT = 0;
		this.jumpBuf = 0;
		this.dashing = false;
		this.ducking = false;
		this.swimming = false;
		this.gliding = false;
		this.dying = false;
		this.boomerang = null;
		this.axe = null;
		this.stars = [];
		this.slab = null;
		this.trail = [];
		this.ride = null;
		this.onGround = false;
		this.resetMoves();
	}

	/** 技の状態を全部やめる */
	private resetMoves(): void {
		this.act = null;
		this.bufB = 0;
		this.holding = false;
		this.holdT = 0;
		this.chargeT = 0;
		this.lagT = 0;
		this.flying = false;
		this.roll = 0;
		this.rollAng = 0;
		this.heavy = false;
		this.airUsed.clear();
	}

	/** 1つやられてやり直すとき */
	refill(): void {
		this.hp = MAX_HP;
		this.ability = "none";
	}

	update(w: World, input: Input): void {
		this.t++;
		if (this.inv > 0) this.inv--;
		if (this.guardT > 0) this.guardT--;
		if (this.landT > 0) this.landT--;
		if (this.throwT > 0) this.throwT--;
		if (this.flapT > 0) this.flapT--;
		if (this.jumpBuf > 0) this.jumpBuf--;
		if (this.bufB > 0) this.bufB--;
		this.modeT++;
		// コピールーレットを回している間は動けない（止めたフレームのBも技にしない）
		const spinning = !!this.roulette;
		if (spinning) this.spinRoulette(w, input);
		const ctl = this.stun === 0 && this.lagT === 0 && !spinning;
		if (this.stun > 0) this.stun--;
		if (this.lagT > 0) this.lagT--;
		const held = (b: Button) => ctl && input.down(b);
		const hit = (b: Button) => ctl && input.pressed(b);
		const ix = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);
		this.jumpHeldNow = held("a");

		this.firing = false;
		this.sparking = false;
		this.freezing = false;
		this.ducking = false;
		this.gliding = false;
		this.updateWater(w);
		if (this.onGround) this.airUsed.clear();
		const icy = this.onGround && this.onTile(w, TILE.ICE);
		const ph: Phys = {
			maxV: WALK,
			acc: this.onGround ? 0.28 : 0.16,
			grav: GRAVITY,
			maxFall: MAX_FALL,
			freeX: false,
		};
		if (this.onGround || this.swimming) this.coyote = 6;
		else if (this.coyote > 0) this.coyote--;
		const canJump = this.onGround || this.coyote > 0;

		// ダッシュ：同じ向きを素早く2回
		for (const d of [-1, 1]) {
			if (!hit(d < 0 ? "left" : "right")) continue;
			if (
				this.tapDir === d &&
				this.t - this.tapT <= DOUBLE_TAP &&
				canJump &&
				!this.swimming &&
				!this.act &&
				(this.mode === "normal" || this.mode === "full")
			) {
				this.dashing = true;
				this.dashDir = d;
				se.dash();
				w.dust(this.cx - d * 4, this.bottom);
			}
			this.tapDir = d;
			this.tapT = this.t;
		}
		this.updateCharge(w, held, ctl);

		if (this.swimming && (this.mode === "normal" || this.mode === "full")) {
			// ───── 水の中 ─────
			ph.maxV = SWIM_V;
			ph.acc = 0.1;
			ph.grav = SWIM_GRAVITY;
			ph.maxFall = held("down") ? SWIM_FALL * 1.8 : SWIM_FALL;
			if (ix !== 0) this.dir = ix;
			const wy = w.waterY ?? 0;
			if (hit("a")) {
				if (this.cy < wy + 9) {
					// 水面から飛び出す
					this.vy = -JUMP * 0.92;
					this.jumpHeld = true;
					se.splash();
				} else {
					this.vy = Math.min(this.vy, -STROKE);
					this.flapT = 10;
					se.swim();
					w.bubble(this.cx, this.y);
				}
			}
			// どの能力でもBは水鉄砲。↑で上・↓で下へ（下へ撃つと少し浮き上がる）
			if (hit("b") && this.throwT === 0) {
				if (this.mode === "full") this.spit(w);
				else {
					const aim = held("up") ? -1 : held("down") ? 1 : 0;
					w.add(
						aim === 0
							? new WaterShot(this.mouthX, this.mouthY, this.dir)
							: new WaterShot(
									this.cx,
									aim < 0 ? this.y - 1 : this.bottom + 1,
									this.dir,
									aim,
								),
					);
					if (aim > 0) this.vy = Math.min(this.vy, -1.4);
					else if (aim < 0) this.vy = Math.max(this.vy, 0.8);
					this.throwT = 12;
					se.water();
				}
			} else if (this.mode === "full" && hit("down")) this.startSwallow();
			if (this.mode === "normal" && hit("c")) this.pressC(w, held);
			// 捨てるボタン：いつでも能力を星にして捨てる
			if (hit("d") && this.ability !== "none") this.dropAbility(w, true);
			if (this.t % 50 === 0) w.bubble(this.mouthX, this.y + 2);
		} else
			switch (this.mode) {
				case "normal":
					this.normal(w, held, hit, ix, canJump, ph);
					break;
				case "puffed":
					ph.maxV = 1.2;
					ph.acc = 0.08;
					ph.grav = PUFF_GRAVITY;
					ph.maxFall = PUFF_FALL;
					if (ix !== 0) this.dir = ix;
					if (hit("a")) {
						this.vy = -FLAP;
						this.flapT = 8;
						se.puff();
					}
					if (hit("b") || hit("c") || hit("down")) this.exhale(w);
					break;
				case "inhale": {
					ph.maxV = 0;
					ph.acc = 0.25;
					const pulling = this.suck(w);
					// 1つ入ってもBを押したまま、まだ引き寄せていればまとめて吸いこむ
					if (this.mouth) this.gulpT++;
					if (
						this.mouth &&
						(!held("b") || pulling === 0 || this.gulpT > GULP_WAIT)
					) {
						this.mode = "full";
						this.modeT = 0;
						this.gulpT = 0;
						se.gulp();
					} else if (this.mouth) {
						// まだ吸いこみ中
					} else if (!held("b") && this.modeT > 16) {
						this.mode = "normal";
						this.modeT = 0;
					} else if (this.modeT % 14 === 0) se.inhale();
					break;
				}
				case "full":
					ph.maxV = this.dashing ? 2 : 1.2;
					if (ix !== 0) this.dir = ix;
					if (hit("a")) {
						if (canJump) this.jump(0.85);
						else if (this.vy > 0.3 && this.groundBelow(w)) this.jumpBuf = 8;
					} else if (this.jumpBuf > 0 && canJump) this.jump(0.85);
					if (hit("b")) this.spit(w);
					else if (hit("down")) this.startSwallow();
					break;
				case "swallow":
					ph.maxV = 0;
					ph.acc = 0.2;
					if (this.modeT >= 18) {
						const ab = this.mouth?.ability ?? "none";
						const kinds = this.mouth?.kinds ?? [];
						this.mouth = null;
						this.mode = "normal";
						this.modeT = 0;
						// 違う能力を2つ以上飲みこんだらルーレットで決める
						if (kinds.length >= 2)
							this.roulette = {
								list: kinds,
								i: Math.floor(Math.random() * kinds.length),
								t: 0,
								at: 0,
							};
						else if (ab !== "none") this.gain(w, ab);
					}
					break;
				case "exhale":
					ph.maxV = 0.6;
					if (this.modeT >= 12) {
						this.mode = "normal";
						this.modeT = 0;
					}
					break;
				case "slide": {
					ph.freeX = true;
					const k = Math.min(1, this.modeT / SLIDE_T);
					this.vx = this.dir * SLIDE * (1 - k * 0.65);
					if (this.modeT % 5 === 0 && this.onGround)
						w.dust(this.cx - this.dir * 5, this.bottom);
					if (this.modeT > 8 && hit("a") && canJump) {
						// 滑りながらジャンプ：勢いを残す
						this.mode = "normal";
						this.modeT = 0;
						this.dashing = ix === this.dir;
						this.dashDir = this.dir;
						this.jump(1);
					} else if (this.modeT >= SLIDE_T || !canJump) {
						this.mode = "normal";
						this.modeT = 0;
					}
					break;
				}
				case "stone":
					this.stoneStep(w, hit, ph);
					break;
			}
		this.updateTrail();

		// ダッシュをやめる：手を離した・振り返った・技を出した
		if (
			this.dashing &&
			(ix !== this.dashDir ||
				(this.mode !== "normal" && this.mode !== "full") ||
				this.act ||
				this.firing ||
				this.freezing ||
				this.sparking ||
				this.ducking ||
				this.swimming)
		)
			this.dashing = false;

		// 短く押すと低く跳ぶ
		if (this.jumpHeld && !held("a")) {
			if (this.vy < 0) this.vy *= 0.45;
			this.jumpHeld = false;
		}
		if (this.vy >= 0) this.jumpHeld = false;

		// 横：押した向きへは acc で速く、止まる・振り返るは地面なら素早く（氷の上は滑る）
		if (!ph.freeX) {
			let acc = ph.acc;
			if (icy) acc = this.dashing ? 0.08 : 0.05;
			const target = ix * ph.maxV;
			const dec = icy ? 0.03 : this.onGround ? Math.max(acc, 0.4) : acc;
			const speedUp =
				this.vx === 0 ||
				(Math.sign(target) === Math.sign(this.vx) &&
					Math.abs(target) > Math.abs(this.vx));
			const a = speedUp ? acc : dec;
			if (this.stun > 0) this.vx *= 0.94;
			else if (this.vx < target) this.vx = Math.min(target, this.vx + a);
			else if (this.vx > target) this.vx = Math.max(target, this.vx - a);
		}
		// 縦
		if (this.vy > ph.maxFall) this.vy = Math.max(ph.maxFall, this.vy - 0.35);
		else this.vy = Math.min(ph.maxFall, this.vy + ph.grav);

		// 強風に押される（そのフレームだけ横に足す）
		const drift = this.windDrift(w);
		this.vx += drift;
		const wasGround = this.onGround;
		const fallV = this.vy;
		if (this.dropT > 0) this.ride = null;
		const r = w.moveBody(this, this.dropT > 0);
		if (this.dropT > 0) this.dropT--;
		if (r.wallX) {
			this.vx = 0;
			if (this.mode === "slide") {
				this.mode = "normal";
				this.modeT = 0;
			}
			this.bumpWall(w);
		} else this.vx -= drift;
		if (!wasGround && this.onGround) this.landed(w, fallV);
		if (this.onGround && Math.abs(this.vx) > 0.2) this.walkT++;
		else this.walkT = 0;
		if (this.dashing && this.onGround && this.walkT % 6 === 3)
			w.dust(this.cx - this.dir * 5, this.bottom);

		if (this.y > w.level.ph + 16) w.miss();
		else if (w.lavaHit(this.hitbox())) this.hurt(w, this.cx, "lava");
		else if (this.onSpike(w)) this.hurt(w, this.cx, "spike");
		else if (this.onCeilSpike(w)) this.hurt(w, this.cx, "ceil");
	}

	/** 普通のときの入力（技・ジャンプ・羽ばたき・B・C） */
	private normal(
		w: World,
		held: (b: Button) => boolean,
		hit: (b: Button) => boolean,
		ix: number,
		canJump: boolean,
		ph: Phys,
	): void {
		if (this.act) {
			this.runAct(w, held, hit, ix, canJump, ph);
			return;
		}
		this.holdB(w, held);
		if (this.act) {
			// でんきの大放電（離した瞬間）
			this.runAct(w, held, hit, ix, canJump, ph);
			return;
		}
		if (this.firing || this.freezing) {
			ph.maxV = 0.3;
			ph.maxFall = 2;
		} else if (this.sparking) {
			ph.maxV = 0;
			ph.maxFall = 1.2;
		}
		const busy = this.firing || this.freezing || this.sparking;
		if (ix !== 0 && !busy) this.dir = ix;
		this.ducking = this.onGround && held("down") && !busy;
		if (this.ducking) ph.maxV = 0;
		else if (this.dashing) ph.maxV = DASH;
		if (this.chargeT >= CHARGE_SHOW && CHARGE[this.ability])
			ph.maxV = Math.min(ph.maxV, 0.9);
		// パラソル：空中ではゆっくり落ちる（↓で速く）
		if (
			this.ability === "parasol" &&
			!this.onGround &&
			this.vy > 0 &&
			!held("down")
		) {
			this.gliding = true;
			ph.maxFall = 1;
		}
		// ドラゴン：羽ばたいて飛ぶ（ふくらむより速い）
		if (this.flying) {
			if (this.onGround || this.ability !== "dragon") this.flying = false;
			else {
				ph.maxV = this.dashing ? 2.6 : 2.2;
				ph.acc = 0.14;
				ph.grav = 0.1;
				ph.maxFall = busy ? 0.6 : 1.1;
			}
		}

		if (hit("a")) {
			if (canJump) this.groundA(w, held);
			else if (this.vy > 0.3 && this.groundBelow(w)) this.jumpBuf = 8;
			else if (this.ability === "dragon") this.flap();
			else {
				this.mode = "puffed";
				this.modeT = 0;
				this.vy = -FLAP;
				this.flapT = 8;
				this.holding = false;
				se.puff();
			}
		} else if (this.jumpBuf > 0 && canJump) this.groundA(w, held);
		if (this.mode !== "normal") return;
		if (hit("b")) {
			if (this.ducking) this.startSlide(w);
			else this.pressB(w, held);
		}
		if (this.act) {
			this.runAct(w, held, hit, ix, canJump, ph);
			return;
		}
		if (this.mode === "normal" && hit("c")) this.pressC(w, held);
		// 捨てるボタン：いつでも能力を星にして捨てる
		if (hit("d") && this.ability !== "none") this.dropAbility(w, true);
	}

	/** 水に入った・出た */
	private updateWater(w: World): void {
		const wy = w.waterY;
		const was = this.swimming;
		this.swimming = wy !== null && this.cy > wy + 2;
		if (this.swimming === was || wy === null) return;
		if (this.swimming) {
			se.splash();
			for (let i = 0; i < 4; i++) w.bubble(this.cx + (i - 1.5) * 4, wy + 4);
			this.vy *= 0.35;
			this.dashing = false;
			// 技は水に入るとやめる（いしは沈む）
			const roll = this.roll;
			this.resetMoves();
			if (this.mode === "stone" && roll > 0) this.vx *= 0.3;
			if (this.mode === "puffed" || this.mode === "inhale") {
				// ふくらみは水の中で抜ける
				if (this.mode === "puffed")
					w.add(new AirPuff(this.mouthX, this.cy, this.dir));
				this.mode = "normal";
				this.modeT = 0;
			}
		} else if (this.vy < 0) {
			se.splash();
			w.dust(this.cx, wy + 2);
		}
	}

	/** 強風で横に流される分 */
	private windDrift(w: World): number {
		if (this.mode === "stone" || this.swimming || this.dying) return 0;
		const push = w.windPush(this);
		if (push === 0) return 0;
		let k = this.onGround ? 1.1 : 1.4;
		if (this.ducking) k = 0.2;
		else if (this.mode === "puffed") k = 2;
		else if (this.gliding) k = 2.6;
		else if (this.flying) k = 1.8;
		return push * k;
	}

	/** 着地した */
	private landed(w: World, fallV: number): void {
		// バネキノコ
		if (this.mode !== "stone" && this.onTile(w, TILE.BOUNCE)) {
			this.vy = -(this.jumpHeldNow ? BOUNCE_HI : BOUNCE);
			this.onGround = false;
			this.coyote = 0;
			this.jumpHeld = false;
			this.flying = false;
			if (this.act && MOVES[this.act.id].dive) this.endAct();
			if (this.mode === "puffed") {
				this.mode = "normal";
				this.modeT = 0;
			}
			se.boing();
			w.dust(this.cx, this.bottom);
			return;
		}
		this.flying = false;
		const a = this.act;
		if (a && MOVES[a.id].dive) {
			this.diveLand(w, a.id);
			return;
		}
		if (this.mode === "stone" && fallV > 2.4) {
			// ずしん：下のひび割れ・杭を壊し、下の敵をつぶす
			w.shake(8, 2);
			se.thud();
			w.dust(this.cx, this.bottom);
			this.smashBelow(w, "stone");
			hitArea(
				w,
				{ x: this.x - 2, y: this.bottom - 6, w: this.w + 4, h: 10 },
				3,
				this.cx,
			);
			// いんせき（空中で↓＋B）：地をはう岩の波
			if (this.heavy) {
				this.waves(w, "rock", "stone", 2);
				w.shake(12, 3);
				se.quake();
			}
			this.heavy = false;
			return;
		}
		if (fallV > 2.4) {
			this.landT = 8;
			se.land();
			w.dust(this.cx, this.bottom);
		}
	}

	/** 地面でA：雲・動く床の上で↓なら下りる・しゃがんでいればスライディング・ほかはジャンプ */
	private groundA(w: World, held: (b: Button) => boolean): void {
		this.jumpBuf = 0;
		if (held("down") && (this.onCloud(w) || this.ride)) {
			this.dropT = 10;
			this.ride = null;
			this.onGround = false;
			this.coyote = 0;
		} else if (this.ducking) this.startSlide(w);
		else this.jump(1);
	}

	private jump(k: number): void {
		this.vy = -JUMP * k;
		this.jumpHeld = true;
		this.coyote = 0;
		this.jumpBuf = 0;
		this.landT = 0;
		this.ride = null;
		se.jump();
	}

	/** ドラゴンの羽ばたき */
	private flap(): void {
		this.flying = true;
		this.vy = -2.4;
		this.flapT = 8;
		this.jumpHeld = false;
		se.flap();
	}

	private startSlide(w: World): void {
		this.mode = "slide";
		this.modeT = 0;
		this.ducking = false;
		this.dashing = false;
		this.holding = false;
		this.vx = this.dir * SLIDE;
		w.dust(this.cx - this.dir * 4, this.bottom);
		se.slide();
	}

	private startSwallow(): void {
		this.mode = "swallow";
		this.modeT = 0;
		se.swallow();
	}

	/** スライディングが敵に当たった。効いたら true（そのときは痛くない） */
	slideHit(w: World, e: Entity): boolean {
		if (!e.hurt(w, 2, this.cx)) return false;
		this.guardT = 14;
		if (!e.dead) {
			// 倒しきれない相手（ボスなど）は跳ね返る
			this.mode = "normal";
			this.modeT = 0;
			this.vx = -this.dir * 1.6;
			this.vy = -2;
		}
		return true;
	}

	/** 足もとの少し下に立てる場所がある（先行入力の判定） */
	private groundBelow(w: World): boolean {
		for (const dy of [4, 10, 16])
			for (const x of [this.x + 2, this.x + this.w - 2])
				if (w.level.standableAt(x, this.bottom + dy)) return true;
		return false;
	}

	get mouthX(): number {
		return this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
	}
	get mouthY(): number {
		return this.y + this.h * 0.55;
	}

	// ───────── 能力：入力 ─────────

	/** Bを押した：能力と組み合わせ（ダッシュ・空中・↑・空中で↓）で技を選ぶ */
	private pressB(w: World, held: (b: Button) => boolean): void {
		const up = held("up");
		const air = !this.onGround;
		const down = air && held("down");
		const dash = this.dashing;
		/** 空中で1回だけの技（着地で戻る） */
		const once = (key: string) => !this.airUsed.has(key);
		const go = (id: MoveId, n = 0) => this.startAct(id, n);
		switch (this.ability) {
			case "none":
				this.mode = "inhale";
				this.modeT = 0;
				se.inhale();
				break;
			case "fire":
				if (down) go("fireMeteor");
				else if (up && once("rise")) go("fireRise");
				else if (dash) go("fireDash");
				else this.holding = true;
				break;
			case "ice":
				if (down) go("iceStomp");
				else if (up) go("iceSpikes");
				else if (dash && !air) go("iceSkate");
				else this.holding = true;
				break;
			case "spark":
				if (down) go("sparkDrop");
				else if (up) go("sparkBolt");
				else if (dash) go("sparkRush");
				else this.holding = true;
				break;
			case "cutter":
				if (down) go("cutDrop");
				else if (dash) go("cutDash");
				else if (this.boomerang && !this.boomerang.dead) go("cutChop");
				else this.throwBoomerang(w, { up });
				break;
			case "stone":
				if (dash && !air) this.toStone(w, true, false);
				else if (up && once("rockUp")) go("rockUp");
				else this.toStone(w, false, down);
				break;
			case "parasol":
				if (down) go("paraDive");
				else if (up && once("heli")) go("paraHeli");
				else if (dash) go("paraRush");
				else go("paraSwing");
				break;
			case "hammer":
				if (down) go("hamPound");
				else if (up) go("hamUp");
				else if (dash) go("hamSpin");
				else go("hamSwing");
				break;
			case "sword":
				if (down) go("swPlunge");
				else if (up && once("rise")) go("swRise");
				else if (dash) go("swThrust");
				else if (air) go("swSpin");
				else go("sw1");
				break;
			case "axe":
				if (down) go("axDrop");
				else if (up) this.throwAxe(w);
				else if (air) go("axAir");
				else go("axChop", dash ? 1 : 0);
				break;
			case "dragon":
				if (down) go("dDive");
				else if (up) go("dTriple");
				else this.shootFire(w);
				break;
			case "witch":
				if (down && once("slab")) this.makeSlab(w);
				else if (up && once("lift")) go("wLift");
				else if (dash && once("broom")) go("wBroom");
				else this.castStar(w);
				break;
			case "unicorn":
				if (down) go("uStomp");
				else if (up && once("upper")) go("uUpper");
				else if (air) {
					if (once("gallop")) go("uGallop");
				} else go("uCharge", dash ? 1 : 0);
				break;
		}
	}

	/** ため：Bを押し続けて光ったら、離すと大技 */
	private updateCharge(
		w: World,
		held: (b: Button) => boolean,
		ctl: boolean,
	): void {
		const need = CHARGE[this.ability] ?? 0;
		if (!need || !ctl || this.mode !== "normal" || this.swimming) {
			this.chargeT = 0;
			return;
		}
		if (held("b")) {
			this.chargeT++;
			if (this.chargeT === CHARGE_SHOW) se.charge();
			if (this.chargeT === need) {
				se.chargeReady();
				w.sparkle(this.cx, this.cy, 4);
			}
			if (!this.act && this.chargeT >= CHARGE_SHOW) {
				// 光の粒が集まってくる
				if (this.chargeT < need && this.t % 3 === 0) {
					const a = Math.random() * Math.PI * 2;
					w.wind(
						this.cx + Math.cos(a) * 22,
						this.cy + Math.sin(a) * 16,
						this.cx,
						this.cy,
					);
				}
			}
			return;
		}
		if (this.chargeT >= need && !this.act) this.release(w);
		this.chargeT = 0;
	}

	/** ためて離した */
	private release(w: World): void {
		switch (this.ability) {
			case "sword":
				this.startAct("swWave");
				break;
			case "axe":
				this.startAct("axWhirl");
				break;
			case "hammer":
				this.startAct("hamGiga");
				break;
			case "cutter":
				this.throwBoomerang(w, { big: true });
				break;
			case "witch":
				this.startAct("wBurst");
				break;
		}
	}

	/** B押しっぱなしの技（火の息・氷の息・でんきの膜・ドラゴンの火の息） */
	private holdB(w: World, held: (b: Button) => boolean): void {
		if (!this.holding) {
			this.holdT = 0;
			return;
		}
		if (!held("b")) {
			if (this.ability === "spark" && this.holdT >= SPARK_FULL)
				this.startAct("sparkBurst");
			this.holding = false;
			this.holdT = 0;
			return;
		}
		this.holdT++;
		const h = this.holdT;
		switch (this.ability) {
			case "fire":
				this.firing = true;
				if (h % 3 === 1)
					w.add(new Flame(this.mouthX, this.mouthY, this.dir, this.vx));
				if (h % 10 === 1) se.fire();
				break;
			case "ice":
				this.freezing = true;
				if (h % 3 === 1)
					w.add(new IceShard(this.mouthX, this.mouthY, this.dir, this.vx));
				if (h % 10 === 1) se.icebreath();
				break;
			case "spark": {
				this.sparking = true;
				const full = h >= SPARK_FULL;
				this.sparkHit(w, full ? 30 : 24);
				if (h % 8 === 1) se.spark();
				if (h === SPARK_FULL) se.chargeReady();
				break;
			}
			case "dragon":
				// 火の玉のあとも押し続けると火の息（ほのおより太い）
				if (h > 14) {
					this.firing = true;
					if (h % 3 === 1)
						w.add(new Flame(this.mouthX, this.mouthY, this.dir, this.vx));
					if (h % 4 === 2)
						w.add(
							new Flame(
								this.mouthX,
								this.mouthY - 2,
								this.dir,
								this.vx + this.dir * 0.8,
							),
						);
					if (h % 10 === 1) se.fire();
				}
				break;
			default:
				this.holding = false;
		}
	}

	private startAct(id: MoveId, n = 0): void {
		this.act = { id, k: 0, len: MOVES[id].len, hit: new Set(), n };
		this.dashing = false;
		this.holding = false;
		this.bufB = 0;
	}

	private endAct(): void {
		this.act = null;
	}

	/** 技を1フレーム進める */
	private runAct(
		w: World,
		held: (b: Button) => boolean,
		hit: (b: Button) => boolean,
		ix: number,
		canJump: boolean,
		ph: Phys,
	): void {
		const a = this.act;
		if (!a) return;
		const m = MOVES[a.id];
		if (hit("b") && a.k > 0) this.bufB = 12;
		ph.maxV = m.mv ?? 0;
		ph.freeX = !!m.free;
		if (m.grav !== undefined) ph.grav = m.grav;
		if (m.fall !== undefined) ph.maxFall = m.fall;
		if (m.dive) ph.grav = 0.5;
		// パラソルは技の間もふわり
		if (
			this.ability === "parasol" &&
			!m.dive &&
			a.id !== "paraHeli" &&
			!this.onGround &&
			this.vy > 0 &&
			!held("down")
		) {
			this.gliding = true;
			ph.maxFall = Math.min(ph.maxFall, 1);
		}
		if (m.jumpOut && a.k > 2 && hit("a") && canJump) {
			this.endAct();
			this.dashing = ix === this.dir;
			this.dashDir = this.dir;
			this.jump(1);
			return;
		}
		this.step(w, a, held, ix, ph);
		if (this.act !== a) return;
		a.k++;
		if (m.next && this.bufB > 0 && a.k >= (m.link ?? a.len)) {
			this.startAct(m.next);
			return;
		}
		if (m.dive ? a.k > DIVE : a.k >= a.len) this.endAct();
	}

	// ───────── 能力：技の中身 ─────────

	private step(
		w: World,
		a: Act,
		held: (b: Button) => boolean,
		ix: number,
		ph: Phys,
	): void {
		const k = a.k;
		const d = this.dir;
		switch (a.id) {
			// ───── ハンマー ─────
			case "hamSwing":
				if (k === 6) se.whoosh();
				if (k >= 7 && k <= 12) {
					const got = this.strike(w, this.front(20, 6, 2), 3);
					if (k === 7 && (this.smashFront(w, "hammer", 14) || got.length)) {
						se.hammer();
						w.shake(4, 1);
					}
				}
				break;
			case "hamSpin":
				// ぐるぐるハンマー：回りながら進む
				this.vx = d * Math.max(0.8, 2.6 - k * 0.05);
				if (k % 9 === 0) {
					a.hit.clear();
					se.spin();
				}
				this.strike(w, this.around(16), 2);
				if (k % 6 === 0 && this.smashFront(w, "hammer", 12)) se.hammer();
				break;
			case "hamUp":
				// かちあげ：上のひび割れ・杭の下からも壊す
				if (k === 0 && this.onGround) this.vy = -2.6;
				if (k === 4) se.whoosh();
				if (k >= 5 && k <= 11) {
					this.strike(w, this.above(24, 20), 3);
					if (!a.n && this.smashAbove(w, "hammer")) {
						a.n = 1;
						se.hammer();
						w.shake(4, 1);
					}
				}
				break;
			case "hamPound":
				// じならし：まっすぐ落ちて着地で地をはう波
				if (k === 0) {
					this.vy = -1.6;
					se.whoosh();
				}
				this.strike(w, this.below(16, 6), 3);
				break;
			case "hamGiga":
				// おおきづち（ため）：2マス先まで壊す大振り
				if (k === 10) se.whoosh();
				if (k >= 12 && k <= 18) this.strike(w, this.front(30, 14, 2), 6);
				if (k === 12) {
					this.smashFront(w, "hammer", 14);
					this.smashFront(w, "hammer", 30);
					w.add(
						new Shockwave(
							this.cx + d * 14,
							this.bottom,
							d,
							"rock",
							"hammer",
							3,
						),
					);
					w.shake(10, 2);
					se.quake();
					se.hammer();
				}
				break;

			// ───── パラソル ─────
			case "paraSwing":
			case "paraSwing2":
				if (k === 0) se.whoosh();
				if (k < 8) {
					this.strike(w, this.front(16, 6, 0), 2);
					this.smashFront(w, "star", 12);
				}
				break;
			case "paraTwirl":
				// 3回目：くるくる回って周りじゅうに当てる
				if (k === 0) {
					se.spin();
					this.vy = Math.min(this.vy, this.onGround ? -2.2 : -1.4);
				}
				if (k === 13) a.hit.clear();
				this.strike(w, this.around(18), 2);
				break;
			case "paraRush": {
				// かさのたて：前の飛び道具をはじきながら突進
				this.vx = d * (k < 22 ? 3 : 3 - (k - 22) * 0.3);
				if (k % 10 === 0) a.hit.clear();
				this.strike(w, this.front(14, 4, 0), 2);
				const shield = this.front(18, 8, 2);
				for (const e of w.entities)
					if (e.shot && !e.dead && overlap(shield, e)) {
						e.die(w);
						se.block();
					}
				break;
			}
			case "paraHeli":
				// くるくる上昇：傘を回してふわっと上がる
				if (k === 0) se.spin();
				if (k < 14) this.vy = Math.max(this.vy - 0.55, -2.8);
				else {
					ph.grav = 0.06;
					ph.maxFall = 0.6;
				}
				if (k < 20) {
					this.strike(w, this.above(26, 14), 2);
					this.smashAbove(w, "star");
				}
				if (k % 8 === 0) se.glide();
				break;
			case "paraDive": {
				// かさおとし：閉じた傘でまっすぐ降りる。敵に当たると跳ねる
				const got = this.strike(w, this.below(12, 8), 2);
				if (got.length) {
					this.vy = -4;
					this.endAct();
					se.boing();
				}
				break;
			}

			// ───── ほのお ─────
			case "fireDash":
				// 火の玉タックル：無敵でまっすぐ。氷・つたを溶かして進む
				if (k === 0) {
					se.fire();
					this.vy = Math.min(this.vy, 0);
				}
				this.vx = d * (k < 20 ? 4 : 4 - (k - 20) * 0.5);
				this.strike(w, this.around(11), 3);
				this.smashFront(w, "fire", 10);
				if (k % 2 === 0)
					w.ember(this.cx - d * 6, this.cy + (Math.random() - 0.5) * 8);
				if (k % 8 === 0) se.fire();
				break;
			case "fireRise":
				// ほのおのはしら：火を噴き下ろして上へ
				if (k === 0) {
					this.vy = -5.4;
					this.airUsed.add("rise");
					se.fire();
				}
				if (k < 14) {
					this.strike(
						w,
						{ x: this.x - 3, y: this.y - 8, w: this.w + 6, h: this.h + 8 },
						2,
					);
					this.smashAbove(w, "fire");
					if (k % 2 === 0) w.add(new Flame(this.cx, this.bottom - 2, 0, 0));
				}
				break;
			case "fireMeteor":
				// 流星おとし：下の氷を溶かしながら落ちる。着地で火が走る
				if (k === 0) {
					this.vy = Math.max(this.vy, 2);
					se.fire();
				}
				this.strike(w, this.below(14, 6), 3);
				this.smashBelow(w, "fire");
				if (k % 2 === 0) w.ember(this.cx + (Math.random() - 0.5) * 10, this.y);
				break;

			// ───── こおり ─────
			case "iceSkate": {
				// スケート：氷の上では長く滑る。足もとの溶岩は固めて渡る
				if (k === 0) {
					se.icebreath();
					if (this.onTile(w, TILE.ICE)) a.len += 22;
				}
				const left = a.len - k;
				this.vx = d * (left < 8 ? left * 0.4 : 3.2);
				if (k > 2 && !this.onGround) {
					this.endAct();
					break;
				}
				this.freezeHit(w, this.front(12, 2, 2), 2);
				const ty = Math.floor((this.bottom + 2) / T);
				for (const x of [this.cx, this.cx + d * 10]) {
					const tx = Math.floor(x / T);
					if (w.level.get(tx, ty) === TILE.LAVA) w.coolLava(tx, ty);
				}
				if (k % 4 === 0) w.dust(this.cx - d * 5, this.bottom);
				break;
			}
			case "iceSpikes":
				// つらら三本：上と斜め上へ
				if (k === 4) {
					for (const [dx, vy] of [
						[0, -3.4],
						[0.55, -3],
						[-0.55, -3],
					])
						w.add(new IceShard(this.cx, this.y, dx * d, 0, vy));
					se.icebreath();
					se.freeze();
				}
				break;
			case "iceStomp":
				// しもふみ：下の溶岩を固めてその上に降りる
				if (k === 0) {
					this.vy = Math.max(this.vy, 1.5);
					se.icebreath();
				}
				for (const dy of [2, 8]) {
					const ty = Math.floor((this.bottom + dy) / T);
					for (const x of [this.x + 2, this.x + this.w - 2]) {
						const tx = Math.floor(x / T);
						if (w.level.get(tx, ty) === TILE.LAVA) w.coolLava(tx, ty);
					}
				}
				this.freezeHit(w, this.below(14, 6), 2);
				break;

			// ───── でんき ─────
			case "sparkBurst": {
				// 大放電：広がる電気の輪
				if (k === 0) {
					se.burst();
					w.flash(3);
					w.shake(6, 1);
				}
				const r = 8 + k * 2.6;
				a.n = r;
				for (const e of w.entities) {
					if (!e.enemy || e.dead || a.hit.has(e)) continue;
					if (Math.hypot(e.cx - this.cx, e.cy - this.cy) < r + 6) {
						a.hit.add(e);
						e.hurt(w, 3, this.cx);
					}
				}
				if (k % 3 === 0) this.breakStarsAround(w, r);
				break;
			}
			case "sparkRush":
				// いなずまタックル：無敵でまっすぐ
				this.vx = d * (k < 18 ? 3.6 : 3.6 - (k - 18) * 0.5);
				if (k % 6 === 0) {
					a.hit.clear();
					se.spark();
				}
				this.strike(w, this.around(16), 2);
				this.smashFront(w, "star", 10);
				break;
			case "sparkBolt": {
				// かみなりのはしら：頭の上へ伸びる。ほしブロックは突き破る
				const tx = Math.floor(this.cx / T);
				const ty0 = Math.floor((this.y - 2) / T);
				let top = this.y - 96;
				for (let ty = ty0; ty >= ty0 - 6; ty--)
					if (w.level.solid(tx, ty)) {
						top = Math.max(top, (ty + 1) * T);
						break;
					}
				a.n = top;
				if (k === 3) se.bolt();
				if (k >= 3 && k <= 20) {
					if (k % 8 === 3) a.hit.clear();
					this.strike(
						w,
						{ x: this.cx - 6, y: top, w: 12, h: Math.max(4, this.y - top) },
						2,
					);
					const hy = Math.floor((top - 1) / T);
					if (k % 4 === 3 && w.level.get(tx, hy) === TILE.STAR)
						w.breakTile(tx, hy);
				}
				break;
			}
			case "sparkDrop":
				// ずどん：降りて着地で地をはう電気
				if (k === 0) {
					this.vy = Math.max(this.vy, 2);
					se.spark();
				}
				this.strike(w, this.below(14, 6), 2);
				if (k % 6 === 0) se.spark();
				break;

			// ───── ブーメラン ─────
			case "cutChop":
				// てがたな（ブーメランが飛んでいる間）
				if (k === 0) se.slash();
				if (k >= 2 && k <= 6) this.strike(w, this.front(14, 4, 0), 1);
				if (k === 2) this.smashFront(w, "blade", 10);
				break;
			case "cutDash":
				// せんぷう切り：刃を回して突進
				if (k === 0) se.spin();
				this.vx = d * (k < 16 ? 3.4 : 3.4 - (k - 16) * 0.5);
				if (k % 8 === 0) a.hit.clear();
				this.strike(w, this.around(13), 2);
				if (k % 4 === 0) this.smashFront(w, "blade", 10);
				break;
			case "cutDrop": {
				// 回転おとし：下のつたも切る。敵で跳ねる
				if (k === 0) {
					this.vy = Math.max(this.vy, 1.5);
					se.spin();
				}
				this.smashBelow(w, "blade");
				const got = this.strike(w, this.below(16, 8), 2);
				if (got.length) {
					this.vy = -4.4;
					this.endAct();
					se.slash();
				}
				break;
			}

			// ───── いし ─────
			case "rockUp":
				// いしあたま：頭だけ石にして跳び上がる。上のひび割れを壊す
				if (k === 0) {
					this.vy = -4.6;
					this.airUsed.add("rockUp");
					se.stoneOn();
				}
				if (k < 16) {
					this.strike(w, this.above(14, 6), 3);
					if (this.smashAbove(w, "stone")) {
						se.thud();
						w.shake(4, 1);
					}
				}
				break;

			// ───── 剣 ─────
			case "sw1":
			case "sw2":
				if (k === 1) se.slash();
				if (k >= 2 && k <= 6)
					this.strike(w, this.front(18, a.id === "sw1" ? 8 : 10, 2), 2);
				if (k === 3) this.smashFront(w, "blade", 12);
				break;
			case "sw3":
				// しめの大切り：踏みこんで振り下ろす
				this.vx = k < 8 ? d * 2.2 : this.vx * 0.6;
				if (k === 6) {
					se.slashBig();
					w.shake(3, 1);
					this.smashFront(w, "blade", 12);
					this.smashFront(w, "blade", 26);
				}
				if (k >= 6 && k <= 12) this.strike(w, this.front(24, 14, 4), 4);
				break;
			case "swThrust":
				// つき：ダッシュの勢いでまっすぐ貫く
				if (k === 0) se.thrust();
				this.vx = d * (k < 10 ? 4.2 : Math.max(0, 4.2 - (k - 10) * 0.5));
				this.strike(
					w,
					{
						x: d > 0 ? this.x + this.w - 2 : this.x - 18,
						y: this.cy - 4,
						w: 20,
						h: 8,
					},
					3,
				);
				if (k % 3 === 0) this.smashFront(w, "blade", 16);
				break;
			case "swSpin":
				// 回転切り（空中）：初めの1回はふわっと浮く
				if (k === 0) {
					se.spin();
					if (!this.airUsed.has("spin")) {
						this.vy = Math.min(this.vy, -1.4);
						this.airUsed.add("spin");
					}
				}
				if (k === 10) a.hit.clear();
				this.strike(w, this.around(18), 2);
				if (k % 5 === 0) {
					this.smashFront(w, "blade", 12, 1);
					this.smashFront(w, "blade", 12, -1);
				}
				break;
			case "swRise":
				// のぼり切り
				if (k === 0) {
					this.vy = -5.6;
					this.airUsed.add("rise");
					se.slashBig();
				}
				if (k < 12) {
					this.strike(w, this.front(16, 22, 0), 3);
					this.smashAbove(w, "blade");
				}
				break;
			case "swPlunge": {
				// したづき：敵に当たると跳ねる（空中の技ももう一度使える）
				if (k === 0) {
					this.vy = Math.max(this.vy, 1.5);
					se.thrust();
				}
				this.smashBelow(w, "blade");
				const got = this.strike(w, this.below(10, 10), 3);
				if (got.length) {
					this.vy = -5;
					this.airUsed.clear();
					this.endAct();
					se.slash();
				}
				break;
			}
			case "swWave":
				// つるぎの波（ため）
				if (k === 3) {
					w.add(new SwordWave(this.cx + d * 10, this.cy, d));
					se.wave();
				}
				if (k >= 3 && k <= 7) this.strike(w, this.front(18, 8, 2), 2);
				break;

			// ───── 斧 ─────
			case "axChop":
				// まき割り（ダッシュからなら踏みこむ）。丸太を割る
				this.vx = a.n && k < 8 ? d * 2.4 : this.vx * 0.7;
				if (k === 8) se.whoosh();
				if (k === 10) {
					se.chop();
					if (this.smashFront(w, "axe", 14)) w.shake(3, 1);
				}
				if (k >= 10 && k <= 15) this.strike(w, this.front(24, 10, 2), 4);
				break;
			case "axSlam":
				// たたきつけ：地をはう波が丸太・つたを割って進む
				if (k === 6) se.whoosh();
				if (k === 12) {
					this.smashFront(w, "axe", 14);
					w.add(
						new Shockwave(
							this.cx + d * 12,
							this.bottom,
							d,
							"rock",
							"axe",
							3,
							30,
						),
					);
					w.shake(8, 2);
					se.quake();
				}
				if (k >= 12 && k <= 16) this.strike(w, this.front(26, 6, 4), 5);
				break;
			case "axAir":
				// 空中わり：前と下に振り下ろす
				if (k === 4) se.whoosh();
				if (k === 6) {
					se.chop();
					this.smashFront(w, "axe", 12);
				}
				if (k >= 6 && k <= 12) this.strike(w, this.front(22, 8, 10), 4);
				break;
			case "axDrop":
				// 大木おとし：下の丸太を割りながら落ちる
				if (k === 0) {
					this.vy = -2;
					se.whoosh();
				}
				this.smashBelow(w, "axe");
				this.strike(w, this.below(14, 8), 4);
				break;
			case "axWhirl":
				// つむじかぜ（ため）：←→で向きを変えながら回る。終わると目が回る
				if (ix !== 0) this.dir = ix;
				if (k % 10 === 0) {
					a.hit.clear();
					se.spin();
				}
				this.strike(w, this.around(22), 3);
				if (k % 8 === 0) {
					this.smashFront(w, "axe", 14, 1);
					this.smashFront(w, "axe", 14, -1);
				}
				if (k === a.len - 1) this.lagT = 16;
				break;

			// ───── ドラゴン ─────
			case "dTriple":
				// 三つまた火の玉：上・斜め上・前
				if (k === 3) {
					for (const ang of [-1.2, -0.7, -0.2])
						w.add(
							new Fireball(
								this.mouthX,
								this.mouthY,
								d * Math.cos(ang) * 3.2,
								Math.sin(ang) * 3.2,
							),
						);
					this.throwT = 12;
					se.fireball();
				}
				break;
			case "dDive":
				// 斜め急降下：無敵。ひび割れを壊し、着地で火が走る
				if (k === 0) {
					this.flying = false;
					se.swoop();
				}
				this.vx = d * 2.6;
				this.vy = 5.5;
				this.strike(w, this.around(12), 3);
				this.smashBelow(w, "stone");
				this.smashFront(w, "stone", 9);
				if (k % 2 === 0) w.ember(this.cx - d * 6, this.y);
				break;

			// ───── 魔女 ─────
			case "wBroom":
				// ほうき突進：落ちずにまっすぐ飛ぶ（すき間を越えられる）
				if (k === 0) {
					se.broom();
					this.airUsed.add("broom");
				}
				this.vx = d * (k < 30 ? 3.6 : 3.6 - (k - 30) * 0.4);
				this.vy = 0;
				if (k % 10 === 0) a.hit.clear();
				this.strike(w, this.front(12, 4, 2), 2);
				if (k % 3 === 0) w.sparkle(this.cx - d * 12, this.bottom, 1);
				break;
			case "wLift":
				// ほうきで上へ
				if (k === 0) {
					se.broom();
					this.airUsed.add("lift");
				}
				if (k < 18) this.vy = -3.4;
				else ph.grav = GRAVITY;
				this.strike(w, this.above(14, 6), 2);
				if (k % 3 === 0) w.sparkle(this.cx, this.bottom + 4, 1);
				break;
			case "wBurst":
				// 星のはなび（ため）：8方向に星を飛ばす
				if (k === 4) {
					for (let i = 0; i < 8; i++) {
						const ang = (i * Math.PI) / 4;
						w.add(
							new MagicStar(
								this.cx,
								this.cy,
								Math.cos(ang) * 2.6,
								Math.sin(ang) * 2.6,
								false,
							),
						);
					}
					se.burst();
					w.flash(2);
				}
				break;

			// ───── ユニコーン ─────
			case "uCharge": {
				// つの突進：無敵・トゲの上も走れる。Bを押し続けると長く
				if (k === 0) se.neigh();
				if (held("b") && k < 84) a.len = Math.max(a.len, k + 9);
				const left = a.len - k;
				const top = a.n ? 3.8 : 3.4;
				this.vx =
					d * (k < 4 && !a.n ? 1.6 + k * 0.5 : left < 8 ? left * 0.4 : top);
				if (k % 12 === 0) a.hit.clear();
				this.strike(w, this.front(12, 4, 2), 3);
				this.smashFront(w, "star", 10);
				if (k % 8 === 0 && this.onGround) {
					se.gallop();
					w.dust(this.cx - d * 5, this.bottom);
				}
				break;
			}
			case "uUpper":
				// つのアッパー
				if (k === 0) {
					this.vy = -5.2;
					this.airUsed.add("upper");
					se.neigh();
				}
				if (k < 12) {
					this.strike(
						w,
						{
							x: this.x - 2 + d * 4,
							y: this.y - 14,
							w: this.w + 4,
							h: this.h + 10,
						},
						3,
					);
					this.smashAbove(w, "star");
				}
				break;
			case "uGallop":
				// 空かけ：空中をまっすぐ駆ける
				if (k === 0) {
					se.gallop();
					this.airUsed.add("gallop");
				}
				this.vx = d * 3.8;
				this.vy = 0;
				this.strike(w, this.front(12, 4, 2), 3);
				break;
			case "uStomp": {
				// ひづめふみ：敵に当たると高く跳ねて空中の技が戻る
				if (k === 0) this.vy = Math.max(this.vy, 2);
				const got = this.strike(w, this.below(14, 8), 3);
				if (got.length) {
					this.vy = -5;
					this.airUsed.clear();
					this.endAct();
					se.boing();
				}
				break;
			}
		}
	}

	/** 降りる技の着地 */
	private diveLand(w: World, id: MoveId): void {
		this.endAct();
		w.dust(this.cx, this.bottom);
		switch (id) {
			case "hamPound":
				this.smashBelow(w, "hammer");
				this.waves(w, "rock", "hammer", 2);
				this.landHit(w, 3);
				w.shake(10, 2);
				se.quake();
				this.lagT = 10;
				break;
			case "paraDive":
			case "cutDrop":
				this.smashBelow(w, id === "cutDrop" ? "blade" : "star");
				se.land();
				this.lagT = 4;
				break;
			case "fireMeteor":
				this.smashBelow(w, "fire");
				this.waves(w, "fire", "fire", 2);
				w.shake(5, 1);
				se.fire();
				this.lagT = 6;
				break;
			case "iceStomp":
				this.waves(w, "frost", "none", 1);
				w.shake(4, 1);
				se.shatter();
				this.lagT = 6;
				break;
			case "sparkDrop":
				this.waves(w, "spark", "star", 2, 30);
				se.bolt();
				this.lagT = 6;
				break;
			case "swPlunge":
				this.smashBelow(w, "blade");
				se.land();
				this.lagT = 6;
				break;
			case "axDrop":
				this.smashBelow(w, "axe");
				this.waves(w, "rock", "axe", 3);
				this.landHit(w, 3);
				w.shake(10, 2);
				se.quake();
				this.lagT = 10;
				break;
			case "dDive":
				this.smashBelow(w, "stone");
				this.waves(w, "fire", "fire", 2);
				this.landHit(w, 3);
				w.shake(10, 2);
				se.quake();
				this.lagT = 8;
				break;
			case "uStomp":
				this.waves(w, "star", "star", 2, 14);
				this.vy = -2.6;
				this.onGround = false;
				this.airUsed.clear();
				se.thud();
				break;
			default:
				break;
		}
	}

	/** 壁にぶつかった（突進技は跳ね返る・ごろごろ岩は止まる） */
	private bumpWall(w: World): void {
		const a = this.act;
		// 壊せる壁なら壊してそのまま進む
		const tool = this.roll > 0 ? "stone" : a ? MOVES[a.id].tool : undefined;
		if (tool && this.smashFront(w, tool, 8)) return;
		if (a && MOVES[a.id].bump) {
			this.endAct();
			se.thud();
			w.shake(4, 1);
			w.dust(this.cx + this.dir * 6, this.cy);
			this.vx = -this.dir * 1.4;
			if (this.onGround) this.vy = -2;
			this.lagT = 6;
		}
		if (this.mode === "stone" && this.roll > 0) {
			this.roll = 0;
			se.thud();
			w.shake(5, 1);
		}
	}

	/** いしの間（ごろごろ岩も） */
	private stoneStep(w: World, hit: (b: Button) => boolean, ph: Phys): void {
		// いし：動けない・無敵。BかAで戻る
		ph.freeX = true;
		if (this.roll > 0) {
			// ごろごろ岩：前のひび割れ壁を壊して転がる
			this.roll--;
			this.vx = this.dir * (this.roll > 10 ? 3.2 : this.roll * 0.32);
			this.smashFront(w, "stone", 9);
			if (this.onGround && this.roll % 8 === 0) {
				w.dust(this.cx - this.dir * 5, this.bottom);
				se.roll();
			}
		} else this.vx *= this.onGround ? 0.7 : 0.96;
		this.rollAng += this.vx / 6;
		ph.grav = this.swimming ? 0.2 : 0.5;
		ph.maxFall = this.swimming ? 3 : 6.5;
		if (this.modeT > 20 && (hit("b") || hit("a"))) {
			this.mode = "normal";
			this.modeT = 0;
			this.roll = 0;
			this.rollAng = 0;
			this.heavy = false;
			se.stoneOn();
			w.poof(this.cx, this.cy);
		}
	}

	private toStone(w: World, roll: boolean, heavy: boolean): void {
		this.mode = "stone";
		this.modeT = 0;
		this.dashing = false;
		this.holding = false;
		this.roll = roll ? 56 : 0;
		this.rollAng = 0;
		this.heavy = heavy;
		if (!roll) this.vx *= 0.3;
		if (!this.onGround) this.vy = Math.max(this.vy, heavy ? 3 : 1);
		se.stoneOn();
		w.dust(this.cx, this.bottom);
	}

	private throwBoomerang(w: World, opt: { big?: boolean; up?: boolean }): void {
		if (this.boomerang && !this.boomerang.dead) return;
		this.boomerang = new Boomerang(this, this.dir, opt);
		w.add(this.boomerang);
		this.throwT = 12;
		if (opt.big) se.slashBig();
		else se.cutter();
	}

	/** おの投げ（戻ってくるまで次は投げられない） */
	private throwAxe(w: World): void {
		if (this.axe && !this.axe.dead) return;
		this.axe = new ThrownAxe(this, this.dir);
		w.add(this.axe);
		this.throwT = 14;
		se.whoosh();
	}

	/** ドラゴンの火の玉（押し続けると火の息になる） */
	private shootFire(w: World): void {
		this.holding = true;
		this.holdT = 0;
		if (this.throwT > 0) return;
		w.add(
			new Fireball(
				this.mouthX + this.dir * 2,
				this.mouthY,
				this.dir * 3.4,
				0,
				true,
			),
		);
		this.throwT = 16;
		se.fireball();
	}

	/** 魔女の追いかける星（3つまで） */
	private castStar(w: World): void {
		this.stars = this.stars.filter((s) => !s.dead);
		if (this.stars.length >= 3 || this.throwT > 6) return;
		const s = new MagicStar(
			this.mouthX,
			this.mouthY - 1,
			this.dir * 2.4,
			-0.6,
			true,
		);
		this.stars.push(s);
		w.add(s);
		this.throwT = 12;
		se.magic();
	}

	/** 魔法の足場（空中で1回。足もとに出る） */
	private makeSlab(w: World): void {
		this.airUsed.add("slab");
		if (this.slab && !this.slab.dead) {
			this.slab.dead = true;
			w.sparkle(this.slab.cx, this.slab.cy, 3);
		}
		this.slab = new MagicPlatform(this.cx, this.bottom + 2);
		w.add(this.slab);
		// その場で止まって次のフレームで乗る
		this.vy = 0;
		this.flying = false;
		this.throwT = 10;
		w.sparkle(this.cx, this.bottom + 4, 4);
		se.platform();
	}

	// ───────── 能力：当たり ─────────

	/** 体の前の箱：len px 前へ・up px 上へ・dn px 下へ */
	private front(len: number, up = 6, dn = 2): Box {
		return {
			x: this.dir > 0 ? this.x + this.w - 2 : this.x - len + 2,
			y: this.y - up,
			w: len,
			h: this.h + up + dn,
		};
	}
	private around(r: number): Box {
		return { x: this.cx - r, y: this.cy - r, w: r * 2, h: r * 2 };
	}
	private above(wd: number, h: number): Box {
		return { x: this.cx - wd / 2, y: this.y - h, w: wd, h: h + 4 };
	}
	private below(wd: number, h: number): Box {
		return { x: this.cx - wd / 2, y: this.bottom - 4, w: wd, h: h + 4 };
	}

	/** 技の当たり（同じ技で同じ相手には1回） */
	private strike(w: World, box: Box, dmg: number): Entity[] {
		return hitArea(w, box, dmg, this.cx, this.act?.hit);
	}

	/** 凍らせる当たり：凍る敵は氷に、ほかは痛い */
	private freezeHit(w: World, box: Box, dmg: number): void {
		const once = this.act?.hit;
		for (const e of w.entities) {
			if (!e.enemy || e.dead || !overlap(box, e) || once?.has(e)) continue;
			once?.add(e);
			if (e.freezable) freezeFoe(w, e);
			else e.hurt(w, dmg, this.cx);
		}
	}

	/** 着地の周りに当てる（大技の着地） */
	private landHit(w: World, dmg: number): void {
		hitArea(
			w,
			{ x: this.cx - 24, y: this.bottom - 14, w: 48, h: 16 },
			dmg,
			this.cx,
		);
	}

	/** 左右に地をはう波を出す */
	private waves(
		w: World,
		look: WaveLook,
		tool: Tool,
		dmg: number,
		life?: number,
	): void {
		for (const d of [-1, 1])
			w.add(
				new Shockwave(this.cx + d * 6, this.bottom, d, look, tool, dmg, life),
			);
	}

	/** 前のマス（体の上と下の行）を壊す */
	private smashFront(
		w: World,
		tool: Tool,
		dist: number,
		dir = this.dir,
	): boolean {
		const tx = Math.floor((this.cx + dir * dist) / T);
		let any = false;
		for (const ty of new Set([
			Math.floor((this.y + 2) / T),
			Math.floor((this.bottom - 2) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	/** 頭の上のマス */
	private smashAbove(w: World, tool: Tool): boolean {
		const ty = Math.floor((this.y - 6) / T);
		let any = false;
		for (const tx of new Set([
			Math.floor((this.x + 2) / T),
			Math.floor((this.x + this.w - 2) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	/** 足の下のマス */
	private smashBelow(w: World, tool: Tool): boolean {
		const ty = Math.floor((this.bottom + 2) / T);
		let any = false;
		for (const tx of new Set([
			Math.floor((this.x + 2) / T),
			Math.floor((this.x + this.w - 2) / T),
		]))
			if (smashTile(w, tx, ty, tool)) any = true;
		return any;
	}

	/** 周りのほしブロックを壊す */
	private breakStarsAround(w: World, r: number): void {
		const tx0 = Math.floor((this.cx - r) / T);
		const tx1 = Math.floor((this.cx + r) / T);
		const ty0 = Math.floor((this.cy - r) / T);
		const ty1 = Math.floor((this.cy + r) / T);
		for (let ty = ty0; ty <= ty1; ty++)
			for (let tx = tx0; tx <= tx1; tx++)
				if (
					w.level.get(tx, ty) === TILE.STAR &&
					Math.hypot(tx * T + 8 - this.cx, ty * T + 8 - this.cy) < r
				)
					w.breakTile(tx, ty);
	}

	/** 吸いこみ：口の前の扇形にいる吸いこめるものを引き寄せる。まだ引き寄せ中の数を返す */
	private suck(w: World): number {
		let pulling = 0;
		const mx = this.mouthX;
		const my = this.mouthY;
		for (const e of w.entities) {
			if (e.dead || !e.inhalable) continue;
			const dx = (e.cx - mx) * this.dir;
			const dy = e.cy - my;
			if (
				dx < -8 ||
				dx > SUCK_RANGE ||
				Math.abs(dy) > 14 + Math.max(0, dx) * 0.3
			)
				continue;
			e.pulledT = 3;
			const d = Math.hypot(e.cx - mx, dy);
			if (d < 8) {
				this.take(w, e);
				continue;
			}
			const step = Math.min(d, 1.3 + (SUCK_RANGE - Math.max(0, dx)) / 13);
			e.x += ((mx - e.cx) / d) * step;
			e.y += ((my - e.cy) / d) * step;
			pulling++;
		}
		// ほしブロックもはがして吸いこむ（口の高さの行だけ。石の壁の向こうは届かない）
		if (this.modeT % 6 === 3) {
			const rows = [
				...new Set([Math.floor((my - 5) / T), Math.floor((my + 5) / T)]),
			];
			for (let i = 0; i < 4; i++) {
				const tx = Math.floor((mx + this.dir * (i * T + 2)) / T);
				let wall = false;
				for (const ty of rows) {
					if (w.level.get(tx, ty) === TILE.STAR) {
						w.level.set(tx, ty, TILE.EMPTY);
						w.add(new FlyingBlock(tx * T, ty * T));
						return pulling + 1;
					}
					if (w.level.solid(tx, ty)) wall = true;
				}
				if (wall) break;
			}
		}
		// 吸いこみの風
		if (this.modeT % 3 === 0)
			w.wind(
				mx + this.dir * (20 + Math.random() * 36),
				my + (Math.random() - 0.5) * 22,
				mx,
				my,
			);
		return pulling;
	}

	private take(w: World, e: Entity): void {
		e.dead = true;
		const kind = e.ability !== "none" ? [e.ability] : [];
		if (!this.mouth) this.mouth = { ability: e.ability, count: 1, kinds: kind };
		else {
			if (kind.length && !this.mouth.kinds.includes(e.ability))
				this.mouth.kinds.push(e.ability);
			this.mouth.count++;
			if (this.mouth.ability === "none") this.mouth.ability = e.ability;
			// 2つ目以上：ほっぺがふくらむ合図
			se.gulp();
			w.sparkle(this.mouthX, this.mouthY, 3);
		}
		if (e.enemy && e.points) w.addScore(e.points, e.cx, e.y);
	}

	/** 吐き出す。吸いこんだ数が多いほど強い星（2つで大きな星・3つ以上で巨大星） */
	private spit(w: World): void {
		const n = this.mouth?.count ?? 1;
		// 大きな星ほど少し高く（床にめりこまないように）
		const sy =
			n >= 3 ? this.bottom - 11 : n >= 2 ? this.bottom - 9 : this.cy - 1;
		w.add(new StarShot(this.mouthX, sy, this.dir, n));
		this.mouth = null;
		this.mode = "exhale";
		this.modeT = 0;
		this.vx -= this.dir * (n >= 3 ? 1.8 : n >= 2 ? 1.2 : 0.8);
		se.spit();
		if (n >= 3) {
			se.boom();
			w.shake(8, 2);
		}
	}

	private exhale(w: World): void {
		w.add(new AirPuff(this.mouthX, this.cy, this.dir));
		this.mode = "exhale";
		this.modeT = 0;
		se.exhale();
	}

	/** コピールーレット：だんだんゆっくり回る。BかAで止める（止めなければ自動で止まる） */
	private spinRoulette(w: World, input: Input): void {
		const r = this.roulette;
		if (!r) return;
		r.t++;
		const step = r.t < 50 ? 3 : r.t < 80 ? 5 : 8;
		if (r.t - r.at >= step) {
			r.at = r.t;
			r.i = (r.i + 1) % r.list.length;
			se.tick();
		}
		const stop = r.t > 8 && (input.pressed("b") || input.pressed("a"));
		if (stop || r.t >= 110) {
			this.roulette = null;
			this.gain(w, r.list[r.i]);
		}
	}

	private gain(w: World, ab: Ability): void {
		this.ability = ab;
		this.resetMoves();
		w.freeze(40);
		w.flash(6);
		// 文字は出さない：能力のアイコンを出す
		w.showAbility(ab);
		w.sparkle(this.cx, this.cy, 10);
		se.copy();
	}

	/** C：なかまを呼ぶ・戻す・能力を捨てる */
	private pressC(w: World, held: (b: Button) => boolean): void {
		if (this.ability !== "none") {
			if (held("down") || w.helper) this.dropAbility(w, true);
			else this.summon(w);
		} else if (w.helper) this.recall(w, w.helper);
	}

	dropAbility(w: World, byChoice: boolean): void {
		w.add(
			new AbilityStar(
				this.cx,
				this.y,
				this.ability,
				byChoice ? this.dir : -this.dir,
			),
		);
		this.ability = "none";
		this.resetMoves();
		if (this.mode === "stone") {
			this.mode = "normal";
			this.modeT = 0;
		}
		se.drop();
	}

	/** 能力をなかまにして呼び出す */
	private summon(w: World): void {
		const h = new Helper(this.cx, this.bottom, this.ability, this.dir);
		w.helper = h;
		w.add(h);
		w.sparkle(this.cx, this.cy, 8);
		w.showAbility(this.ability);
		this.ability = "none";
		this.resetMoves();
		this.throwT = 10;
		se.summon();
	}

	/** なかまを戻して、その能力をもらう */
	private recall(w: World, h: Helper): void {
		h.leave(w);
		this.gain(w, h.ability);
		se.recall();
	}

	/** でんき：周りの敵とほしブロックに当てる */
	private sparkHit(w: World, r: number): void {
		for (const e of w.entities)
			if (e.enemy && !e.dead && Math.hypot(e.cx - this.cx, e.cy - this.cy) < r)
				e.hurt(w, 1, this.cx);
		if (this.holdT % 6 === 0) this.breakStarsAround(w, r + 2);
	}

	// ───────── ダメージ ─────────

	/** ダメージ。受けたら true。溶岩は無敵中でも跳ね上がる */
	/** dmg：減る体力（ボスの一撃は2） */
	hurt(w: World, fromX: number, kind: HurtKind = "enemy", dmg = 1): boolean {
		if (this.dying || w.missing) return false;
		if (kind === "lava") {
			this.vy = -5.6;
			this.onGround = false;
			this.endAct();
			this.flying = false;
			if (this.mode === "stone" || this.mode === "puffed") {
				this.mode = "normal";
				this.modeT = 0;
			}
			if (this.t % 6 === 0) w.steam(this.cx, this.bottom);
		}
		if (this.inv > 0 || this.guardT > 0) return false;
		if (this.mode === "stone" && kind !== "lava") return false;
		// 無敵の技（突進など）：敵もトゲも平気
		const a = this.act;
		if (a && a.k < (MOVES[a.id].inv ?? 0) && kind !== "lava") return false;
		this.hp = Math.max(0, this.hp - dmg);
		this.inv = 100;
		this.stun = 18;
		this.vx = (this.cx < fromX ? -1 : 1) * 2;
		this.vy =
			kind === "lava"
				? -5.6
				: kind === "spike"
					? -3.6
					: kind === "ceil"
						? 1.5
						: -2.6;
		// 口の中身はそのまま（ほおばったまま吹っ飛ぶ）。ほかの動きはやめる（ルーレットも外れ）
		this.roulette = null;
		if (this.mode !== "full" && this.mode !== "swallow") {
			this.mode = "normal";
			this.modeT = 0;
		}
		this.dashing = false;
		this.ducking = false;
		this.jumpBuf = 0;
		this.resetMoves();
		if (this.ability !== "none") this.dropAbility(w, false);
		if (kind === "lava") {
			se.lava();
			for (let i = 0; i < 4; i++) w.ember(this.cx, this.bottom);
		} else se.hurt();
		w.shake(8, 2);
		if (this.hp <= 0) w.miss();
		return true;
	}

	heal(w: World, n: number): void {
		const before = this.hp;
		this.hp = Math.min(MAX_HP, this.hp + n);
		if (this.hp === before) w.addScore(500, this.cx, this.y);
		se.heal();
	}

	/** 足の下のマス（左右の足のどちらか） */
	private onTile(w: World, tile: number): boolean {
		const ty = Math.floor((this.bottom + 1) / T);
		return [this.x + 1, this.x + this.w - 1].some(
			(x) => w.level.get(Math.floor(x / T), ty) === tile,
		);
	}

	private onCloud(w: World): boolean {
		const ty = Math.floor((this.bottom + 1) / T);
		const l = Math.floor((this.x + 1) / T);
		const r = Math.floor((this.x + this.w - 1) / T);
		const cloud = (tx: number) => w.level.get(tx, ty) === TILE.CLOUD;
		return (
			(cloud(l) || cloud(r)) && !w.level.solid(l, ty) && !w.level.solid(r, ty)
		);
	}

	private onSpike(w: World): boolean {
		const ty = Math.floor((this.bottom - 1) / T);
		for (const x of [this.x + 2, this.x + this.w - 2]) {
			const tx = Math.floor(x / T);
			if (w.level.get(tx, ty) === TILE.SPIKE && this.bottom > ty * T + 7)
				return true;
		}
		return false;
	}

	private onCeilSpike(w: World): boolean {
		const ty = Math.floor((this.y + 1) / T);
		for (const x of [this.x + 2, this.x + this.w - 2]) {
			const tx = Math.floor(x / T);
			if (w.level.get(tx, ty) === TILE.SPIKE_DOWN && this.y < (ty + 1) * T - 7)
				return true;
		}
		return false;
	}

	/** 虹の跡を進める */
	private updateTrail(): void {
		for (const p of this.trail) p.t++;
		this.trail = this.trail.filter((p) => p.t < 14);
		const a = this.act;
		if (a && RAINBOW_MOVES.has(a.id))
			this.trail.push({ x: this.cx - this.dir * 3, y: this.cy, t: 0 });
	}

	// ───────── 描く ─────────

	pose(): PomPose {
		if (this.dying) return "dead";
		if (this.mode === "stone") return "stone";
		if (this.stun > 0) return "hurt";
		const step = Math.floor(this.walkT / 7) % 2 === 0 ? 1 : 2;
		switch (this.mode) {
			case "puffed":
				return this.flapT > 0 ? "puff2" : "puff1";
			case "inhale":
				return "inhale";
			case "full":
				return this.walkT > 0 ? (step === 1 ? "full1" : "full2") : "full";
			case "swallow":
				return "swallow";
			case "exhale":
				return "spit";
			case "slide":
				return "slide";
			case "normal":
				break;
		}
		const a = this.act;
		if (a) {
			if (a.id === "uCharge" || a.id === "uGallop")
				return Math.floor(a.k / 3) % 2 ? "run1" : "run2";
			if (a.id === "rockUp") return a.k < 16 ? "stone" : "fall";
			return MOVES[a.id].pose ?? "attack";
		}
		if (this.lagT > 0) return "land";
		if (this.firing || this.freezing || this.sparking || this.throwT > 0)
			return "attack";
		if (this.swimming)
			return this.flapT > 0 || Math.floor(this.t / 16) % 2 === 0
				? "swim1"
				: "swim2";
		if (this.chargeT >= CHARGE_SHOW && CHARGE[this.ability] && this.onGround)
			return "charge";
		if (this.ducking) return "duck";
		if (!this.onGround) return this.vy < 0 ? "jump" : "fall";
		if (this.landT > 0) return "land";
		if (this.dashing && this.walkT > 0)
			return Math.floor(this.walkT / 4) % 2 === 0 ? "run1" : "run2";
		if (this.walkT > 0) return step === 1 ? "walk1" : "walk2";
		return "stand";
	}

	/** かぶりものの揺れ（翼の羽ばたきなど） */
	private flick(): number {
		switch (this.ability) {
			case "dragon":
				return this.flying
					? Math.floor(this.t / (this.flapT > 0 ? 2 : 6))
					: Math.floor(this.t / 24);
			case "witch":
			case "unicorn":
			case "sword":
			case "axe":
				return Math.floor(this.t / 10);
			default:
				return Math.floor(this.t / 5);
		}
	}

	/** 今持っている武器の描き方 */
	private weapon(): WeaponDraw | null {
		if (this.swimming || this.dying || this.stun > 0) return null;
		const a = this.act;
		const cx = this.cx + this.dir * 3;
		const cy = this.cy + 1;
		const at = (step: number, back = false, scale?: number): WeaponDraw => ({
			kind: "sword",
			step,
			x: cx,
			y: cy,
			back,
			scale,
		});
		const pick = (list: number[], k: number) =>
			list[Math.min(list.length - 1, Math.max(0, k))];
		/** 頭の上に振りかぶる */
		const raised = (step: number): WeaponDraw => ({
			...at(step),
			x: this.cx - this.dir * 1,
			y: this.cy - 3,
		});
		if (!a) {
			if (this.mode !== "normal") return null;
			// 持っているだけ（剣は構え・斧は担ぐ）
			if (this.ability === "sword")
				return {
					...at(this.chargeT >= CHARGE_SHOW ? 10 : 13),
					x: this.cx + this.dir * 4,
				};
			if (this.ability === "axe" && !(this.axe && !this.axe.dead))
				return {
					...at(this.chargeT >= CHARGE_SHOW ? 9 : 11, true),
					kind: "axe",
					x: this.cx - this.dir * 1,
					y: this.cy,
				};
			return null;
		}
		const k = a.k;
		switch (a.id) {
			case "hamSwing":
				return { ...at(k < 7 ? 10 : k < 10 ? 15 : 3, true), kind: "hammer" };
			case "hamSpin":
				return { ...at((k * 3) % 16), kind: "hammer" };
			case "hamUp":
				return { ...at(k < 5 ? 4 : k < 8 ? 14 : 12), kind: "hammer" };
			case "hamPound":
				return { ...at(4), kind: "hammer", y: this.cy + 2 };
			case "hamGiga":
				return {
					...at(k < 12 ? 10 : k < 15 ? 0 : 3, k < 12, 1.5),
					kind: "hammer",
				};
			case "paraDive":
				return { ...at(4), kind: "brolly", x: this.cx, y: this.bottom - 3 };
			case "sw1":
				return at(pick([12, 13, 15, 1, 3], k));
			case "sw2":
				return at(pick([4, 3, 1, 15, 13, 12], k));
			case "sw3":
				return k < 6 ? raised(11) : at(pick([12, 14, 1, 3, 4], k - 6));
			case "swThrust":
				return { ...at(0), x: cx + this.dir * 3 };
			case "swSpin":
				return at((k * 3) % 16);
			case "swRise":
				return at(k < 3 ? 2 : pick([14, 13, 12], k - 3));
			case "swPlunge":
				return { ...at(4), x: this.cx, y: this.cy + 3 };
			case "swWave":
				return k < 3 ? raised(11) : at(pick([13, 15, 1, 3], k - 3));
			case "axChop":
				return {
					...at(k < 10 ? 11 : pick([13, 15, 1, 3], k - 10), k < 10),
					kind: "axe",
				};
			case "axSlam":
				return {
					...at(k < 12 ? 9 : pick([12, 14, 1, 4], k - 12), k < 12),
					kind: "axe",
				};
			case "axAir":
				return {
					...at(k < 6 ? 12 : pick([13, 15, 1, 2, 3, 4], k - 6)),
					kind: "axe",
				};
			case "axDrop":
				return { ...at(4), kind: "axe", x: this.cx, y: this.cy + 2 };
			case "axWhirl":
				return { ...at((k * 2) % 16), kind: "axe" };
			case "wBroom":
			case "wLift":
				return {
					...at(0),
					kind: "broom",
					x: this.cx - this.dir * 1,
					y: this.bottom - 1,
				};
			default:
				return null;
		}
	}

	private drawWeapon(c: CanvasRenderingContext2D, wp: WeaponDraw): void {
		const s = weaponSprite(wp.kind, wp.step);
		const flip = this.dir < 0;
		if (wp.scale) {
			c.save();
			c.translate(Math.round(wp.x), Math.round(wp.y));
			c.scale(wp.scale, wp.scale);
			drawSprite(c, s, 0, 0, flip);
			c.restore();
		} else drawSprite(c, s, wp.x, wp.y, flip);
	}

	/** 傘を手に持って振っている（drawFx・weapon が傘を描く）とき */
	private brollyOut(): boolean {
		const a = this.act;
		if (this.ability !== "parasol" || !a) return false;
		switch (a.id) {
			case "paraSwing":
			case "paraSwing2":
				return a.k < 10;
			case "paraTwirl":
			case "paraRush":
			case "paraDive":
				return true;
			default:
				return false;
		}
	}

	draw(c: CanvasRenderingContext2D, w: World): void {
		if (
			!this.dying &&
			this.inv > 0 &&
			this.inv < 96 &&
			Math.floor(this.inv / 3) % 2 === 0
		)
			return;
		const it = items();
		const a = this.act;
		let flip = this.dir < 0;
		if (a && MOVES[a.id].spin && Math.floor(a.k / 3) % 2 === 1) flip = !flip;
		this.drawTrail(c);
		const wp = this.weapon();
		if (wp?.back) this.drawWeapon(c, wp);
		// 傘を振っている間は頭の傘をしまう（傘が2本に見えないように）
		const body: Sprite = pomSprite(
			this.pose(),
			this.brollyOut() ? "none" : this.ability,
			this.flick(),
		);
		if (this.mode === "stone" && this.rollAng !== 0) {
			// ごろごろ：90度刻みで回す（ドットが崩れない）
			const q = Math.round(this.rollAng / (Math.PI / 2)) * (Math.PI / 2);
			c.save();
			c.translate(Math.round(this.cx), Math.round(this.cy));
			c.rotate(q);
			drawSprite(c, body, 0, this.h / 2, flip);
			c.restore();
		} else drawSprite(c, body, this.cx, this.bottom, flip);
		if (wp && !wp.back) this.drawWeapon(c, wp);
		this.drawFx(c, w, it);
	}

	/** 虹の跡（ユニコーン） */
	private drawTrail(c: CanvasRenderingContext2D): void {
		for (const p of this.trail) {
			c.globalAlpha = 1 - p.t / 14;
			RAINBOW.forEach((col, i) => {
				c.fillStyle = col;
				c.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 3 + i, 3, 1);
			});
		}
		c.globalAlpha = 1;
	}

	/** 技の見た目（切った跡・ほのおのよろい・稲妻など） */
	private drawFx(
		c: CanvasRenderingContext2D,
		w: World,
		it: ReturnType<typeof items>,
	): void {
		const a = this.act;
		const d = this.dir;
		if (this.sparking)
			drawZaps(c, this.cx, this.cy, this.holdT >= SPARK_FULL ? 30 : 24, w.t);
		// ため終わり：光の粒が回る
		const need = CHARGE[this.ability];
		if (need && this.chargeT >= need && !a)
			for (const o of [0, Math.PI]) {
				const ang = this.t * 0.3 + o;
				drawSprite(
					c,
					it.sparkle,
					this.cx + Math.cos(ang) * 11,
					this.cy + Math.sin(ang) * 9,
				);
			}
		if (!a) return;
		const k = a.k;
		const cx = this.cx;
		const cy = this.cy;
		switch (a.id) {
			case "sw1":
				if (k >= 2 && k <= 6) slashArc(c, cx, cy, 15, 13, 3, d, k - 2);
				break;
			case "sw2":
				if (k >= 2 && k <= 6) slashArc(c, cx, cy, 15, 4, 13, d, k - 2);
				break;
			case "sw3":
			case "swWave":
				if (k >= 6 && k <= 11) slashArc(c, cx, cy, 20, 11, 4, d, k - 6);
				break;
			case "swSpin":
				ringArc(c, cx, cy, 16, k);
				break;
			case "swRise":
				if (k < 10) slashArc(c, cx, cy - 2, 16, 2, 12, d, k);
				break;
			case "cutChop":
				if (k >= 2 && k <= 6) slashArc(c, cx, cy, 11, 13, 3, d, k - 2);
				break;
			case "axChop":
				if (k >= 10 && k <= 14) slashArc(c, cx, cy, 19, 12, 3, d, k - 10);
				break;
			case "axSlam":
				if (k >= 12 && k <= 16) slashArc(c, cx, cy, 21, 10, 4, d, k - 12);
				break;
			case "axAir":
				if (k >= 6 && k <= 11) slashArc(c, cx, cy, 18, 12, 5, d, k - 6);
				break;
			case "axWhirl":
			case "hamSpin":
				ringArc(c, cx, cy, a.id === "axWhirl" ? 20 : 15, k);
				break;
			case "paraSwing":
			case "paraSwing2":
				if (k < 10) drawSprite(c, it.parasolSwing, cx + d * 6, cy - 2, d < 0);
				break;
			case "paraTwirl":
				drawSprite(
					c,
					it.parasolSwing,
					cx + (Math.floor(k / 3) % 2 ? -6 : 6),
					cy - 2,
					Math.floor(k / 3) % 2 === 1,
				);
				break;
			case "paraRush":
				drawSprite(c, it.parasolSwing, cx + d * 7, cy - 1, d < 0);
				break;
			case "cutDash":
				drawSprite(c, it.boomerang[Math.floor(k / 2) % 4], cx + d * 9, cy);
				break;
			case "cutDrop":
				drawSprite(c, it.boomerang[Math.floor(k / 2) % 4], cx, this.bottom + 3);
				break;
			case "fireDash":
			case "fireMeteor":
			case "fireRise":
				// ほのおのよろい
				for (let i = 0; i < 6; i++) {
					const ang = (i / 6) * Math.PI * 2 + k * 0.4;
					drawSprite(
						c,
						it.flame[(i + Math.floor(k / 3)) % 3],
						cx + Math.cos(ang) * 8,
						cy + Math.sin(ang) * 8,
					);
				}
				break;
			case "dDive":
				for (let i = 0; i < 3; i++)
					drawSprite(
						c,
						it.flame[(i + Math.floor(k / 2)) % 3],
						cx - d * (4 + i * 4),
						cy - 4 - i * 3,
					);
				break;
			case "sparkRush":
				drawZaps(c, cx, cy, 16, w.t);
				break;
			case "sparkDrop":
				drawZaps(c, cx, cy, 12, w.t);
				break;
			case "sparkBurst":
				// 広がる電気の輪
				for (let i = 0; i < 28; i++) {
					const ang = (i / 28) * Math.PI * 2 + k * 0.1;
					const r = a.n + Math.sin(i * 2.7 + k) * 2;
					c.fillStyle = (i + k) % 3 === 0 ? "#ffffff" : "#ffe14d";
					c.fillRect(
						Math.round(cx + Math.cos(ang) * r),
						Math.round(cy + Math.sin(ang) * r),
						2,
						2,
					);
				}
				break;
			case "sparkBolt":
				if (k >= 3 && k <= 20) drawBolt(c, cx, this.y, a.n, w.t);
				break;
			case "hamGiga":
			case "hamPound":
			case "axDrop":
			case "iceStomp":
				break;
			default:
				break;
		}
	}
}

/** 切った跡の弧（from→to は0〜15の向き。p は0〜4の進み） */
const slashArc = (
	c: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	r: number,
	from: number,
	to: number,
	dir: number,
	p: number,
): void => {
	let span = to - from;
	if (span > 8) span -= 16;
	if (span < -8) span += 16;
	const head = Math.min(1, (p + 1) / 3);
	const tail = Math.max(0, (p - 1) / 4);
	const n = 10;
	for (let i = 0; i <= n; i++) {
		const u = tail + ((head - tail) * i) / n;
		const ang = ((from + span * u) * Math.PI) / 8;
		const x = cx + dir * Math.cos(ang) * r;
		const y = cy + Math.sin(ang) * r;
		c.fillStyle = i > n * 0.6 ? "#ffffff" : "#bfe8ff";
		c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
		c.fillStyle = "#ffffff";
		c.fillRect(
			Math.round(cx + dir * Math.cos(ang) * (r - 2)),
			Math.round(cy + Math.sin(ang) * (r - 2)),
			1,
			1,
		);
	}
};

/** 回る技の輪 */
const ringArc = (
	c: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	r: number,
	k: number,
): void => {
	for (let i = 0; i < 8; i++) {
		const ang = k * 0.9 - i * 0.25;
		c.fillStyle = i < 3 ? "#ffffff" : "#bfe8ff";
		c.fillRect(
			Math.round(cx + Math.cos(ang) * r) - 1,
			Math.round(cy + Math.sin(ang) * r * 0.6) - 1,
			2,
			2,
		);
	}
};

/** 稲妻（下から上へぎざぎざ） */
const drawBolt = (
	c: CanvasRenderingContext2D,
	cx: number,
	y0: number,
	y1: number,
	t: number,
): void => {
	let x = cx;
	for (let y = y0; y > y1; y -= 6) {
		const nx = cx + Math.sin(y * 0.7 + t * 1.3) * 4;
		const ny = Math.max(y1, y - 6);
		const n = Math.max(1, Math.abs(ny - y));
		for (let i = 0; i <= n; i++) {
			const px = Math.round(x + ((nx - x) * i) / n);
			const py = Math.round(y + ((ny - y) * i) / n);
			c.fillStyle = "#fff6c0";
			c.fillRect(px - 1, py, 3, 1);
			c.fillStyle = "#ffffff";
			c.fillRect(px, py, 1, 1);
		}
		x = nx;
	}
};
