import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";

import { prisma } from "./db.js";
import { createToken } from "./auth.js";
import {
  profileShape,
  cityCoordinates,
  publicUserSelect,
} from "./profile-schema.js";

export const authRouter = Router();

authRouter.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).refine(
    (p) => Buffer.byteLength(p, "utf8") <= 72,
    "Password must not exceed 72 bytes"
  ),
  ...profileShape,
}).refine(
  (data) => (data.lat === undefined) === (data.lng === undefined),
  "Provide both latitude and longitude, or neither"
);

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(72),
});

const dummyHash = bcrypt.hashSync("dummy-password", 12);

authRouter.post("/register", async (req, res) => {
  const result = registerSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid registration details",
      details: result.error.issues,
    });
  }

  const data = result.data;
  const coordinates = cityCoordinates[data.city];

  const passwordHash = await bcrypt.hash(data.password, 12);

  try {
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        city: data.city,
        address: data.address,
        diet: data.diet,
        allergens: [...new Set(data.allergens)],
        budget: data.budget,
        lat: data.lat ?? coordinates.lat,
        lng: data.lng ?? coordinates.lng,
        cart: { create: {} },
      },
      select: publicUserSelect,
    });

    return res.status(201).json({
      token: createToken(user.id),
      user,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        error: "Email already registered",
      });
    }

    throw error;
  }
});

authRouter.post("/login", async (req, res) => {
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid login details",
    });
  }

  const { email, password } = result.data;

  const account = await prisma.user.findUnique({
    where: { email },
  });

  const valid = await bcrypt.compare(
    password,
    account?.passwordHash ?? dummyHash
  );

  if (!account || !account.passwordHash || !valid) {
    return res.status(401).json({
      error: "Invalid email or password",
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: account.id },
    select: publicUserSelect,
  });

  return res.json({
    token: createToken(account.id),
    user,
  });
});