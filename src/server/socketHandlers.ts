import type { Server, Socket } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/types";
import { roomStore } from "@/server/roomStore";
import type { ServerRoomState } from "@/server/state";
import { findPlayer } from "@/server/state";
import { toPlayerPrivateState, toRoomPublicState } from "@/server/engine/serialize";
import {
  GameError,
  attack,
  createRoom,
  endTurn,
  joinRoom,
  kickPlayer,
  markDisconnected,
  reconnectPlayer,
  resolveArea,
  respondInference,
  rollAndMove,
  startGame,
  useEquipment,
} from "@/server/engine/gameEngine";

export interface SocketData {
  code?: string;
  playerId?: string;
}

type IOServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type IOSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

async function broadcast(io: IOServer, room: ServerRoomState) {
  io.to(room.code).emit("room_state", toRoomPublicState(room));
  for (const p of room.players) {
    if (!p.socketId) continue;
    const priv = toPlayerPrivateState(p);
    if (priv) io.to(p.socketId).emit("private_state", priv);
  }
  if (room.pendingInference) {
    const target = findPlayer(room, room.pendingInference.targetId);
    if (target?.socketId) {
      io.to(target.socketId).emit("inference_prompt", {
        fromPlayerId: room.pendingInference.instigatorId,
        card: room.pendingInference.card,
      });
    }
  }
}

async function withRoom(
  io: IOServer,
  socket: IOSocket,
  fn: (room: ServerRoomState, playerId: string) => void | Promise<void>
) {
  const { code, playerId } = socket.data;
  if (!code || !playerId) {
    socket.emit("error_message", "部屋に参加していません。");
    return;
  }
  const room = await roomStore.get(code);
  if (!room) {
    socket.emit("error_message", "部屋が見つかりません（期限切れの可能性があります）。");
    return;
  }
  try {
    await fn(room, playerId);
    await roomStore.save(room);
    await broadcast(io, room);
  } catch (e) {
    if (e instanceof GameError) {
      socket.emit("error_message", e.message);
    } else {
      console.error("[socketHandlers] unexpected error", e);
      socket.emit("error_message", "サーバーエラーが発生しました。");
    }
  }
}

export function registerSocketHandlers(io: IOServer) {
  io.on("connection", (socket: IOSocket) => {
    socket.on("create_room", async (payload, cb) => {
      try {
        const room = createRoom(payload.hostName, payload.maxPlayers);
        const host = room.players[0];
        host.socketId = socket.id;
        await roomStore.save(room);
        socket.join(room.code);
        socket.data.code = room.code;
        socket.data.playerId = host.id;
        cb({ ok: true, code: room.code, playerId: host.id, token: host.token });
        await broadcast(io, room);
      } catch (e) {
        cb({ ok: false, error: e instanceof GameError ? e.message : "部屋を作成できませんでした。" });
      }
    });

    socket.on("join_room", async (payload, cb) => {
      try {
        const code = payload.code.trim().toUpperCase();
        const room = await roomStore.get(code);
        if (!room) {
          cb({ ok: false, error: "部屋が見つかりません。部屋コードを確認してください。" });
          return;
        }
        let player = payload.token ? reconnectPlayer(room, payload.token) : null;
        if (!player) {
          player = joinRoom(room, payload.name);
        }
        player.socketId = socket.id;
        await roomStore.save(room);
        socket.join(room.code);
        socket.data.code = room.code;
        socket.data.playerId = player.id;
        cb({ ok: true, playerId: player.id, token: player.token });
        await broadcast(io, room);
      } catch (e) {
        cb({ ok: false, error: e instanceof GameError ? e.message : "参加できませんでした。" });
      }
    });

    socket.on("start_game", (payload) =>
      withRoom(io, socket, (room, playerId) => startGame(room, playerId))
    );

    socket.on("kick_player", (payload) =>
      withRoom(io, socket, (room, playerId) => kickPlayer(room, playerId, payload.targetPlayerId))
    );

    socket.on("roll_and_move", (payload) =>
      withRoom(io, socket, (room, playerId) => rollAndMove(room, playerId, payload.chosenAreaId))
    );

    socket.on("resolve_area", (payload) =>
      withRoom(io, socket, (room, playerId) => resolveArea(room, playerId, payload.choice))
    );

    socket.on("attack", (payload) =>
      withRoom(io, socket, (room, playerId) => attack(room, playerId, payload.targetPlayerId))
    );

    socket.on("use_equipment", (payload) =>
      withRoom(io, socket, (room, playerId) => useEquipment(room, playerId, payload.cardInstanceId))
    );

    socket.on("end_turn", () => withRoom(io, socket, (room, playerId) => endTurn(room, playerId)));

    socket.on("respond_inference", (payload) =>
      withRoom(io, socket, (room, playerId) => respondInference(room, playerId, payload.apply))
    );

    socket.on("disconnect", async () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) return;
      const room = await roomStore.get(code);
      if (!room) return;
      markDisconnected(room, playerId);
      await roomStore.save(room);
      await broadcast(io, room);
    });
  });
}
