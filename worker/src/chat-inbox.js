import { DurableObject } from "cloudflare:workers";

export class ChatInbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/presence" && request.method === "GET") {
      const online = this.ctx.getWebSockets().some(socket => socket.readyState === WebSocket.OPEN);
      return new Response(JSON.stringify({ ok: true, online }), {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
      });
    }
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const protocols = (request.headers.get("sec-websocket-protocol") || "").split(",").map(value => value.trim());
    if (!protocols.includes("km-chat-v1")) return new Response("Invalid WebSocket protocol", { status: 400 });
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ connectedAt: Date.now() });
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
