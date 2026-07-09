"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSocket, saveName, savedName, saveSession } from "@/lib/socketClient";

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(savedName());
  }, []);

  function handleCreate() {
    if (!name.trim()) {
      setError("名前を入力してください。");
      return;
    }
    setBusy(true);
    setError(null);
    saveName(name.trim());
    const socket = getSocket();
    socket.emit("create_room", { hostName: name.trim(), maxPlayers }, (result) => {
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      saveSession(result.code, result.playerId, result.token);
      router.push(`/room/${result.code}`);
    });
  }

  function handleJoin() {
    if (!name.trim()) {
      setError("名前を入力してください。");
      return;
    }
    if (!joinCode.trim()) {
      setError("部屋コードを入力してください。");
      return;
    }
    setBusy(true);
    setError(null);
    saveName(name.trim());
    const code = joinCode.trim().toUpperCase();
    const socket = getSocket();
    socket.emit("join_room", { code, name: name.trim() }, (result) => {
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      saveSession(code, result.playerId, result.token);
      router.push(`/room/${code}`);
    });
  }

  return (
    <main className="container" style={{ maxWidth: 560 }}>
      <div className="eyebrow">オンライン・シミュレータ</div>
      <h1 style={{ fontSize: 36, marginBottom: 8 }}>シャドウレイダーズ</h1>
      <p style={{ color: "var(--ink-soft)", marginBottom: 28 }}>
        部屋を作るか、合言葉（部屋コード）で参加してください。ダイス・カード・正体管理・勝利判定はすべて自動で進行します。
      </p>

      <div className="row" style={{ marginBottom: 20 }}>
        <button className={`btn ${mode === "create" ? "btn-primary" : ""}`} onClick={() => setMode("create")}>
          部屋を作る
        </button>
        <button className={`btn ${mode === "join" ? "btn-primary" : ""}`} onClick={() => setMode("join")}>
          部屋に参加する
        </button>
      </div>

      <div className="card stack">
        <div>
          <label htmlFor="name">あなたの名前</label>
          <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="例: たろう" />
        </div>

        {mode === "create" ? (
          <div>
            <label htmlFor="maxPlayers">最大人数（4〜10人）</label>
            <select id="maxPlayers" value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))}>
              {[4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n}人
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor="code">部屋コード</label>
            <input
              id="code"
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={6}
              placeholder="例: A3F9K2"
              style={{ letterSpacing: "0.15em", fontFamily: "ui-monospace, monospace" }}
            />
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        <button className="btn btn-primary" disabled={busy} onClick={mode === "create" ? handleCreate : handleJoin}>
          {busy ? "処理中…" : mode === "create" ? "部屋を作成" : "参加する"}
        </button>
      </div>
    </main>
  );
}
