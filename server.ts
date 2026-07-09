import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/types";
import { registerSocketHandlers, type SocketData } from "@/server/socketHandlers";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 3000);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
    path: "/socket.io",
  });

  registerSocketHandlers(io);

  httpServer.listen(port, () => {
    console.log(`> シャドウレイダーズ・シミュレータ起動: http://${hostname}:${port} (${dev ? "dev" : "production"})`);
  });
});
