import type { PlayerPrivateState, PlayerPublicState, RoomPublicState } from "@/lib/types";
import type { ServerPlayer, ServerRoomState } from "@/server/state";
import { currentPlayer } from "@/server/state";

function toPublicPlayer(room: ServerRoomState, player: ServerPlayer): PlayerPublicState {
  const revealed = player.revealed || room.phase === "ended";
  return {
    id: player.id,
    name: player.name,
    connected: player.connected,
    isHost: player.id === room.hostPlayerId,
    eliminated: player.eliminated,
    damage: player.damage,
    hp: player.hp,
    areaId: player.areaId,
    equipment: player.equipment,
    revealedCharacterId: revealed ? player.characterId : null,
    freeMoveNext: player.freeMoveNext,
  };
}

export function toRoomPublicState(room: ServerRoomState): RoomPublicState {
  return {
    code: room.code,
    phase: room.phase,
    hostPlayerId: room.hostPlayerId,
    players: room.players.map((p) => toPublicPlayer(room, p)),
    currentTurnPlayerId: room.phase === "playing" ? currentPlayer(room)?.id ?? null : null,
    turnStage: room.turnStage,
    lastRoll: room.lastRoll,
    log: room.log.slice(-80),
    winners: room.winners,
    maxPlayers: room.maxPlayers,
    minPlayers: room.minPlayers,
  };
}

export function toPlayerPrivateState(player: ServerPlayer): PlayerPrivateState | null {
  if (!player.characterId || !player.faction) return null;
  return { characterId: player.characterId, faction: player.faction };
}
