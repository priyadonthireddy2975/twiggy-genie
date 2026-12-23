import "dotenv/config";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { prisma } from "./db.js";

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 32) {
  throw new Error("A strong JWT_SECRET is required");
}

export function createToken(userId: string): string {
  return jwt.sign({}, secret!, {
    algorithm: "HS256",
    subject: userId,
    issuer: "twiggy-genie",
    audience: "twiggy-api",
    expiresIn: "24h",
  });
}

export function verifyBearerToken(
  authorization?: string
): string {
  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Bearer token required");
  }

  const token = authorization.slice(7).trim();

  const payload = jwt.verify(token, secret!, {
    algorithms: ["HS256"],
    issuer: "twiggy-genie",
    audience: "twiggy-api",
  });

  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string"
  ) {
    throw new Error("Invalid token");
  }

  return payload.sub;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  let userId: string;

  try {
    userId = verifyBearerToken(req.headers.authorization);
  } catch {
    return res.status(401).json({
      error: "Unauthorized or expired token",
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!user) {
    return res.status(401).json({
      error: "User not found",
    });
  }

  res.locals.userId = user.id;

  next();
}