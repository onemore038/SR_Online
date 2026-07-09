"use client";

import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/types";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AppSocket | null = null;

export function getSocket(): AppSocket {
  if (!socket) {
    socket = io({ path: "/socket.io", autoConnect: true });
  }
  return socket;
}

export function tokenKey(code: string) {
  return `shadow-raiders:token:${code}`;
}

export function saveSession(code: string, playerId: string, token: string) {
  localStorage.setItem(tokenKey(code), JSON.stringify({ playerId, token }));
}

export function loadSession(code: string): { playerId: string; token: string } | null {
  const raw = localStorage.getItem(tokenKey(code));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function savedName(): string {
  return localStorage.getItem("shadow-raiders:name") ?? "";
}

export function saveName(name: string) {
  localStorage.setItem("shadow-raiders:name", name);
}
