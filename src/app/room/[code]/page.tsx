"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import type { AreaChoice, InferenceCard, PlayerPrivateState, PlayerPublicState, RoomPublicState } from "@/lib/types";
import { getSocket, loadSession, saveName, savedName, saveSession } from "@/lib/socketClient";
import { getCharacter } from "@/lib/data/characters";
import { getCardDef } from "@/lib/data/cards";
import { getArea } from "@/lib/data/areas";

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();

  const [joined, setJoined] = useState(false);
  const [joinName, setJoinName] = useState("");
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [priv, setPriv] = useState<PlayerPrivateState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inferencePrompt, setInferencePrompt] = useState<{ fromPlayerId: string; card: InferenceCard } | null>(null);

  useEffect(() => {
    setJoinName(savedName());
  }, []);

  const attemptReconnect = useCallback(() => {
    if (!code) return;
    const session = loadSession(code);
    if (!session) return;
    const socket = getSocket();
    socket.emit("join_room", { code, name: savedName(), token: session.token }, (result) => {
      if (result.ok) {
        saveSession(code, result.playerId, result.token);
        setMyPlayerId(result.playerId);
        setJoined(true);
      }
    });
  }, [code]);

  useEffect(() => {
    const socket = getSocket();
    socket.on("room_state", setRoom);
    socket.on("private_state", setPriv);
    socket.on("error_message", setError);
    socket.on("inference_prompt", setInferencePrompt);
    attemptReconnect();
    return () => {
      socket.off("room_state", setRoom);
      socket.off("private_state", setPriv);
      socket.off("error_message", setError);
      socket.off("inference_prompt", setInferencePrompt);
    };
  }, [attemptReconnect]);

  function handleJoin() {
    if (!joinName.trim()) {
      setError("名前を入力してください。");
      return;
    }
    saveName(joinName.trim());
    const socket = getSocket();
    socket.emit("join_room", { code, name: joinName.trim() }, (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      saveSession(code, result.playerId, result.token);
      setMyPlayerId(result.playerId);
      setJoined(true);
    });
  }

  const me = useMemo(() => room?.players.find((p) => p.id === myPlayerId) ?? null, [room, myPlayerId]);
  const isHost = me?.isHost ?? false;
  const isMyTurn = room?.currentTurnPlayerId === myPlayerId;

  function emit<T extends object>(event: string, payload: T) {
    const socket = getSocket();
    // @ts-expect-error -- socket.io typed emit does not like generic wrapper, payloads are validated server-side
    socket.emit(event, payload);
  }

  if (!code) return null;

  if (!joined) {
    return (
      <main className="container" style={{ maxWidth: 480 }}>
        <div className="eyebrow">部屋 {code}</div>
        <h1 style={{ fontSize: 28, marginBottom: 20 }}>この部屋に参加する</h1>
        <div className="card stack">
          <div>
            <label htmlFor="name">あなたの名前</label>
            <input id="name" type="text" value={joinName} onChange={(e) => setJoinName(e.target.value)} maxLength={16} />
          </div>
          {error && <div className="error-banner">{error}</div>}
          <button className="btn btn-primary" onClick={handleJoin}>
            参加する
          </button>
        </div>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="container">
        <p style={{ color: "var(--ink-soft)" }}>接続中…</p>
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: 900 }}>
      <header className="row" style={{ justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <div className="eyebrow">部屋コード</div>
          <h1 style={{ fontSize: 30, fontFamily: "ui-monospace, monospace", letterSpacing: "0.1em" }}>{room.code}</h1>
        </div>
        <div style={{ textAlign: "right", color: "var(--ink-soft)", fontSize: 13 }}>
          {room.phase === "lobby" && `参加者 ${room.players.length}/${room.maxPlayers}人`}
          {room.phase === "playing" && (
            <>
              手番: {room.players.find((p) => p.id === room.currentTurnPlayerId)?.name ?? "―"}
              {room.lastRoll && ` ・ダイス [${room.lastRoll[0]}, ${room.lastRoll[1]}]`}
            </>
          )}
          {room.phase === "ended" && "ゲーム終了"}
        </div>
      </header>

      {error && (
        <div className="error-banner" style={{ marginBottom: 16 }} onClick={() => setError(null)}>
          {error}（クリックで閉じる）
        </div>
      )}

      {room.phase === "ended" && room.winners && (
        <div className="card" style={{ marginBottom: 20, borderColor: "var(--accent)" }}>
          <div className="eyebrow">ゲーム終了</div>
          <h2 style={{ fontSize: 22 }}>
            勝者: {room.winners.map((w) => room.players.find((p) => p.id === w.playerId)?.name).join("、")}
          </h2>
        </div>
      )}

      {room.phase === "lobby" && (
        <LobbyView room={room} myPlayerId={myPlayerId} isHost={isHost} emit={emit} />
      )}

      {room.phase !== "lobby" && (
        <>
          {priv && me && (
            <MyStatusPanel priv={priv} me={me} />
          )}

          {inferencePrompt && (
            <div className="card" style={{ marginBottom: 16, borderColor: "var(--shadow)" }}>
              <div className="eyebrow" style={{ color: "var(--shadow)" }}>
                推理カード（ウルリッヒの特殊ルール）
              </div>
              <p style={{ marginBottom: 12 }}>{inferencePrompt.card.text}</p>
              <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>
                あなたはウルリッヒです。この効果を受け入れますか、それとも嘘をついて受け流しますか？
              </p>
              <div className="row">
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    emit("respond_inference", { code, apply: true });
                    setInferencePrompt(null);
                  }}
                >
                  効果を受け入れる
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    emit("respond_inference", { code, apply: false });
                    setInferencePrompt(null);
                  }}
                >
                  嘘をついて受け流す
                </button>
              </div>
            </div>
          )}

          {isMyTurn && room.phase === "playing" && me && !inferencePrompt && (
            <ActionPanel room={room} me={me} emit={emit} code={code} />
          )}

          <section style={{ marginTop: 24 }}>
            <h2 style={{ fontSize: 18, marginBottom: 12 }}>プレイヤー</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
              {room.players.map((p) => (
                <PlayerCard key={p.id} p={p} isCurrentTurn={p.id === room.currentTurnPlayerId} isMe={p.id === myPlayerId} />
              ))}
            </div>
          </section>

          <section style={{ marginTop: 24 }}>
            <h2 style={{ fontSize: 18, marginBottom: 12 }}>ログ</h2>
            <div className="log-panel">
              {room.log
                .slice()
                .reverse()
                .map((entry) => (
                  <div key={entry.id}>{entry.text}</div>
                ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function LobbyView({
  room,
  myPlayerId,
  isHost,
  emit,
}: {
  room: RoomPublicState;
  myPlayerId: string | null;
  isHost: boolean;
  emit: <T extends object>(event: string, payload: T) => void;
}) {
  const canStart = room.players.length >= room.minPlayers;
  return (
    <div className="card stack">
      <p style={{ color: "var(--ink-soft)", fontSize: 14 }}>
        このコードを共有して仲間を招待してください。{room.minPlayers}〜{room.maxPlayers}人集まったらホストが開始できます。
      </p>
      <div className="stack" style={{ gap: 8 }}>
        {room.players.map((p) => (
          <div key={p.id} className="row" style={{ justifyContent: "space-between", background: "var(--surface-2)", padding: "8px 12px", borderRadius: 6 }}>
            <span>
              {p.name} {p.id === myPlayerId && "（あなた）"} {p.isHost && "👑"}
              {!p.connected && <span style={{ color: "var(--ink-faint)" }}> ・切断中</span>}
            </span>
            {isHost && p.id !== myPlayerId && (
              <button className="btn btn-danger" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => emit("kick_player", { code: room.code, targetPlayerId: p.id })}>
                退室させる
              </button>
            )}
          </div>
        ))}
      </div>
      {isHost ? (
        <button className="btn btn-primary" disabled={!canStart} onClick={() => emit("start_game", { code: room.code })}>
          {canStart ? "ゲーム開始" : `あと${room.minPlayers - room.players.length}人必要です`}
        </button>
      ) : (
        <p style={{ color: "var(--ink-faint)", fontSize: 13 }}>ホストの開始を待っています…</p>
      )}
    </div>
  );
}

function MyStatusPanel({ priv, me }: { priv: PlayerPrivateState; me: PlayerPublicState }) {
  const character = getCharacter(priv.characterId);
  const hpPct = me.hp > 0 ? Math.max(0, 100 - (me.damage / me.hp) * 100) : 0;
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
        <div>
          <span className={`pill ${priv.faction}`}>{priv.faction}</span>
          <h2 style={{ fontSize: 20, marginTop: 6 }}>{character.name}</h2>
        </div>
        <div style={{ textAlign: "right", fontSize: 13, color: "var(--ink-soft)" }}>
          {me.areaId ? getArea(me.areaId).name : "未移動"}
        </div>
      </div>
      <div className="hp-bar" style={{ marginBottom: 6 }}>
        <div className="hp-bar-fill" style={{ width: `${hpPct}%` }} />
      </div>
      <div style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 10 }}>
        {me.hp - me.damage} / {me.hp} HP
      </div>
      {character.abilityText && (
        <p style={{ fontSize: 13, marginBottom: 6 }}>
          <strong>能力{character.abilityName ? `「${character.abilityName}」` : ""}：</strong>
          {character.abilityText}
        </p>
      )}
      <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>
        <strong>勝利条件：</strong>
        {character.winConditionText}
      </p>
      {me.equipment.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: "var(--ink-faint)", marginBottom: 4 }}>装備</div>
          <div className="row">
            {me.equipment.map((e) => (
              <span key={e.instanceId} className="pill" style={{ background: "var(--surface-2)", color: "var(--ink)" }}>
                {getCardDef(e.cardId).name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerCard({ p, isCurrentTurn, isMe }: { p: PlayerPublicState; isCurrentTurn: boolean; isMe: boolean }) {
  const hpPct = p.hp > 0 ? Math.max(0, 100 - (p.damage / p.hp) * 100) : 0;
  const character = p.revealedCharacterId ? getCharacter(p.revealedCharacterId) : null;
  return (
    <div className={`player-tile ${isCurrentTurn ? "current-turn" : ""} ${p.eliminated ? "eliminated" : ""}`}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong>
          {p.name} {isMe && "（あなた）"}
        </strong>
        {!p.connected && <span style={{ fontSize: 11, color: "var(--ink-faint)" }}>切断中</span>}
      </div>
      {character && <span className={`pill ${character.faction}`}>{character.name}</span>}
      <div className="hp-bar">
        <div className="hp-bar-fill" style={{ width: `${hpPct}%` }} />
      </div>
      <div style={{ fontSize: 12, color: "var(--ink-soft)" }}>
        {p.hp > 0 ? `${p.hp - p.damage} / ${p.hp} HP` : "―"} ・ {p.areaId ? getArea(p.areaId).name : "―"} ・ 装備{p.equipment.length}
      </div>
    </div>
  );
}

function ActionPanel({
  room,
  me,
  emit,
  code,
}: {
  room: RoomPublicState;
  me: PlayerPublicState;
  emit: <T extends object>(event: string, payload: T) => void;
  code: string;
}) {
  const healEquipment = me.equipment.filter((e) => getCardDef(e.cardId).effect.type === "heal");
  const canUseEquipment = room.turnStage !== "turn_over";

  return (
    <div className="card" style={{ marginBottom: 16, borderColor: "var(--accent)" }}>
      <div className="eyebrow">あなたの手番です</div>

      {canUseEquipment && healEquipment.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: "var(--ink-faint)", marginBottom: 6 }}>使用できるカード</div>
          <div className="row">
            {healEquipment.map((e) => (
              <button
                key={e.instanceId}
                className="btn"
                onClick={() => emit("use_equipment", { code, cardInstanceId: e.instanceId })}
              >
                「{getCardDef(e.cardId).name}」を使う
              </button>
            ))}
          </div>
        </div>
      )}

      <TurnStageUI room={room} me={me} emit={emit} code={code} />
    </div>
  );
}

function TurnStageUI({
  room,
  me,
  emit,
  code,
}: {
  room: RoomPublicState;
  me: PlayerPublicState;
  emit: <T extends object>(event: string, payload: T) => void;
  code: string;
}) {
  const others = room.players.filter((p) => p.id !== me.id && !p.eliminated);
  const [chosenAreaId, setChosenAreaId] = useState<string>("cathedral");

  if (room.turnStage === "await_roll") {
    if (me.freeMoveNext) {
      return (
        <div className="row">
          <span style={{ fontSize: 13 }}>女王陛下の飛行船の力で、ダイスなしで好きなエリアへ移動できます。</span>
          <select value={chosenAreaId} onChange={(e) => setChosenAreaId(e.target.value)} style={{ width: "auto" }}>
            <option value="detective_office">探偵事務所</option>
            <option value="cathedral">大聖堂</option>
            <option value="underground_passage">地下通路</option>
            <option value="black_mist_district">ブラックミスト地区</option>
            <option value="city_hall">市役所</option>
            <option value="oliver_hideout">オリバーの隠れ家</option>
          </select>
          <button className="btn btn-primary" onClick={() => emit("roll_and_move", { code, chosenAreaId })}>
            移動する
          </button>
        </div>
      );
    }
    return (
      <button className="btn btn-primary" onClick={() => emit("roll_and_move", { code })}>
        ダイスを振って移動する
      </button>
    );
  }

  if (room.turnStage === "await_ulrich_response") {
    return <p style={{ color: "var(--ink-soft)", fontSize: 14 }}>ウルリッヒの回答を待っています…</p>;
  }

  if (room.turnStage === "await_area_choice" && me.areaId) {
    if (me.areaId === "black_mist_district") {
      return (
        <div className="row">
          <button className="btn" onClick={() => emit("resolve_area", { code, choice: { kind: "black_mist_pick", color: "white" } as AreaChoice })}>
            白カードを引く
          </button>
          <button className="btn" onClick={() => emit("resolve_area", { code, choice: { kind: "black_mist_pick", color: "black" } as AreaChoice })}>
            黒カードを引く
          </button>
        </div>
      );
    }
    if (me.areaId === "city_hall") {
      return (
        <div className="stack">
          <button className="btn" onClick={() => emit("resolve_area", { code, choice: { kind: "city_hall_heal" } as AreaChoice })}>
            自分が1回復する
          </button>
          {others.map((p) => (
            <button
              key={p.id}
              className="btn"
              onClick={() => emit("resolve_area", { code, choice: { kind: "city_hall_damage", targetPlayerId: p.id } as AreaChoice })}
            >
              {p.name} に2ダメージを与える
            </button>
          ))}
        </div>
      );
    }
    if (me.areaId === "oliver_hideout") {
      return (
        <div className="stack">
          {others
            .filter((p) => p.equipment.length > 0)
            .map((p) => (
              <button
                key={p.id}
                className="btn"
                onClick={() => emit("resolve_area", { code, choice: { kind: "oliver_steal", targetPlayerId: p.id } as AreaChoice })}
              >
                {p.name} の装備を奪う（{p.equipment.length}枚所持）
              </button>
            ))}
        </div>
      );
    }
    if (me.areaId === "detective_office") {
      return (
        <div className="stack">
          {others.map((p) => (
            <button
              key={p.id}
              className="btn"
              onClick={() => emit("resolve_area", { code, choice: { kind: "detective_choose_target", targetPlayerId: p.id } as AreaChoice })}
            >
              {p.name} に推理カードを使う
            </button>
          ))}
        </div>
      );
    }
  }

  if (room.turnStage === "await_attack") {
    const targets = others.filter(
      (p) => p.areaId === me.areaId || me.areaId === "queens_airship" || p.areaId === "queens_airship"
    );
    return (
      <div className="stack">
        {targets.length > 0 ? (
          <div className="row">
            {targets.map((p) => (
              <button key={p.id} className="btn btn-primary" onClick={() => emit("attack", { code, targetPlayerId: p.id })}>
                {p.name} を攻撃
              </button>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: 13, color: "var(--ink-faint)" }}>攻撃レンジ内に相手がいません。</p>
        )}
        <button className="btn" onClick={() => emit("end_turn", { code })}>
          攻撃せず手番を終了する
        </button>
      </div>
    );
  }

  return null;
}
