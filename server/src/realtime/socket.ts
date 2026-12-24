import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env.js";

let ioInstance: Server | null = null;

export interface SeatDeltaPayload {
  showId: number;
  seatIds: number[];
  status: "AVAILABLE" | "LOCKED" | "BOOKED" | "BLOCKED";
  lockExpiresAt: string | null;
}

export function initSocketServer(httpServer: HttpServer): Server {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    },
  });

  ioInstance.on("connection", (socket) => {
    socket.on("show:join", (showId: unknown) => {
      const id = Number(showId);
      if (Number.isInteger(id) && id > 0) {
        void socket.join(`show:${id}`);
      }
    });

    socket.on("show:leave", (showId: unknown) => {
      const id = Number(showId);
      if (Number.isInteger(id) && id > 0) {
        void socket.leave(`show:${id}`);
      }
    });

    socket.on("user:subscribe", (userId: unknown) => {
      const id = Number(userId);
      if (Number.isInteger(id) && id > 0) {
        void socket.join(`user:${id}`);
      }
    });

    // Friends' Live Booking Room events
    socket.on("room:join", (payload: { roomCode?: string; name?: string }) => {
      if (!payload?.roomCode) return;
      const room = `room:${payload.roomCode}`;
      void socket.join(room);
      socket.to(room).emit("room:notice", {
        text: `${payload.name || "A friend"} joined the room.`,
        at: new Date().toISOString(),
      });
    });

    socket.on("room:pick", (payload: { roomCode?: string; name?: string; seatCode?: string }) => {
      if (!payload?.roomCode || !payload?.seatCode) return;
      ioInstance?.to(`room:${payload.roomCode}`).emit("room:picked", {
        name: payload.name || "Friend",
        seatCode: payload.seatCode,
        at: new Date().toISOString(),
      });
    });

    socket.on("room:chat", (payload: { roomCode?: string; name?: string; text?: string }) => {
      if (!payload?.roomCode || !payload?.text) return;
      ioInstance?.to(`room:${payload.roomCode}`).emit("room:message", {
        name: payload.name || "Guest",
        text: String(payload.text).slice(0, 240),
        at: new Date().toISOString(),
      });
    });
  });

  return ioInstance;
}

export function emitSeatUpdate(payload: SeatDeltaPayload): void {
  if (!ioInstance) return;
  ioInstance.to(`show:${payload.showId}`).emit("seat:updated", payload);
}

export function emitWaitlistOffer(payload: {
  userId: number;
  showId: number;
  entryId: number;
  offeredUntil: string;
}): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${payload.userId}`).emit("waitlist:offered", payload);
}

export function closeSocketServer(): Promise<void> {
  return new Promise((resolve) => {
    if (!ioInstance) return resolve();
    ioInstance.close(() => {
      ioInstance = null;
      resolve();
    });
  });
}
