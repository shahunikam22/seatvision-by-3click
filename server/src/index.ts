import http from "node:http";
import { createApp } from "./app.js";
import { closePool } from "./config/db.js";
import { env } from "./config/env.js";
import {
  startLockExpirySweeper,
  stopLockExpirySweeper,
} from "./modules/seats/seatLock.service.js";
import { closeSocketServer, initSocketServer } from "./realtime/socket.js";

const app = createApp();
const httpServer = http.createServer(app);
initSocketServer(httpServer);
startLockExpirySweeper(15_000);

httpServer.listen(env.PORT, () => {
  console.log(
    `[SeatVision by 3click] API + Socket.IO listening on http://localhost:${env.PORT}/api/v1/health`,
  );
});

async function shutdown(signal: string) {
  console.log(`[SeatVision by 3click] Received ${signal}, shutting down...`);
  stopLockExpirySweeper();
  await closeSocketServer();
  httpServer.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
