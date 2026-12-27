import { Router, type Response } from "express";

import { requireAuth } from "./auth.js";
import { CommerceError } from "./commerce-errors.js";

import {
  previewOrderSchema,
  placeOrderSchema,
  previewOrder,
  placeOrder,
} from "./orders.js";

import {
  trackOrder,
  cancelOrder,
  orderIdSchema,
} from "./order-lifecycle.js";

export const orderRouter = Router();

orderRouter.use(requireAuth);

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

// Preview order
orderRouter.post("/preview", async (req, res) => {
  const input = previewOrderSchema.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({
      error: "Invalid preview request",
      details: input.error.issues,
    });
  }

  return respond(res, () =>
    previewOrder(res.locals.userId, input.data)
  );
});

// Place order
orderRouter.post("/place", async (req, res) => {
  const input = placeOrderSchema.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({
      error: "A valid confirmation ID is required",
      details: input.error.issues,
    });
  }

  return respond(res, () =>
    placeOrder(res.locals.userId, input.data)
  );
});

// Track order
orderRouter.post("/track", async (req, res) => {
  const input = orderIdSchema.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({
      error: "A valid order ID is required",
    });
  }

  return respond(res, () =>
    trackOrder(res.locals.userId, input.data)
  );
});

// Cancel order
orderRouter.post("/cancel", async (req, res) => {
  const input = orderIdSchema.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({
      error: "A valid order ID is required",
    });
  }

  return respond(res, () =>
    cancelOrder(res.locals.userId, input.data)
  );
});