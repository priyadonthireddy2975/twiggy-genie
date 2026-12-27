import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import { CommerceError } from "./commerce-errors.js";

import {
  searchRestaurants,
  searchRestaurantsSchema,
  getMenu,
  getMenuSchema,
} from "./catalog.js";

import {
  addToCart,
  addToCartSchema,
  viewCart,
  updateCart,
  updateCartSchema,
  clearCart,
} from "./cart.js";

import {
  previewOrder,
  previewOrderSchema,
  placeOrder,
  placeOrderSchema,
} from "./orders.js";

import {
  trackOrder,
  cancelOrder,
  orderIdSchema,
} from "./order-lifecycle.js";

import {
  searchOutputSchema,
  menuOutputSchema,
  cartOutputSchema,
  previewOutputSchema,
  placeOutputSchema,
  trackOutputSchema,
  cancelOutputSchema,
} from "./mcp-schemas.js";

async function executeTool(
  operation: () => Promise<Record<string, unknown>>
): Promise<CallToolResult> {
  try {
    const result = await operation();

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result),
        },
      ],
      structuredContent: result,
    };
  } catch (error) {
    const result = error instanceof CommerceError
      ? {
          code: error.code,
          error: error.message,
        }
      : {
          code: "TOOL_ERROR",
          error: "Unable to complete the requested operation",
        };

    return {
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify(result),
        },
      ],
    };
  }
}

export function createTwiggyMcpServer(userId: string) {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search open restaurants and dishes in the authenticated user's city. Respects their dietary restrictions, allergens, budget, spice preferences and delivery ETA.",
      inputSchema: searchRestaurantsSchema.shape,
      outputSchema: searchOutputSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (args) => executeTool(() =>
      searchRestaurants(
        userId,
        searchRestaurantsSchema.parse(args)
      )
    )
  );

  server.registerTool(
    "get_menu",
    {
      description:
        "Retrieve the compatible menu of a restaurant using its original restaurant ID. Returns prices, allergens, diet information and delivery estimates.",
      inputSchema: getMenuSchema.shape,
      outputSchema: menuOutputSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (args) => executeTool(() =>
      getMenu(userId, getMenuSchema.parse(args))
    )
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish to the authenticated user's cart. Supply max_total only when the user has explicitly specified an order budget. Enforces diet, allergen, budget, restaurant availability and ETA constraints.",
      inputSchema: addToCartSchema.shape,
      outputSchema: cartOutputSchema.shape,
    },
    async (args) => executeTool(() =>
      addToCart(userId, addToCartSchema.parse(args))
    )
  );

  server.registerTool(
    "view_cart",
    {
      description:
        "View the authenticated user's current cart, item quantities, prices, total and estimated delivery time.",
      inputSchema: {},
      outputSchema: cartOutputSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async () => executeTool(() => viewCart(userId))
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Validate the cart and generate a single-use confirmation ID valid for five minutes. Show the preview to the user before placing an order. For an additional confirmation, provide the existing confirmation ID and confirm_extra=true only after explicit user approval.",
      inputSchema: previewOrderSchema.shape,
      outputSchema: previewOutputSchema.shape,
    },
    async (args) => executeTool(() =>
      previewOrder(userId, previewOrderSchema.parse(args))
    )
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place an order using a valid confirmation ID from preview_order. Call this only after explicit user approval and any required additional confirmation.",
      inputSchema: placeOrderSchema.shape,
      outputSchema: placeOutputSchema.shape,
    },
    async (args) => executeTool(() =>
      placeOrder(userId, placeOrderSchema.parse(args))
    )
  );

  server.registerTool(
    "track_order",
    {
      description:
        "Track an order belonging to the authenticated user and retrieve its simulated delivery status.",
      inputSchema: orderIdSchema.shape,
      outputSchema: trackOutputSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (args) => executeTool(() =>
      trackOrder(userId, orderIdSchema.parse(args))
    )
  );

  server.registerTool(
    "cancel_order",
    {
      description:
        "Cancel an order belonging to the authenticated user before food preparation begins.",
      inputSchema: orderIdSchema.shape,
      outputSchema: cancelOutputSchema.shape,
    },
    async (args) => executeTool(() =>
      cancelOrder(userId, orderIdSchema.parse(args))
    )
  );

  server.registerTool(
    "update_cart",
    {
      description:
        "Set the quantity of an existing cart item. Use quantity zero to remove the item. All cart constraints remain enforced.",
      inputSchema: updateCartSchema.shape,
      outputSchema: cartOutputSchema.shape,
    },
    async (args) => executeTool(() =>
      updateCart(userId, updateCartSchema.parse(args))
    )
  );

  server.registerTool(
    "clear_cart",
    {
      description:
        "Clear the authenticated user's cart and invalidate existing order confirmations. Use when the user requests an empty cart or agrees to switch restaurants.",
      inputSchema: {},
      outputSchema: cartOutputSchema.shape,
    },
    async () => executeTool(() => clearCart(userId))
  );

  return server;
}