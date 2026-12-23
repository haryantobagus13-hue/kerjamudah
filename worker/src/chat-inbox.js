import { DurableObject } from "cloudflare:workers";

export class ChatInbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
  }

  async fetch(request) {
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const userId = request.headers.get("x-km-user-id");
    if (!userId) return new Response("Unauthorized", { status: 401 });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId, connectedAt: Date.now() });
    server.send(JSON.stringify({ type: "ready", connected: true }));

    const headers = new Headers({ "Sec-WebSocket-Protocol": "km-chat-v1" });
    const origin = request.headers.get("origin");
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    return new Response(null, { status: 101, webSocket: client, headers });
  }

  async broadcast(event) {
    const payload = JSON.stringify(event);
    let delivered = 0;
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      try {
        socket.send(payload);
        delivered += 1;
      } catch (error) {
        console.error(JSON.stringify({ message: "chat realtime delivery failed", error: error?.message || "unknown" }));
      }
    }
    return { delivered };
  }

  async webSocketMessage(socket, message) {
    if (message === "ping") {
      try { socket.send("pong"); } catch {}
    }
  }

  async webSocketClose(socket, code, reason) {
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) socket.close(code, reason);
      else socket.close();
    } catch {}
  }

  async webSocketError(socket, error) {
    console.error(JSON.stringify({ message: "chat realtime socket error", error: error?.message || "unknown" }));
  }
}
