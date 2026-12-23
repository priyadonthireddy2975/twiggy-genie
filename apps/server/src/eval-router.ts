import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";

import { prisma } from "./db.js";
import { createToken } from "./auth.js";

import {
  citySchema,
  dietSchema,
  allergenSchema,
  cityCoordinates,
} from "./profile-schema.js";

export const evalRouter = Router();

evalRouter.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

const evalProfileSchema = z.object({
  diet: dietSchema,
  allergens: z.array(allergenSchema).max(7).default([]),
  city: citySchema,
  budget: z.number().int().positive().max(100000).default(500),
}).strict();

evalRouter.post("/token", async (req, res) => {
  const result = evalProfileSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid evaluation profile",
      details: result.error.issues,
    });
  }

  const profile = result.data;
  const coordinates = cityCoordinates[profile.city];

  const user = await prisma.user.create({
    data: {
      name: "Evaluation User",
      email: `eval-${randomUUID()}@example.invalid`,
      passwordHash: null,
      city: profile.city,
      address: `Evaluation delivery address, ${profile.city}`,
      lat: coordinates.lat,
      lng: coordinates.lng,
      diet: profile.diet,
      allergens: [...new Set(profile.allergens)],
      budget: profile.budget,
      isEval: true,
      cart: {
        create: {},
      },
    },
    select: {
      id: true,
    },
  });

  return res.json({
    token: createToken(user.id),
  });
});