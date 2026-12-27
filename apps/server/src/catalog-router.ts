import { Router } from "express";

import { requireAuth } from "./auth.js";
import {
  searchRestaurantsSchema,
  getMenuSchema,
  searchRestaurants,
  getMenu,
} from "./catalog.js";
import { CommerceError } from "./commerce-errors.js";

export const catalogRouter = Router();

catalogRouter.use(requireAuth);

catalogRouter.post("/search", async (req, res) => {
  const result = searchRestaurantsSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid search filters",
      details: result.error.issues,
    });
  }

  try {
    return res.json(
      await searchRestaurants(
        res.locals.userId,
        result.data
      )
    );
  } catch (error) {
    if (error instanceof CommerceError) {
      return res.status(error.status).json({
        code: error.code,
        error: error.message,
      });
    }

    throw error;
  }
});

catalogRouter.post("/menu", async (req, res) => {
  const result = getMenuSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: "Invalid menu request",
      details: result.error.issues,
    });
  }

  try {
    return res.json(
      await getMenu(res.locals.userId, result.data)
    );
  } catch (error) {
    if (error instanceof CommerceError) {
      return res.status(error.status).json({
        code: error.code,
        error: error.message,
      });
    }

    throw error;
  }
});