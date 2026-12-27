import { z } from "zod";

import { prisma } from "./db.js";
import type { OrderStatus } from "./generated/prisma/enums.js";
import { CommerceError } from "./commerce-errors.js";
import { commerceTransaction } from "./cart.js";

export const orderIdSchema = z.object({
  order_id: z.string().uuid(),
}).strict();

type OrderInput = z.infer<typeof orderIdSchema>;

const rank: Record<OrderStatus, number> = {
  PLACED: 0,
  ACCEPTED: 1,
  PREPARING: 2,
  OUT_FOR_DELIVERY: 3,
  DELIVERED: 4,
  CANCELLED: 5,
};

export function calculateOrderStatus(
  current: OrderStatus,
  placedAt: Date,
  now = new Date()
): OrderStatus {
  if (current === "CANCELLED" || current === "DELIVERED") {
    return current;
  }

  const elapsed =
    (now.getTime() - placedAt.getTime()) / 1000;

  let next: OrderStatus = "PLACED";

  if (elapsed >= 90) {
    next = "DELIVERED";
  } else if (elapsed >= 55) {
    next = "OUT_FOR_DELIVERY";
  } else if (elapsed >= 25) {
    next = "PREPARING";
  } else if (elapsed >= 10) {
    next = "ACCEPTED";
  }

  return rank[next] > rank[current] ? next : current;
}

export async function trackOrder(
  userId: string,
  input: OrderInput
) {
  return commerceTransaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        id: input.order_id,
        userId,
      },
      include: {
        items: true,
        restaurant: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!order) {
      throw new CommerceError(
        "ORDER_NOT_FOUND",
        "Order not found",
        404
      );
    }

    const status = calculateOrderStatus(
      order.status,
      order.placedAt
    );

    if (status !== order.status) {
      await tx.order.update({
        where: { id: order.id },
        data: { status },
      });
    }

    return {
      order_id: order.id,
      status,
      restaurant: order.restaurant,
      total: order.total,
      eta_minutes: order.etaMinutes,
      placed_at: order.placedAt.toISOString(),
      can_cancel:
        status === "PLACED" || status === "ACCEPTED",
      simulated: true,
      items: order.items.map((item) => ({
        dish_id: item.dishId,
        name: item.dishName,
        quantity: item.quantity,
        unit_price: item.unitPrice,
      })),
    };
  });
}

export async function cancelOrder(
  userId: string,
  input: OrderInput
) {
  return commerceTransaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        id: input.order_id,
        userId,
      },
    });

    if (!order) {
      throw new CommerceError(
        "ORDER_NOT_FOUND",
        "Order not found",
        404
      );
    }

    const status = calculateOrderStatus(
      order.status,
      order.placedAt
    );

    if (status === "CANCELLED") {
      return {
        order_id: order.id,
        status: "CANCELLED",
        message: "Order was already cancelled",
      };
    }

    if (status !== "PLACED" && status !== "ACCEPTED") {
      throw new CommerceError(
        "CANCELLATION_NOT_ALLOWED",
        "Order cannot be cancelled after preparation begins",
        409
      );
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    });

    return {
      order_id: order.id,
      status: "CANCELLED",
      message: "Order cancelled successfully",
    };
  });
}

export function startOrderSimulator() {
  let running = false;

  const tick = async () => {
    if (running) return;

    running = true;

    try {
      const now = Date.now();

      await prisma.$transaction([
        prisma.order.updateMany({
          where: {
            status: {
              in: [
                "PLACED",
                "ACCEPTED",
                "PREPARING",
                "OUT_FOR_DELIVERY",
              ],
            },
            placedAt: {
              lte: new Date(now - 90000),
            },
          },
          data: { status: "DELIVERED" },
        }),

        prisma.order.updateMany({
          where: {
            status: {
              in: ["PLACED", "ACCEPTED", "PREPARING"],
            },
            placedAt: {
              lte: new Date(now - 55000),
            },
          },
          data: { status: "OUT_FOR_DELIVERY" },
        }),

        prisma.order.updateMany({
          where: {
            status: {
              in: ["PLACED", "ACCEPTED"],
            },
            placedAt: {
              lte: new Date(now - 25000),
            },
          },
          data: { status: "PREPARING" },
        }),

        prisma.order.updateMany({
          where: {
            status: "PLACED",
            placedAt: {
              lte: new Date(now - 10000),
            },
          },
          data: { status: "ACCEPTED" },
        }),
      ]);
    } catch {
      console.error("Order simulator update failed");
    } finally {
      running = false;
    }
  };

  void tick();

  const timer = setInterval(tick, 5000);
  timer.unref();

  console.log("Order lifecycle simulator started");
}