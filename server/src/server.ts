import mongoose from "mongoose";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";

async function startServer(): Promise<void> {
  await connectDB();

  const server = app.listen(env.PORT, () => {
    console.log(`[server] Listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 35_000;
  server.keepAliveTimeout = 5_000;

  let isShuttingDown = false;
  const shutdown = (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[server] Received ${signal}. Shutting down gracefully...`);
    const forceShutdownTimer = setTimeout(() => {
      console.error("[server] Graceful shutdown timed out; closing remaining connections.");
      server.closeAllConnections();
      void mongoose.disconnect().finally(() => process.exit(1));
    }, 10_000);
    forceShutdownTimer.unref();
    server.close((error) => {
      clearTimeout(forceShutdownTimer);
      if (error) console.error("[server] HTTP server shutdown failed:", error.message);
      void mongoose.disconnect().finally(() => process.exit(error ? 1 : 0));
    });
    server.closeIdleConnections();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error("[server] Failed to start", error instanceof Error ? error.name : "UnknownError");
  process.exit(1);
});
