import { Router } from "express";

import {
  StreamableHTTPServerTransport,
} from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { requireAuth } from "./auth.js";
import { createTwiggyMcpServer } from "./mcp-server.js";

export const mcpRouter = Router();

const allowedHosts = new Set([
  "localhost",
  "127.0.0.1",
  ...(process.env.MCP_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
]);

const allowedOrigins = new Set([
  "http://localhost:4000",
  "http://127.0.0.1:4000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  ...(process.env.MCP_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

mcpRouter.use((req, res, next) => {
  const origin = req.headers.origin;

  if (
    !allowedHosts.has(req.hostname.toLowerCase()) ||
    (origin && !allowedOrigins.has(origin))
  ) {
    return res.status(403).json({
      error: "Host or origin not allowed",
    });
  }

  next();
});

mcpRouter.use(requireAuth);

mcpRouter.post("/", async (req, res) => {
  const userId: string = res.locals.userId;

  const server = createTwiggyMcpServer(userId);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on("close", () => {
    void server.close().catch(() => {});
  });

  try {
    await server.connect(transport);

    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal MCP server error",
        },
        id: null,
      });
    } else {
      res.end();
    }
  }
});

mcpRouter.all("/", (_req, res) => {
  res.set("Allow", "POST");

  return res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "Method not supported by stateless MCP transport",
    },
    id: null,
  });
});