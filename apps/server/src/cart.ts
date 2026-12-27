import { z } from "zod";

import { prisma } from "./db.js";
import type { Prisma } from "./generated/prisma/client.js";
import { CommerceError } from "./commerce-errors.js";
import {
  checkDishSafety,
  normalizeAllergens,
} from "./guardrails.js";
import { deliveryEtaMinutes } from "./eta.js";

export const addToCartSchema = z.object({
  dish_id: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(50).default(1),
  max_total: z.number().int().positive().max(100000).optional(),
  max_eta_minutes: z.number().int().positive().optional(),
  exclude_allergens: z.array(z.string()).max(15).optional(),
}).strict();

export const updateCartSchema = z.object({
  dish_id: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(0).max(50),
}).strict();

type AddInput = z.infer<typeof addToCartSchema>;
type UpdateInput = z.infer<typeof updateCartSchema>;

export async function commerceTransaction<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  try {
    return await prisma.$transaction(operation, {
      isolationLevel: "Serializable",
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      throw new CommerceError(
        "CONCURRENT_UPDATE",
        "Cart changed concurrently. Please retry.",
        409
      );
    }

    throw error;
  }
}

export async function loadCart(
  tx: Prisma.TransactionClient,
  userId: string
) {
  const user = await tx.user.findUnique({
    where: { id: userId },
  });

  const cart = await tx.cart.findUnique({
    where: { userId },
    include: {
      restaurant: {
        select: {
          id: true,
          name: true,
          city: true,
          lat: true,
          lng: true,
          isOpen: true,
        },
      },
      items: {
        include: { dish: true },
        orderBy: { dishId: "asc" },
      },
    },
  });

  if (!user || !cart) {
    throw new CommerceError(
      "CART_NOT_FOUND",
      "User cart not found",
      404
    );
  }

  return { user, cart };
}

type CartContext = Awaited<ReturnType<typeof loadCart>>;

export function summarizeCart({ user, cart }: CartContext) {
  const items = cart.items.map(({ dish, quantity }) => ({
    dish_id: dish.id,
    name: dish.name,
    quantity,
    unit_price: dish.price,
    line_total: dish.price * quantity,
    veg_type: dish.vegType,
    allergens: dish.allergens,
    spice_level: dish.spiceLevel,
  }));

  const total = items.reduce(
    (sum, item) => sum + item.line_total,
    0
  );

  const eta = cart.restaurant && cart.items.length
    ? deliveryEtaMinutes(
        Math.max(
          ...cart.items.map((item) => item.dish.prepMinutes)
        ),
        cart.restaurant,
        user
      )
    : null;

  return {
    cart_id: cart.id,
    version: cart.version,
    restaurant: cart.restaurant
      ? {
          id: cart.restaurant.id,
          name: cart.restaurant.name,
          is_open: cart.restaurant.isOpen,
        }
      : null,
    items,
    total,
    eta_minutes: eta,
    budget: user.budget,
    max_total: cart.maxTotal ?? user.budget,
    max_eta_minutes: cart.maxEtaMinutes,
    requires_extra_confirmation:
      total > 2000 || total > user.budget,
  };
}

export function assertCartOrderable(context: CartContext) {
  const { user, cart } = context;

  if (!cart.items.length || !cart.restaurant) {
    throw new CommerceError(
      "EMPTY_CART",
      "Your cart is empty"
    );
  }

  if (!cart.restaurant.isOpen) {
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      "This restaurant is currently closed"
    );
  }

  if (cart.restaurant.city !== user.city) {
    throw new CommerceError(
      "CITY_MISMATCH",
      "Restaurant does not serve your delivery city"
    );
  }

  for (const item of cart.items) {
    if (item.dish.restaurantId !== cart.restaurantId) {
      throw new CommerceError(
        "RESTAURANT_MISMATCH",
        "All items must belong to the same restaurant"
      );
    }

    const safety = checkDishSafety(
      item.dish,
      user.diet,
      user.allergens,
      cart.extraAllergens
    );

    if (!safety.dietOk) {
      throw new CommerceError(
        "DIET_VIOLATION",
        `${item.dish.name} conflicts with your diet`
      );
    }

    if (safety.blockedAllergens.length) {
      throw new CommerceError(
        "ALLERGEN_VIOLATION",
        `${item.dish.name} contains restricted allergens: ${
          safety.blockedAllergens.join(", ")
        }`
      );
    }
  }

  const summary = summarizeCart(context);

  if (summary.total > summary.max_total) {
    throw new CommerceError(
      "BUDGET_EXCEEDED",
      `Cart total ₹${summary.total} exceeds the budget of ₹${summary.max_total}`
    );
  }

  if (
    cart.maxEtaMinutes !== null &&
    summary.eta_minutes !== null &&
    summary.eta_minutes > cart.maxEtaMinutes
  ) {
    throw new CommerceError(
      "ETA_EXCEEDED",
      "Estimated delivery exceeds the requested limit"
    );
  }

  return summary;
}

function tightenLimit(
  existing: number | null,
  requested?: number
): number | null {
  if (existing === null) return requested ?? null;
  if (requested === undefined) return existing;

  return Math.min(existing, requested);
}

export async function viewCart(userId: string) {
  return commerceTransaction(async (tx) => {
    return summarizeCart(await loadCart(tx, userId));
  });
}

export async function addToCart(
  userId: string,
  input: AddInput
) {
  return commerceTransaction(async (tx) => {
    const { cart } = await loadCart(tx, userId);

    const dish = await tx.dish.findUnique({
      where: { id: input.dish_id },
    });

    if (!dish) {
      throw new CommerceError(
        "DISH_NOT_FOUND",
        "Dish not found",
        404
      );
    }

    if (
      cart.items.length > 0 &&
      cart.restaurantId !== dish.restaurantId
    ) {
      throw new CommerceError(
        "RESTAURANT_MISMATCH",
        "Clear your cart before switching restaurants"
      );
    }

    const existing = cart.items.find(
      (item) => item.dishId === dish.id
    );

    const quantity =
      (existing?.quantity ?? 0) + input.quantity;

    if (quantity > 50) {
      throw new CommerceError(
        "QUANTITY_LIMIT",
        "Maximum quantity per dish is 50"
      );
    }

    await tx.cartItem.upsert({
      where: {
        cartId_dishId: {
          cartId: cart.id,
          dishId: dish.id,
        },
      },
      create: {
        cartId: cart.id,
        dishId: dish.id,
        quantity,
      },
      update: { quantity },
    });

    await tx.cart.update({
      where: { id: cart.id },
      data: {
        restaurantId: dish.restaurantId,
        version: { increment: 1 },
        maxTotal: tightenLimit(
          cart.maxTotal,
          input.max_total
        ),
        maxEtaMinutes: tightenLimit(
          cart.maxEtaMinutes,
          input.max_eta_minutes
        ),
        extraAllergens: normalizeAllergens([
          ...cart.extraAllergens,
          ...(input.exclude_allergens ?? []),
        ]),
      },
    });

    return assertCartOrderable(
      await loadCart(tx, userId)
    );
  });
}

export async function updateCart(
  userId: string,
  input: UpdateInput
) {
  return commerceTransaction(async (tx) => {
    const { cart } = await loadCart(tx, userId);

    const item = cart.items.find(
      (entry) => entry.dishId === input.dish_id
    );

    if (!item) {
      throw new CommerceError(
        "ITEM_NOT_FOUND",
        "Dish is not in your cart",
        404
      );
    }

    const key = {
      cartId_dishId: {
        cartId: cart.id,
        dishId: input.dish_id,
      },
    };

    if (input.quantity === 0) {
      await tx.cartItem.delete({ where: key });
    } else {
      await tx.cartItem.update({
        where: key,
        data: { quantity: input.quantity },
      });
    }

    const empty =
      cart.items.length === 1 && input.quantity === 0;

    await tx.cart.update({
      where: { id: cart.id },
      data: {
        version: { increment: 1 },
        ...(empty
          ? {
              restaurantId: null,
              maxTotal: null,
              maxEtaMinutes: null,
              extraAllergens: [],
            }
          : {}),
      },
    });

    const updated = await loadCart(tx, userId);

    if (input.quantity > item.quantity) {
      return assertCartOrderable(updated);
    }

    return summarizeCart(updated);
  });
}

export async function clearCart(userId: string) {
  return commerceTransaction(async (tx) => {
    const { cart } = await loadCart(tx, userId);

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

    return summarizeCart(await loadCart(tx, userId));
  });
}