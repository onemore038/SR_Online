import type {
  AreaId,
  EquipmentCardInstance,
  Faction,
  GameLogEntry,
  InferenceCard,
  RoomPhase,
  TurnStage,
} from "@/lib/types";

export interface ServerPlayer {
  id: string;
  token: string;
  name: string;
  socketId: string | null;
  connected: boolean;
  isHost: boolean;
  joinOrder: number;

  characterId: string | null;
  faction: Faction | null;
  hp: number;
  damage: number;
  areaId: AreaId | null;
  equipment: EquipmentCardInstance[];
  eliminated: boolean;
  revealed: boolean;

  /** 「1回限り」系能力などの使用済みフラグ／回数を汎用的に保持する */
  abilityFlags: Record<string, boolean | number>;
  /** 女王陛下の飛行船を出た直後などにダイス不要で移動できる権利 */
  freeMoveNext: boolean;
}

export interface DeckCardInstance extends EquipmentCardInstance {}

export interface ServerRoomState {
  code: string;
  phase: RoomPhase;
  maxPlayers: number;
  minPlayers: number;
  createdAt: number;
  updatedAt: number;
  hostPlayerId: string;
  players: ServerPlayer[];

  currentTurnIndex: number;
  turnStage: TurnStage;
  lastRoll: [number, number] | null;
  /** ウルリッヒが推理カードの対象になった際、本人の回答待ちの間だけ立つ */
  pendingInference: { instigatorId: string; targetId: string; card: InferenceCard } | null;

  whiteDeck: DeckCardInstance[];
  whiteDiscard: DeckCardInstance[];
  blackDeck: DeckCardInstance[];
  blackDiscard: DeckCardInstance[];
  inferenceDeck: InferenceCard[];
  inferenceDiscard: InferenceCard[];

  log: GameLogEntry[];
  winners: { playerId: string; faction: Faction }[] | null;
  /** キャロルの勝利条件（最初の脱落者）判定用 */
  firstEliminatedPlayerId: string | null;
}

export function currentPlayer(room: ServerRoomState): ServerPlayer {
  return room.players[room.currentTurnIndex];
}

export function alivePlayers(room: ServerRoomState): ServerPlayer[] {
  return room.players.filter((p) => !p.eliminated);
}

export function findPlayer(room: ServerRoomState, playerId: string): ServerPlayer | undefined {
  return room.players.find((p) => p.id === playerId);
}
