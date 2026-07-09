/**
 * プレイヤー人数ごとの陣営配分（レイダー/シャドウ/シチズン人数）。
 *
 * 注意: 公式ルールブックの正式な配分表は二次情報からは確認できなかった。
 * ここでは「レイダーとシャドウはおおむね同数、シチズンは残り」という
 * 一般的な正体隠匿ゲームの設計原則に基づく暫定値を使用している。
 * 実プレイで公式値が判明し次第、この表を更新すること（CLAUDE.md 未決定事項 参照）。
 */
export const FACTION_COUNT_TABLE: Record<number, { RAIDER: number; SHADOW: number; CITIZEN: number }> = {
  4: { RAIDER: 1, SHADOW: 1, CITIZEN: 2 },
  5: { RAIDER: 2, SHADOW: 1, CITIZEN: 2 },
  6: { RAIDER: 2, SHADOW: 2, CITIZEN: 2 },
  7: { RAIDER: 2, SHADOW: 2, CITIZEN: 3 },
  8: { RAIDER: 3, SHADOW: 2, CITIZEN: 3 },
  9: { RAIDER: 3, SHADOW: 3, CITIZEN: 3 },
  10: { RAIDER: 3, SHADOW: 3, CITIZEN: 4 },
};

export function factionCountsFor(playerCount: number) {
  const counts = FACTION_COUNT_TABLE[playerCount];
  if (!counts) throw new Error(`Unsupported player count: ${playerCount}`);
  return counts;
}
