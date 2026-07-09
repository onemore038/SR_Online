import type { AreaDefinition, AreaId } from "@/lib/types";

// docs/game-rules.md 5章 準拠。MVPは拡張込み固定ルールのため、女王陛下の飛行船を常時含む。

export const AREAS: AreaDefinition[] = [
  { id: "detective_office", name: "探偵事務所", description: "推理カードを1枚引いて処理する。" },
  { id: "cathedral", name: "大聖堂", description: "白カードを1枚引く。" },
  { id: "underground_passage", name: "地下通路", description: "黒カードを1枚引く。" },
  { id: "black_mist_district", name: "ブラックミスト地区", description: "白・黒どちらか好きな方を1枚引く。" },
  { id: "city_hall", name: "市役所", description: "任意の1人に2ダメージを与える、または自分が1回復する。" },
  { id: "oliver_hideout", name: "オリバーの隠れ家", description: "他プレイヤー1人から装備カードを1枚奪う。" },
  { id: "queens_airship", name: "女王陛下の飛行船", description: "全エリアが攻撃レンジ。次の移動はダイスを振らず好きなエリアへ移動できる。" },
];

/**
 * ダイス2個の合計目 -> 移動先エリア のマッピング。
 * 出目10は本来「自由移動」だが、拡張ルールでは「女王陛下の飛行船」への移動に置き換わる。
 * 参考: docs/game-rules.md 4章・5章・9章
 *
 * 注意: 実物のエリアボードにおける「どの合計目がどのエリアか」の正確な対応表は
 * 二次情報からは確認できなかった。ここでは「7・8＝出現確率最大＝ブラックミスト地区」
 * という確認済みの事実だけを手がかりに、確率が滑らかになるよう暫定的に割り当てている。
 * 実装上の近似であり、公式ルールブック/実物のボードで要検証。
 */
const AREA_BY_ROLL: Record<number, AreaId> = {
  2: "detective_office",
  3: "detective_office",
  4: "cathedral",
  5: "cathedral",
  6: "underground_passage",
  7: "black_mist_district",
  8: "black_mist_district",
  9: "city_hall",
  11: "oliver_hideout",
  12: "oliver_hideout",
};

export function areaForRoll(die1: number, die2: number): AreaId {
  const total = die1 + die2;
  if (total === 10) return "queens_airship";
  const area = AREA_BY_ROLL[total];
  if (!area) throw new Error(`Unmapped dice total: ${total}`);
  return area;
}

export function getArea(id: AreaId): AreaDefinition {
  const a = AREAS.find((x) => x.id === id);
  if (!a) throw new Error(`Unknown area id: ${id}`);
  return a;
}
