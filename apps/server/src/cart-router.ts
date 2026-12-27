import { Router, type Response } from "express";

import { requireAuth } from "./auth.js";
import { CommerceError } from "./commerce-errors.js";

import {
  addToCartSchema,
  updateCartSchema,
  addToCart,
  viewCart,
  updateCart,
  clearCart,
} from "./cart.js";

export const cartRouter = Router();

cartRouter.use(requireAuth);

async function respond(
  res: Response,
  operation: () => Promise<unknown>
) {
  try {
    return res.json(await operation());
  } catch (error) {
    if (error instanceof CommerceError) {
      return res.status(error.status).json({
        code: error.code,
        error: error.message,
      });
    }

    throw error;
  }
}

cartRouter.get("/", async (_req, res) => {
  return respond(res, () => viewCart(res.locals.userId));
});

cartRouter.post("/add", async (req, res) => {
  const input = addToCartSchema.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({
      error: "Invalid cart request",
      details: input.error.issues,
    });
  }

  return respond(res, () =>
    addToCart(res.locals.userId, input.data)
  );
});

cartRouter.patch("/", async (req, res) => {
  const input = updateCartSchema.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({
      error: "Invalid cart update",
      details: input.error.issues,
    });
  }

  return respond(res, () =>
    updateCart(res.locals.userId, input.data)
  );
});

cartRouter.delete("/", async (_req, res) => {
  return respond(res, () => clearCart(res.locals.userId));
});