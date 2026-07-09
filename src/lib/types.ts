// シャドウレイダーズ・シミュレータ 共有型定義
// クライアント（React）とサーバー（Socket.io）の両方から参照される。

export type Faction = "RAIDER" | "SHADOW" | "CITIZEN";

export type AreaId =
  | "detective_office" // 探偵事務所
  | "cathedral" // 大聖堂
  | "underground_passage" // 地下通路
  | "black_mist_district" // ブラックミスト地区
  | "city_hall" // 市役所
  | "oliver_hideout" // オリバーの隠れ家
  | "queens_airship"; // 女王陛下の飛行船

export interface Character {
  id: string;
  name: string;
  faction: Faction;
  hp: number;
  abilityName: string | null;
  abilityText: string;
  winConditionText: string;
  /** 拡張「女王陛下の飛行船」で追加されたキャラクターか */
  expansion: boolean;
}

export type CardColor = "white" | "black";

export interface EquipmentCard {
  id: string;
  color: CardColor;
  name: string;
  /** 山札に含まれる枚数 */
  count: number;
  effectText: string;
  effect: CardEffect;
}

/** プレイヤーが実際に装備している1枚（山札上のカード定義idを参照する） */
export interface EquipmentCardInstance {
  instanceId: string;
  cardId: string;
}

export type CardEffect =
  | { type: "heal"; amount: number } // 使い切り: 自分のダメージをamount回復
  | { type: "damage_reduction"; amount: number } // 装備: 被ダメージをamount軽減（累積）
  | { type: "attack_bonus"; amount: number } // 装備: 与ダメージにamount加算（累積）
  | { type: "flavor" }; // 未実装: 所持のみで機械的効果はまだ無い（docs/game-rules.md参照）

export interface InferenceCard {
  id: string;
  count: number;
  targetFaction: Faction | "RAIDER_OR_SHADOW" | "SHADOW_OR_CITIZEN";
  text: string;
  effect: InferenceEffect;
}

export type InferenceEffect =
  | { type: "damage"; amount: number }
  | { type: "heal_or_damage_if_zero"; healAmount: number; fallbackDamage: number }
  | { type: "move_to_airship_or_damage"; fallbackDamage: number };

export interface AreaDefinition {
  id: AreaId;
  name: string;
  description: string;
}

export interface PlayerPublicState {
  id: string;
  name: string;
  connected: boolean;
  isHost: boolean;
  eliminated: boolean;
  damage: number;
  hp: number;
  areaId: AreaId | null;
  /** 装備カードは実物の board game 同様、引いた時点で場に公開されるため公開情報として扱う */
  equipment: EquipmentCardInstance[];
  /** 脱落後や本人以外には正体が見える */
  revealedCharacterId: string | null;
  /** 女王陛下の飛行船の効果で、次の移動をダイスなしで選べる権利を持っているか */
  freeMoveNext: boolean;
}

export interface PlayerPrivateState {
  characterId: string;
  faction: Faction;
}

export type RoomPhase = "lobby" | "playing" | "ended";

export type TurnStage = "await_roll" | "await_area_choice" | "await_ulrich_response" | "await_attack" | "turn_over";

export interface GameLogEntry {
  id: string;
  at: number;
  text: string;
}

export interface RoomPublicState {
  code: string;
  phase: RoomPhase;
  hostPlayerId: string;
  players: PlayerPublicState[];
  currentTurnPlayerId: string | null;
  turnStage: TurnStage;
  lastRoll: [number, number] | null;
  log: GameLogEntry[];
  winners: { playerId: string; faction: Faction }[] | null;
  maxPlayers: number;
  minPlayers: number;
}

// ---- Socket.io イベント ----

export interface ServerToClientEvents {
  room_state: (state: RoomPublicState) => void;
  private_state: (state: PlayerPrivateState) => void;
  error_message: (message: string) => void;
  inference_prompt: (payload: { fromPlayerId: string; card: InferenceCard }) => void;
}

export interface ClientToServerEvents {
  create_room: (
    payload: { hostName: string; maxPlayers: number },
    cb: (result: { ok: true; code: string; playerId: string; token: string } | { ok: false; error: string }) => void
  ) => void;
  join_room: (
    payload: { code: string; name: string; token?: string },
    cb: (result: { ok: true; playerId: string; token: string } | { ok: false; error: string }) => void
  ) => void;
  start_game: (payload: { code: string }) => void;
  kick_player: (payload: { code: string; targetPlayerId: string }) => void;
  roll_and_move: (payload: { code: string; chosenAreaId?: AreaId }) => void;
  resolve_area: (payload: { code: string; choice: AreaChoice }) => void;
  attack: (payload: { code: string; targetPlayerId: string }) => void;
  use_equipment: (payload: { code: string; cardInstanceId: string }) => void;
  end_turn: (payload: { code: string }) => void;
  /** ウルリッヒが推理カードの効果を受けたふりをするか嘘をつくかを選ぶ（ウルリッヒの特殊ルール） */
  respond_inference: (payload: { code: string; apply: boolean }) => void;
}

export type AreaChoice =
  | { kind: "none" } // 大聖堂・地下通路・女王陛下の飛行船（自動解決）
  | { kind: "detective_choose_target"; targetPlayerId: string } // 探偵事務所
  | { kind: "black_mist_pick"; color: CardColor } // ブラックミスト地区
  | { kind: "city_hall_damage"; targetPlayerId: string } // 市役所: 誰かに2ダメージ
  | { kind: "city_hall_heal" } // 市役所: 自分が1回復
  | { kind: "oliver_steal"; targetPlayerId: string }; // オリバーの隠れ家
