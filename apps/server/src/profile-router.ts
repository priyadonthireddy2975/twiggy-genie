import { Router } from "express";
import { z } from "zod";

import { prisma } from "./db.js";
import { requireAuth } from "./auth.js";
import {
  citySchema,
  dietSchema,
  allergenSchema,
  cityCoordinates,
  publicUserSelect,
} from "./profile-schema.js";

export const profileRouter = Router();

profileRouter.use(requireAuth);

const updateProfileSchema = z.object({
  city: citySchema.optional(),
  address: z.string().trim().min(5).max(300).optional(),
  diet: dietSchema.optional(),
  allergens: z.array(allergenSchema).max(7).optional(),
  budget: z.number().int().positive().max(100000).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  "At least one profile field is required"
).refine(
  (data) => (data.lat === undefined) === (data.lng === undefined),
  "Provide both latitude and longitude"
);

profileRouter.get("/", async (_req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: res.locals.userId },
    select: publicUserSelect,
  });

  return res.json({ user });
});

profileRouter.patch("/", async (req, res) => {
  const result = updateProfileSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid profile details",
      details: result.error.issues,
    });
  }

  const userId: string = res.locals.userId;
  const input = result.data;

  try {
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: userId },
      });

      if (!existing) return null;

      const city = citySchema.parse(input.city ?? existing.city);

      const locationChanged =
        city !== existing.city ||
        (input.address !== undefined &&
          input.address !== existing.address);

      const coordinates = locationChanged
        ? cityCoordinates[city]
        : { lat: existing.lat, lng: existing.lng };

      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          city,
          address: input.address,
          diet: input.diet,
          allergens: input.allergens
            ? [...new Set(input.allergens)]
            : undefined,
          budget: input.budget,
          lat: input.lat ?? coordinates.lat,
          lng: input.lng ?? coordinates.lng,
        },
        select: publicUserSelect,
      });

      const cart = await tx.cart.upsert({
        where: { userId },
        create: { userId },
        update: {
          version: { increment: 1 },
          restaurantId: null,
          maxTotal: null,
          maxEtaMinutes: null,
          extraAllergens: [],
        },
      });

      await tx.cartItem.deleteMany({
        where: { cartId: cart.id },
      });

      return updated;
    }, {
      isolationLevel: "Serializable",
    });

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.json({
      user,
      cartReset: true,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return res.status(409).json({
        error: "Concurrent update. Please retry.",
      });
    }

    throw error;
  }
});