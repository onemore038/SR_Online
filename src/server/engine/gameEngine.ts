import { nanoid } from "nanoid";
import type {
  AreaChoice,
  AreaId,
  EquipmentCard,
  Faction,
  InferenceCard,
  InferenceEffect,
} from "@/lib/types";
import { charactersByFaction, getCharacter } from "@/lib/data/characters";
import { WHITE_CARDS, BLACK_CARDS, buildInferenceDeck, getCardDef as cardDef } from "@/lib/data/cards";
import { areaForRoll, getArea } from "@/lib/data/areas";
import { factionCountsFor } from "@/lib/data/factionTable";
import type { DeckCardInstance, ServerPlayer, ServerRoomState } from "@/server/state";
import { currentPlayer, findPlayer } from "@/server/state";
import { generateRoomCode, rollDie, shuffle } from "@/server/engine/random";

export class GameError extends Error {}

function log(room: ServerRoomState, text: string) {
  room.log.push({ id: nanoid(8), at: Date.now(), text });
  if (room.log.length > 200) room.log.splice(0, room.log.length - 200);
  room.updatedAt = Date.now();
}

// ---------------------------------------------------------------------------
// 部屋・プレイヤーのライフサイクル
// ---------------------------------------------------------------------------

function makePlayer(name: string, isHost: boolean, joinOrder: number): ServerPlayer {
  return {
    id: nanoid(10),
    token: nanoid(24),
    name,
    socketId: null,
    connected: true,
    isHost,
    joinOrder,
    characterId: null,
    faction: null,
    hp: 0,
    damage: 0,
    areaId: null,
    equipment: [],
    eliminated: false,
    revealed: false,
    abilityFlags: {},
    freeMoveNext: false,
  };
}

export function createRoom(hostName: string, maxPlayers: number): ServerRoomState {
  if (maxPlayers < 4 || maxPlayers > 10) {
    throw new GameError("参加人数は4〜10人で設定してください。");
  }
  const host = makePlayer(hostName.trim() || "ホスト", true, 0);
  const now = Date.now();
  const room: ServerRoomState = {
    code: generateRoomCode(),
    phase: "lobby",
    maxPlayers,
    minPlayers: 4,
    createdAt: now,
    updatedAt: now,
    hostPlayerId: host.id,
    players: [host],
    currentTurnIndex: 0,
    turnStage: "await_roll",
    lastRoll: null,
    pendingInference: null,
    whiteDeck: [],
    whiteDiscard: [],
    blackDeck: [],
    blackDiscard: [],
    inferenceDeck: [],
    inferenceDiscard: [],
    log: [],
    winners: null,
    firstEliminatedPlayerId: null,
  };
  log(room, `${host.name} が部屋を作成しました。`);
  return room;
}

export function joinRoom(room: ServerRoomState, name: string): ServerPlayer {
  if (room.phase !== "lobby") throw new GameError("このゲームは既に開始されています。");
  if (room.players.length >= room.maxPlayers) throw new GameError("部屋が満員です。");
  const player = makePlayer(name.trim() || `プレイヤー${room.players.length + 1}`, false, room.players.length);
  room.players.push(player);
  log(room, `${player.name} が入室しました。（${room.players.length}/${room.maxPlayers}）`);
  return player;
}

export function reconnectPlayer(room: ServerRoomState, token: string): ServerPlayer | null {
  const player = room.players.find((p) => p.token === token);
  if (!player) return null;
  if (!player.connected) {
    player.connected = true;
    log(room, `${player.name} が再接続しました。`);
  }
  return player;
}

export function markDisconnected(room: ServerRoomState, playerId: string) {
  const player = findPlayer(room, playerId);
  if (!player) return;
  player.connected = false;
  player.socketId = null;
  log(room, `${player.name} が切断しました。`);
}

export function kickPlayer(room: ServerRoomState, requesterId: string, targetId: string) {
  if (requesterId !== room.hostPlayerId) throw new GameError("ホストのみ実行できます。");
  if (room.phase !== "lobby") throw new GameError("ゲーム開始後は退室させられません。");
  const idx = room.players.findIndex((p) => p.id === targetId);
  if (idx === -1) throw new GameError("対象のプレイヤーが見つかりません。");
  const [removed] = room.players.splice(idx, 1);
  room.players.forEach((p, i) => (p.joinOrder = i));
  log(room, `${removed.name} は退室させられました。`);
}

// ---------------------------------------------------------------------------
// ゲーム開始
// ---------------------------------------------------------------------------

function buildPhysicalDeck(defs: EquipmentCard[]): DeckCardInstance[] {
  const out: DeckCardInstance[] = [];
  for (const def of defs) {
    for (let i = 0; i < def.count; i++) out.push({ instanceId: nanoid(10), cardId: def.id });
  }
  return shuffle(out);
}

export function startGame(room: ServerRoomState, requesterId: string) {
  if (room.phase !== "lobby") throw new GameError("既に開始されています。");
  if (requesterId !== room.hostPlayerId) throw new GameError("ホストのみ開始できます。");
  const n = room.players.length;
  if (n < room.minPlayers) throw new GameError(`最低${room.minPlayers}人必要です。`);
  if (n > room.maxPlayers) throw new GameError("人数が上限を超えています。");

  const counts = factionCountsFor(n);
  const raiderPool = shuffle(charactersByFaction("RAIDER")).slice(0, counts.RAIDER);
  const shadowPool = shuffle(charactersByFaction("SHADOW")).slice(0, counts.SHADOW);
  const citizenPool = shuffle(charactersByFaction("CITIZEN")).slice(0, counts.CITIZEN);
  const picks = shuffle([...raiderPool, ...shadowPool, ...citizenPool]);

  const order = shuffle(room.players);
  order.forEach((p, i) => (p.joinOrder = i));
  room.players = order.sort((a, b) => a.joinOrder - b.joinOrder);

  room.players.forEach((player, i) => {
    const character = picks[i];
    player.characterId = character.id;
    player.faction = character.faction;
    player.hp = character.hp;
    player.damage = 0;
    player.areaId = null;
    player.equipment = [];
    player.eliminated = false;
    player.revealed = false;
    player.abilityFlags = {};
    player.freeMoveNext = false;
  });

  room.whiteDeck = buildPhysicalDeck(WHITE_CARDS);
  room.whiteDiscard = [];
  room.blackDeck = buildPhysicalDeck(BLACK_CARDS);
  room.blackDiscard = [];
  room.inferenceDeck = shuffle(buildInferenceDeck());
  room.inferenceDiscard = [];

  room.phase = "playing";
  room.currentTurnIndex = 0;
  room.turnStage = "await_roll";
  room.lastRoll = null;
  room.pendingInference = null;
  room.winners = null;
  room.firstEliminatedPlayerId = null;

  log(room, `ゲーム開始！ ${n}人でプレイします。手番: ${room.players[0].name}`);
}

// ---------------------------------------------------------------------------
// 手番の共通ヘルパー
// ---------------------------------------------------------------------------

function assertPlaying(room: ServerRoomState) {
  if (room.phase !== "playing") throw new GameError("ゲーム中ではありません。");
}

function assertCurrentPlayer(room: ServerRoomState, playerId: string): ServerPlayer {
  const p = currentPlayer(room);
  if (!p || p.id !== playerId) throw new GameError("あなたの手番ではありません。");
  return p;
}

function attackBonusOf(player: ServerPlayer): number {
  return player.equipment.reduce((sum, inst) => {
    const def = cardDef(inst.cardId);
    return def.effect.type === "attack_bonus" ? sum + def.effect.amount : sum;
  }, 0);
}

function damageReductionOf(player: ServerPlayer): number {
  return player.equipment.reduce((sum, inst) => {
    const def = cardDef(inst.cardId);
    return def.effect.type === "damage_reduction" ? sum + def.effect.amount : sum;
  }, 0);
}

function applyHeal(room: ServerRoomState, player: ServerPlayer, amount: number) {
  const before = player.damage;
  player.damage = Math.max(0, player.damage - amount);
  log(room, `${player.name} はダメージを${before - player.damage}回復した。（${player.damage}/${player.hp}）`);
}

function applyDamage(
  room: ServerRoomState,
  target: ServerPlayer,
  rawAmount: number,
  ctx: { eliminatedBy?: string } = {}
) {
  if (target.eliminated) return;
  // ゴードン「絶対無敵バリア」: MVPでは常時発動として簡略化（docs/game-rules.md参照）
  if (target.characterId === "gordon") {
    log(room, `${target.name} は絶対無敵バリアでダメージを無効化した。`);
    return;
  }
  const reduction = damageReductionOf(target);
  const amount = Math.max(0, rawAmount - reduction);
  target.damage = Math.min(target.hp, target.damage + amount);
  log(room, `${target.name} は${amount}ダメージを受けた。（${target.damage}/${target.hp}）`);

  if (target.damage >= target.hp) {
    eliminate(room, target, ctx.eliminatedBy);
  }
}

function eliminate(room: ServerRoomState, target: ServerPlayer, eliminatedBy?: string) {
  const priorEliminatedCount = room.players.filter((p) => p.eliminated).length;
  target.eliminated = true;
  target.revealed = true;
  if (!room.firstEliminatedPlayerId) room.firstEliminatedPlayerId = target.id;

  const character = target.characterId ? getCharacter(target.characterId) : null;
  log(room, `${target.name} は脱落した！ 正体は「${character?.name ?? "?"}」（${target.faction}）だった。`);

  const droppedWhite = target.equipment.filter((e) => cardDef(e.cardId).color === "white");
  const droppedBlack = target.equipment.filter((e) => cardDef(e.cardId).color === "black");
  target.equipment = [];

  const attacker = eliminatedBy ? findPlayer(room, eliminatedBy) : undefined;
  const allDropped = shuffle([...droppedWhite, ...droppedBlack]);
  if (attacker && !attacker.eliminated && allDropped.length > 0) {
    const [taken, ...rest] = allDropped;
    attacker.equipment.push(taken);
    log(room, `${attacker.name} は ${target.name} の装備から「${cardDef(taken.cardId).name}」を手に入れた。`);
    room.whiteDiscard.push(...rest.filter((c) => cardDef(c.cardId).color === "white"));
    room.blackDiscard.push(...rest.filter((c) => cardDef(c.cardId).color === "black"));
  } else {
    room.whiteDiscard.push(...droppedWhite);
    room.blackDiscard.push(...droppedBlack);
  }

  runWinCheck(room, { eliminatedPlayerId: target.id, eliminatedBy, priorEliminatedCount });
}

function drawWhite(room: ServerRoomState): DeckCardInstance {
  if (room.whiteDeck.length === 0) {
    room.whiteDeck = shuffle(room.whiteDiscard);
    room.whiteDiscard = [];
  }
  const card = room.whiteDeck.pop();
  if (!card) throw new Error("白カード山札が空です。");
  return card;
}

function drawBlack(room: ServerRoomState): DeckCardInstance {
  if (room.blackDeck.length === 0) {
    room.blackDeck = shuffle(room.blackDiscard);
    room.blackDiscard = [];
  }
  const card = room.blackDeck.pop();
  if (!card) throw new Error("黒カード山札が空です。");
  return card;
}

function drawInference(room: ServerRoomState): InferenceCard {
  if (room.inferenceDeck.length === 0) {
    room.inferenceDeck = shuffle(room.inferenceDiscard);
    room.inferenceDiscard = [];
  }
  const card = room.inferenceDeck.pop();
  if (!card) throw new Error("推理カード山札が空です。");
  return card;
}

function gainEquipment(room: ServerRoomState, player: ServerPlayer, instance: DeckCardInstance) {
  player.equipment.push(instance);
  log(room, `${player.name} は「${cardDef(instance.cardId).name}」を手に入れた。`);
  runWinCheck(room);
}

function factionMatches(faction: Faction, target: InferenceCard["targetFaction"]): boolean {
  if (target === "RAIDER_OR_SHADOW") return faction === "RAIDER" || faction === "SHADOW";
  if (target === "SHADOW_OR_CITIZEN") return faction === "SHADOW" || faction === "CITIZEN";
  return faction === target;
}

function applyInferenceEffect(room: ServerRoomState, target: ServerPlayer, effect: InferenceEffect) {
  switch (effect.type) {
    case "damage":
      applyDamage(room, target, effect.amount);
      break;
    case "heal_or_damage_if_zero":
      if (target.damage > 0) applyHeal(room, target, effect.healAmount);
      else applyDamage(room, target, effect.fallbackDamage);
      break;
    case "move_to_airship_or_damage":
      if (target.areaId === "queens_airship") applyDamage(room, target, effect.fallbackDamage);
      else {
        target.areaId = "queens_airship";
        log(room, `${target.name} は女王陛下の飛行船へ移動した。`);
      }
      break;
  }
}

function advanceTurn(room: ServerRoomState) {
  const n = room.players.length;
  let idx = room.currentTurnIndex;
  for (let step = 0; step < n; step++) {
    idx = (idx + 1) % n;
    if (!room.players[idx].eliminated) break;
  }
  room.currentTurnIndex = idx;
  room.turnStage = "await_roll";
  room.lastRoll = null;
  log(room, `手番: ${room.players[idx].name}`);
}

// ---------------------------------------------------------------------------
// 勝利判定
// ---------------------------------------------------------------------------

interface WinCheckCtx {
  eliminatedPlayerId?: string;
  eliminatedBy?: string;
  priorEliminatedCount?: number;
}

function evaluateWinners(room: ServerRoomState, ctx: WinCheckCtx): { playerId: string; faction: Faction }[] | null {
  const raiders = room.players.filter((p) => p.faction === "RAIDER");
  const shadows = room.players.filter((p) => p.faction === "SHADOW");
  const citizens = room.players.filter((p) => p.faction === "CITIZEN");

  let winners: { playerId: string; faction: Faction }[] | null = null;

  if (shadows.length > 0 && shadows.every((p) => p.eliminated)) {
    winners = raiders.map((p) => ({ playerId: p.id, faction: "RAIDER" as const }));
  } else if (
    (raiders.length > 0 && raiders.every((p) => p.eliminated)) ||
    citizens.filter((p) => p.eliminated).length >= 3
  ) {
    winners = shadows.map((p) => ({ playerId: p.id, faction: "SHADOW" as const }));
  } else {
    for (const p of citizens) {
      if (p.characterId === "bylon" && p.equipment.length >= 5) {
        winners = [{ playerId: p.id, faction: "CITIZEN" }];
        break;
      }
      if (p.characterId === "daniel") {
        const triggered = citizens.some((q) => (q.characterId === "daniel" || q.characterId === "carol") && q.eliminated);
        if (triggered) {
          winners = [{ playerId: p.id, faction: "CITIZEN" }];
          break;
        }
      }
      if (p.characterId === "carol" && room.firstEliminatedPlayerId === p.id) {
        winners = [{ playerId: p.id, faction: "CITIZEN" }];
        break;
      }
      if (p.characterId === "craig" && ctx.eliminatedBy === p.id && (ctx.priorEliminatedCount ?? 0) >= 2) {
        winners = [{ playerId: p.id, faction: "CITIZEN" }];
        break;
      }
    }
  }

  if (!winners) return null;

  const cp = room.players[room.currentTurnIndex];
  if (cp?.characterId === "agatha" && !winners.some((w) => w.playerId === cp.id)) {
    winners.push({ playerId: cp.id, faction: "CITIZEN" });
  }
  for (const p of citizens) {
    if (p.characterId === "alice" && !p.eliminated && !winners.some((w) => w.playerId === p.id)) {
      winners.push({ playerId: p.id, faction: "CITIZEN" });
    }
  }
  const idxOf = new Map(room.players.map((p, i) => [p.id, i] as const));
  for (const p of citizens) {
    if (p.characterId === "angela") {
      const i = idxOf.get(p.id)!;
      const leftNeighbor = room.players[(i - 1 + room.players.length) % room.players.length];
      if (leftNeighbor && winners.some((w) => w.playerId === leftNeighbor.id) && !winners.some((w) => w.playerId === p.id)) {
        winners.push({ playerId: p.id, faction: "CITIZEN" });
      }
    }
  }

  return winners;
}

function runWinCheck(room: ServerRoomState, ctx: WinCheckCtx = {}) {
  if (room.phase !== "playing") return;
  const winners = evaluateWinners(room, ctx);
  if (winners && winners.length > 0) {
    room.winners = winners;
    room.phase = "ended";
    const names = winners.map((w) => findPlayer(room, w.playerId)?.name ?? "?").join("、");
    log(room, `ゲーム終了！ 勝者: ${names}`);
  }
}

// ---------------------------------------------------------------------------
// プレイヤーアクション
// ---------------------------------------------------------------------------

export function rollAndMove(room: ServerRoomState, playerId: string, chosenAreaId?: AreaId) {
  assertPlaying(room);
  const player = assertCurrentPlayer(room, playerId);
  if (room.turnStage !== "await_roll") throw new GameError("今は移動できません。");

  let areaId: AreaId;
  if (player.freeMoveNext) {
    if (!chosenAreaId) throw new GameError("移動先エリアを選んでください。");
    areaId = chosenAreaId;
    player.freeMoveNext = false;
    room.lastRoll = null;
    log(room, `${player.name} は自由に「${getArea(areaId).name}」へ移動した。`);
  } else {
    const d1 = rollDie();
    const d2 = rollDie();
    room.lastRoll = [d1, d2];
    areaId = areaForRoll(d1, d2);
    log(room, `${player.name} はダイス[${d1}, ${d2}]で「${getArea(areaId).name}」へ移動した。`);
  }
  player.areaId = areaId;

  const others = room.players.filter((p) => p.id !== player.id && !p.eliminated);

  switch (areaId) {
    case "cathedral": {
      gainEquipment(room, player, drawWhite(room));
      room.turnStage = "await_attack";
      break;
    }
    case "underground_passage": {
      gainEquipment(room, player, drawBlack(room));
      room.turnStage = "await_attack";
      break;
    }
    case "queens_airship": {
      player.freeMoveNext = true;
      log(room, `${player.name} は次の移動をダイスなしで好きなエリアへ行える。`);
      room.turnStage = "await_attack";
      break;
    }
    case "black_mist_district": {
      room.turnStage = "await_area_choice";
      break;
    }
    case "city_hall": {
      room.turnStage = "await_area_choice";
      break;
    }
    case "oliver_hideout": {
      if (others.some((p) => p.equipment.length > 0)) {
        room.turnStage = "await_area_choice";
      } else {
        log(room, `${player.name} が奪える装備を持つ相手はいなかった。`);
        room.turnStage = "await_attack";
      }
      break;
    }
    case "detective_office": {
      if (others.length > 0) {
        room.turnStage = "await_area_choice";
      } else {
        log(room, `${player.name} は推理カードを使う相手がいなかった。`);
        room.turnStage = "await_attack";
      }
      break;
    }
  }

  runWinCheck(room);
}

export function resolveArea(room: ServerRoomState, playerId: string, choice: AreaChoice) {
  assertPlaying(room);
  const player = assertCurrentPlayer(room, playerId);
  if (room.turnStage !== "await_area_choice") throw new GameError("今はエリア効果を解決できません。");
  const areaId = player.areaId;

  switch (choice.kind) {
    case "black_mist_pick": {
      if (areaId !== "black_mist_district") throw new GameError("不正な選択です。");
      const card = choice.color === "white" ? drawWhite(room) : drawBlack(room);
      gainEquipment(room, player, card);
      room.turnStage = "await_attack";
      break;
    }
    case "city_hall_damage": {
      if (areaId !== "city_hall") throw new GameError("不正な選択です。");
      const target = findPlayer(room, choice.targetPlayerId);
      if (!target || target.eliminated) throw new GameError("対象が不正です。");
      applyDamage(room, target, 2);
      room.turnStage = "await_attack";
      break;
    }
    case "city_hall_heal": {
      if (areaId !== "city_hall") throw new GameError("不正な選択です。");
      applyHeal(room, player, 1);
      room.turnStage = "await_attack";
      break;
    }
    case "oliver_steal": {
      if (areaId !== "oliver_hideout") throw new GameError("不正な選択です。");
      const target = findPlayer(room, choice.targetPlayerId);
      if (!target || target.eliminated || target.equipment.length === 0) throw new GameError("対象が不正です。");
      const idx = Math.floor(Math.random() * target.equipment.length);
      const [taken] = target.equipment.splice(idx, 1);
      player.equipment.push(taken);
      log(room, `${player.name} は ${target.name} から「${cardDef(taken.cardId).name}」を奪った。`);
      room.turnStage = "await_attack";
      runWinCheck(room);
      break;
    }
    case "detective_choose_target": {
      if (areaId !== "detective_office") throw new GameError("不正な選択です。");
      const target = findPlayer(room, choice.targetPlayerId);
      if (!target || target.eliminated || target.id === player.id) throw new GameError("対象が不正です。");
      const card = drawInference(room);
      room.inferenceDiscard.push(card);
      if (target.characterId === "ulrich") {
        room.pendingInference = { instigatorId: player.id, targetId: target.id, card };
        room.turnStage = "await_ulrich_response";
        log(room, `${player.name} は ${target.name} に推理カードを使った。（本人の回答待ち）`);
      } else {
        log(room, `${player.name} は ${target.name} に推理カードを使った：「${card.text}」`);
        if (factionMatches(target.faction as Faction, card.targetFaction)) {
          applyInferenceEffect(room, target, card.effect);
        } else {
          log(room, `${target.name} には効果がなかった。`);
        }
        room.turnStage = "await_attack";
      }
      break;
    }
    case "none":
      room.turnStage = "await_attack";
      break;
  }

  runWinCheck(room);
}

export function respondInference(room: ServerRoomState, playerId: string, apply: boolean) {
  assertPlaying(room);
  if (!room.pendingInference || room.pendingInference.targetId !== playerId) {
    throw new GameError("回答できる推理カードがありません。");
  }
  const { instigatorId, targetId, card } = room.pendingInference;
  const instigator = findPlayer(room, instigatorId);
  const target = findPlayer(room, targetId);
  room.pendingInference = null;
  if (!instigator || !target) {
    room.turnStage = "await_attack";
    return;
  }
  if (apply) {
    log(room, `${target.name} は推理カードの効果を受け入れた。`);
    applyInferenceEffect(room, target, card.effect);
  } else {
    log(room, `${target.name} には効果がなかった。`);
  }
  room.turnStage = "await_attack";
  runWinCheck(room);
}

export function attack(room: ServerRoomState, attackerId: string, targetPlayerId: string) {
  assertPlaying(room);
  const attacker = assertCurrentPlayer(room, attackerId);
  if (room.turnStage !== "await_attack") throw new GameError("今は攻撃できません。");
  const target = findPlayer(room, targetPlayerId);
  if (!target || target.eliminated || target.id === attacker.id) throw new GameError("対象が不正です。");

  const sameRange =
    attacker.areaId === target.areaId ||
    attacker.areaId === "queens_airship" ||
    target.areaId === "queens_airship";
  if (!sameRange) throw new GameError("攻撃レンジ外です。");

  let baseDamage: number;
  if (attacker.characterId === "vendetta") {
    const d = rollDie(4);
    room.lastRoll = [d, 0];
    baseDamage = d;
    log(room, `${attacker.name} は復讐の女神の力でダイス[${d}]、そのままダメージになる。`);
  } else {
    const d1 = rollDie();
    const d2 = rollDie();
    room.lastRoll = [d1, d2];
    baseDamage = Math.abs(d1 - d2);
    log(room, `${attacker.name} は ${target.name} を攻撃！ ダイス[${d1}, ${d2}]`);
  }

  const totalDamage = baseDamage + attackBonusOf(attacker);
  applyDamage(room, target, totalDamage, { eliminatedBy: attacker.id });

  if (!attacker.eliminated && attacker.characterId === "vampire" && totalDamage > 0) {
    applyHeal(room, attacker, 2);
  }
  if (!target.eliminated && target.characterId === "werewolf") {
    log(room, `${target.name} は反撃した！`);
    applyDamage(room, attacker, baseDamage, { eliminatedBy: target.id });
  }
  if (!attacker.eliminated && target.characterId === "kodoku" && !target.eliminated) {
    applyDamage(room, attacker, 1);
  }

  if (room.phase === "playing") {
    room.turnStage = "turn_over";
    advanceTurn(room);
  }
}

export function useEquipment(room: ServerRoomState, playerId: string, cardInstanceId: string) {
  assertPlaying(room);
  const player = assertCurrentPlayer(room, playerId);
  if (room.turnStage === "turn_over") throw new GameError("今はカードを使えません。");
  const idx = player.equipment.findIndex((e) => e.instanceId === cardInstanceId);
  if (idx === -1) throw new GameError("そのカードは所持していません。");
  const instance = player.equipment[idx];
  const def = cardDef(instance.cardId);
  if (def.effect.type !== "heal") throw new GameError("そのカードは使用アクションがありません。");

  player.equipment.splice(idx, 1);
  (def.color === "white" ? room.whiteDiscard : room.blackDiscard).push(instance);
  log(room, `${player.name} は「${def.name}」を使った。`);
  applyHeal(room, player, def.effect.amount);
}

export function endTurn(room: ServerRoomState, playerId: string) {
  assertPlaying(room);
  assertCurrentPlayer(room, playerId);
  if (room.turnStage !== "await_attack") throw new GameError("今は手番を終了できません。");
  advanceTurn(room);
}
