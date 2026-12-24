import { io, type Socket } from "socket.io-client";

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    const serverUrl = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "") || undefined;
    socketInstance = io(serverUrl, {
      path: "/socket.io",
      withCredentials: true,
      autoConnect: true,
      transports: ["websocket", "polling"],
    });
  }
  return socketInstance;
}

export interface SeatUpdateEvent {
  showId: number;
  seatIds: number[];
  status: "AVAILABLE" | "LOCKED" | "BOOKED" | "BLOCKED";
  lockExpiresAt: string | null;
}
