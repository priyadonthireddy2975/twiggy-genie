import express from "express";
import helmet from "helmet";

import { prisma } from "./db.js";
import { authRouter } from "./auth-router.js";
import { profileRouter } from "./profile-router.js";
import { evalRouter } from "./eval-router.js";
import { catalogRouter } from "./catalog-router.js";
import { cartRouter } from "./cart-router.js";
import { orderRouter } from "./order-router.js";
import { mcpRouter } from "./mcp-router.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "32kb" }));

app.use("/api/auth", authRouter);
app.use("/api/profile", profileRouter);
app.use("/api/eval", evalRouter);
app.use("/api/restaurants", catalogRouter);
app.use("/api/cart", cartRouter);
app.use("/api/orders", orderRouter);
app.use("/mcp", mcpRouter);

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      status: "ok",
      service: "Twiggy Commerce API",
      database: "connected",
    });
  } catch {
    res.status(503).json({
      status: "error",
      database: "unavailable",
    });
  }
});