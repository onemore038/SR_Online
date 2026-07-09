import type { EquipmentCard, InferenceCard } from "@/lib/types";

// docs/game-rules.md 8章 準拠。
// 効果が公式に確認できていないカードは effect: {type:"flavor"} とし、
// 所持カウント（バイロンの勝利条件等）にのみ影響する形でMVPを成立させている。
// 確認が取れ次第、mechanicalな効果を割り当てて更新すること。

export const WHITE_CARDS: EquipmentCard[] = [
  { id: "healing_water", color: "white", name: "いやしの聖水", count: 3, effectText: "ダメージを2回復する。", effect: { type: "heal", amount: 2 } },
  { id: "first_aid", color: "white", name: "応急手当", count: 1, effectText: "ダメージを1回復する。", effect: { type: "heal", amount: 1 } },
  { id: "mermaid_tears", color: "white", name: "人魚の涙", count: 1, effectText: "ダメージを3回復する。", effect: { type: "heal", amount: 3 } },
  { id: "blessing", color: "white", name: "恩恵", count: 1, effectText: "ダメージを1回復する。", effect: { type: "heal", amount: 1 } },
  { id: "sage_robe", color: "white", name: "賢者のローブ", count: 1, effectText: "装備中、被ダメージを1軽減する。", effect: { type: "damage_reduction", amount: 1 } },
  { id: "ancient_grail", color: "white", name: "いにしえの聖杯", count: 1, effectText: "装備中、被ダメージを1軽減する。", effect: { type: "damage_reduction", amount: 1 } },
  { id: "guardian_angel", color: "white", name: "守護天使", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "lucky_brooch", color: "white", name: "幸運のブローチ", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "mystic_compass", color: "white", name: "神秘のコンパス", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "silver_rosary", color: "white", name: "銀のロザリオ", count: 2, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "rainbow_parasol", color: "white", name: "虹色のパラソル", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "sealed_wisdom", color: "white", name: "封印の知恵", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "descent", color: "white", name: "光臨", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "happy_cookie", color: "white", name: "幸せのクッキー", count: 1, effectText: "ダメージを1回復する。", effect: { type: "heal", amount: 1 } },
  { id: "mirror_of_purity", color: "white", name: "闇を祓う鏡", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "excalibur", color: "white", name: "エクスカリバー", count: 1, effectText: "装備中、与ダメージに1加算する（ガラハドの能力とも連動）。", effect: { type: "attack_bonus", amount: 1 } },
  { id: "judgement_flash", color: "white", name: "裁きの閃光", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
];

export const BLACK_CARDS: EquipmentCard[] = [
  { id: "gatling", color: "black", name: "ガトリング", count: 1, effectText: "装備中、与ダメージに2加算する（バイロンの能力とも連動）。", effect: { type: "attack_bonus", amount: 2 } },
  { id: "crossbow_gun", color: "black", name: "クロスボウガン", count: 1, effectText: "装備中、与ダメージに1加算する。", effect: { type: "attack_bonus", amount: 1 } },
  { id: "pistol_l", color: "black", name: "拳銃（L）", count: 1, effectText: "装備中、与ダメージに1加算する。", effect: { type: "attack_bonus", amount: 1 } },
  { id: "pistol_r", color: "black", name: "拳銃（R）", count: 1, effectText: "装備中、与ダメージに1加算する。", effect: { type: "attack_bonus", amount: 1 } },
  { id: "sabre", color: "black", name: "サーベル", count: 1, effectText: "装備中、与ダメージに1加算する。", effect: { type: "attack_bonus", amount: 1 } },
  { id: "masamune", color: "black", name: "妖刀マサムネ", count: 1, effectText: "装備中、与ダメージに2加算する。", effect: { type: "attack_bonus", amount: 2 } },
  { id: "reaper_scope", color: "black", name: "死神のスコープ", count: 2, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "vampire_bat", color: "black", name: "吸血コウモリ", count: 3, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "cursed_doll", color: "black", name: "呪いの人形", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "riot", color: "black", name: "暴動", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "three_eyed_hound", color: "black", name: "三つ目の番犬", count: 2, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "oliver_henchman", color: "black", name: "オリバーの子分", count: 3, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "banana_peel", color: "black", name: "バナナの皮", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
  { id: "dread_ritual", color: "black", name: "戦慄の闇儀式", count: 1, effectText: "所持効果は未確定（公式ルールブック要確認）。", effect: { type: "flavor" } },
];

// 文面が確認できた推理カード8種。全16枚デッキになるよう各2枚ずつ採用する（CLAUDE.md参照）。
export const INFERENCE_CARDS: InferenceCard[] = [
  {
    id: "raider_airship_or_damage",
    count: 2,
    targetFaction: "RAIDER",
    text: "君はレイダーだね だったら女王陛下の飛行船に乗りたまえ。（今いる場合は1ダメージ受けたまえ。）",
    effect: { type: "move_to_airship_or_damage", fallbackDamage: 1 },
  },
  {
    id: "raider_damage_1",
    count: 2,
    targetFaction: "RAIDER",
    text: "君はレイダーだね だったら1ダメージ受けたまえ。",
    effect: { type: "damage", amount: 1 },
  },
  {
    id: "raider_heal_1",
    count: 2,
    targetFaction: "RAIDER",
    text: "君はレイダーだね だったら1ダメージ回復したまえ。（0ダメージの場合、1ダメージ受けたまえ。）",
    effect: { type: "heal_or_damage_if_zero", healAmount: 1, fallbackDamage: 1 },
  },
  {
    id: "shadow_damage_2",
    count: 2,
    targetFaction: "SHADOW",
    text: "君はシャドウだね だったら2ダメージ受けたまえ。",
    effect: { type: "damage", amount: 2 },
  },
  {
    id: "shadow_airship_or_damage",
    count: 2,
    targetFaction: "SHADOW",
    text: "君はシャドウだね だったら女王陛下の飛行船に乗りたまえ。（今いる場合は1ダメージ受けたまえ。）",
    effect: { type: "move_to_airship_or_damage", fallbackDamage: 1 },
  },
  {
    id: "shadow_heal_1",
    count: 2,
    targetFaction: "SHADOW",
    text: "君はシャドウだね だったら1ダメージ回復したまえ。（0ダメージの場合、1ダメージ受けたまえ。）",
    effect: { type: "heal_or_damage_if_zero", healAmount: 1, fallbackDamage: 1 },
  },
  {
    id: "citizen_heal_1",
    count: 2,
    targetFaction: "CITIZEN",
    text: "君はシチズンだね だったら1ダメージ回復したまえ。（0ダメージの場合、1ダメージ受けたまえ。）",
    effect: { type: "heal_or_damage_if_zero", healAmount: 1, fallbackDamage: 1 },
  },
  {
    id: "citizen_airship_or_damage",
    count: 2,
    targetFaction: "CITIZEN",
    text: "君はシチズンだね だったら女王陛下の飛行船に乗りたまえ。（今いる場合は1ダメージ受けたまえ。）",
    effect: { type: "move_to_airship_or_damage", fallbackDamage: 1 },
  },
];

const ALL_CARDS = [...WHITE_CARDS, ...BLACK_CARDS];

export function getCardDef(cardId: string): EquipmentCard {
  const def = ALL_CARDS.find((c) => c.id === cardId);
  if (!def) throw new Error(`Unknown card id: ${cardId}`);
  return def;
}

export function buildWhiteDeck(): EquipmentCard[] {
  return expandDeck(WHITE_CARDS);
}

export function buildBlackDeck(): EquipmentCard[] {
  return expandDeck(BLACK_CARDS);
}

export function buildInferenceDeck(): InferenceCard[] {
  return expandDeck(INFERENCE_CARDS);
}

function expandDeck<T extends { count: number }>(defs: T[]): T[] {
  const out: T[] = [];
  for (const def of defs) {
    for (let i = 0; i < def.count; i++) out.push(def);
  }
  return out;
}
