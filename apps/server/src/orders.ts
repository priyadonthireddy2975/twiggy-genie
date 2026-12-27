import { z } from "zod";
import { createHash } from "node:crypto";

import type { Prisma } from "./generated/prisma/client.js";
import { CommerceError } from "./commerce-errors.js";

import {
  commerceTransaction,
  loadCart,
  assertCartOrderable,
} from "./cart.js";

export const previewOrderSchema = z.object({
  confirmation_id: z.string().uuid().optional(),
  confirm_extra: z.boolean().optional(),
}).strict();

export const placeOrderSchema = z.object({
  confirmation_id: z.string().uuid(),
}).strict();

type PreviewInput = z.infer<typeof previewOrderSchema>;

type PlaceInput = z.infer<typeof placeOrderSchema>;

type CartContext = Awaited<ReturnType<typeof loadCart>>;

function snapshotHash(context: CartContext) {
  const { user, cart } = context;

  const snapshot = {
    userId: user.id,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: [...user.allergens].sort(),
    budget: user.budget,
    cartId: cart.id,
    version: cart.version,
    restaurantId: cart.restaurantId,
    maxTotal: cart.maxTotal,
    maxEtaMinutes: cart.maxEtaMinutes,
    extraAllergens: [...cart.extraAllergens].sort(),
    items: cart.items.map((item) => ({
      dishId: item.dishId,
      quantity: item.quantity,
      price: item.dish.price,
      vegType: item.dish.vegType,
      jainFriendly: item.dish.jainFriendly,
      allergens: [...item.dish.allergens].sort(),
      prepMinutes: item.dish.prepMinutes,
    })),
  };

  return createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex");
}

async function findValidConfirmation(
  tx: Prisma.TransactionClient,
  userId: string,
  confirmationId: string
) {
  const confirmation = await tx.orderConfirmation.findFirst({
    where: {
      id: confirmationId,
      userId,
    },
  });

  if (!confirmation) {
    throw new CommerceError(
      "INVALID_CONFIRMATION",
      "Invalid confirmation ID",
      403
    );
  }

  if (confirmation.usedAt) {
    throw new CommerceError(
      "CONFIRMATION_USED",
      "This confirmation has already been used",
      409
    );
  }

  if (confirmation.expiresAt.getTime() <= Date.now()) {
    throw new CommerceError(
      "CONFIRMATION_EXPIRED",
      "Confirmation expired. Preview your cart again",
      409
    );
  }

  return confirmation;
}

export async function previewOrder(
  userId: string,
  input: PreviewInput = {}
) {
  return commerceTransaction(async (tx) => {
    const context = await loadCart(tx, userId);
    const summary = assertCartOrderable(context);
    const hash = snapshotHash(context);

    if (input.confirm_extra || input.confirmation_id) {
      if (!input.confirm_extra || !input.confirmation_id) {
        throw new CommerceError(
          "INVALID_EXTRA_CONFIRMATION",
          "Both confirmation_id and confirm_extra are required"
        );
      }

      const existing = await findValidConfirmation(
        tx,
        userId,
        input.confirmation_id
      );

      if (
        existing.cartId !== context.cart.id ||
        existing.cartVersion !== context.cart.version ||
        existing.snapshotHash !== hash
      ) {
        throw new CommerceError(
          "CART_CHANGED",
          "Your cart has changed. Preview it again",
          409
        );
      }

      if (!existing.requiresExtraConfirmation) {
        throw new CommerceError(
          "EXTRA_CONFIRMATION_NOT_REQUIRED",
          "Additional confirmation is not required"
        );
      }

      await tx.orderConfirmation.update({
        where: { id: existing.id },
        data: { extraConfirmedAt: new Date() },
      });

      return {
        confirmation_id: existing.id,
        expires_at: existing.expiresAt.toISOString(),
        requires_extra_confirmation: true,
        extra_confirmed: true,
        cart: summary,
      };
    }

    const confirmation = await tx.orderConfirmation.create({
      data: {
        userId,
        cartId: context.cart.id,
        cartVersion: context.cart.version,
        snapshotHash: hash,
        total: summary.total,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        requiresExtraConfirmation:
          summary.requires_extra_confirmation,
      },
    });

    return {
      confirmation_id: confirmation.id,
      expires_at: confirmation.expiresAt.toISOString(),
      requires_extra_confirmation:
        confirmation.requiresExtraConfirmation,
      extra_confirmed: false,
      cart: summary,
      message: "Review your cart and confirm before ordering",
    };
  });
}

export async function placeOrder(
  userId: string,
  input: PlaceInput
) {
  return commerceTransaction(async (tx) => {
    const confirmation = await findValidConfirmation(
      tx,
      userId,
      input.confirmation_id
    );

    const context = await loadCart(tx, userId);
    const { user, cart } = context;

    if (
      confirmation.cartId !== cart.id ||
      confirmation.cartVersion !== cart.version ||
      confirmation.snapshotHash !== snapshotHash(context)
    ) {
      throw new CommerceError(
        "CART_CHANGED",
        "Your cart has changed. Preview it again",
        409
      );
    }

    const summary = assertCartOrderable(context);

    if (confirmation.total !== summary.total) {
      throw new CommerceError(
        "TOTAL_CHANGED",
        "Order total changed. Preview again",
        409
      );
    }

    if (
      summary.requires_extra_confirmation &&
      !confirmation.extraConfirmedAt
    ) {
      throw new CommerceError(
        "EXTRA_CONFIRMATION_REQUIRED",
        "Additional confirmation is required for this order",
        409
      );
    }

    const now = new Date();

    const consumed = await tx.orderConfirmation.updateMany({
      where: {
        id: confirmation.id,
        userId,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        usedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new CommerceError(
        "INVALID_CONFIRMATION",
        "Confirmation is expired or already used",
        409
      );
    }

    const order = await tx.order.create({
      data: {
        userId,
        restaurantId: cart.restaurantId!,
        confirmationId: confirmation.id,
        status: "PLACED",
        total: summary.total,
        etaMinutes: summary.eta_minutes!,
        address: user.address,
        city: user.city,
        lat: user.lat,
        lng: user.lng,
        placedAt: now,
        items: {
          create: cart.items.map((item) => ({
            dishId: item.dishId,
            dishName: item.dish.name,
            quantity: item.quantity,
            unitPrice: item.dish.price,
            vegType: item.dish.vegType,
            allergens: item.dish.allergens,
          })),
        },
      },
    });

    await tx.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    await tx.cart.update({
      where: { id: cart.id },
      data: {
        restaurantId: null,
        version: { increment: 1 },
        maxTotal: null,
        maxEtaMinutes: null,
        extraAllergens: [],
      },
    });

    return {
      order_id: order.id,
      status: order.status,
      total: order.total,
      eta_minutes: order.etaMinutes,
      placed_at: order.placedAt.toISOString(),
      message: "Order placed successfully",
    };
  });
}