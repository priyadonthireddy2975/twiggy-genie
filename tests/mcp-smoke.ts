import assert from "node:assert/strict";
import { z } from "zod";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";

import {
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import {
  searchOutputSchema,
  menuOutputSchema,
  cartOutputSchema,
  previewOutputSchema,
  placeOutputSchema,
  trackOutputSchema,
  cancelOutputSchema,
} from "../apps/server/src/mcp-schemas.js";

const BASE_URL =
  process.env.TWIGGY_BASE_URL ?? "http://127.0.0.1:4000";

async function main() {
  const tokenResponse = await fetch(
    `${BASE_URL}/api/eval/token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 500,
      }),
    }
  );

  assert.equal(tokenResponse.status, 200);

  const { token } = z.object({
    token: z.string(),
  }).parse(await tokenResponse.json());

  const client = new Client({
    name: "twiggy-test-client",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(`${BASE_URL}/mcp`),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  );

  try {
    await client.connect(transport);

    console.log("PASS: Connected to remote MCP server");

    const { tools } = await client.listTools();

    const expected = [
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
      "update_cart",
      "clear_cart",
    ];

    for (const name of expected) {
      const tool = tools.find((item) => item.name === name);

      assert.ok(tool, `Missing tool: ${name}`);
      assert.ok(tool.inputSchema);
      assert.ok(tool.outputSchema);

      console.log(`PASS: ${name} discovered`);
    }

    async function call(
      name: string,
      args: Record<string, unknown> = {}
    ) {
      const result = await client.callTool({
        name,
        arguments: args,
      });

      assert.notEqual(
        result.isError,
        true,
        JSON.stringify(result.content)
      );

      return result.structuredContent;
    }

    const search = searchOutputSchema.parse(
      await call("search_restaurants", {
        max_total: 300,
        max_eta_minutes: 30,
        min_spice: 3,
      })
    );

    assert.ok(search.restaurants.length > 0);

    for (const restaurant of search.restaurants) {
      assert.equal(restaurant.is_open, true);

      for (const dish of restaurant.matching_dishes) {
        assert.equal(dish.veg_type, "veg");
        assert.ok(!dish.allergens.includes("peanut"));
        assert.ok(dish.price <= 300);
        assert.ok(dish.eta_minutes <= 30);
        assert.ok(dish.spice_level >= 3);
      }
    }

    console.log("PASS: Search constraints respected");

    const menu = menuOutputSchema.parse(
      await call("get_menu", {
        restaurant_id: "R085",
      })
    );

    assert.ok(
      menu.dishes.some((dish) => dish.id === "D2114")
    );

    console.log("PASS: Menu retrieval");

    const cart = cartOutputSchema.parse(
      await call("add_to_cart", {
        dish_id: "D2114",
        quantity: 1,
        max_total: 300,
        max_eta_minutes: 30,
      })
    );

    assert.equal(cart.total, 272);
    console.log("PASS: Cart addition");

    const updated = cartOutputSchema.parse(
      await call("update_cart", {
        dish_id: "D2114",
        quantity: 1,
      })
    );

    assert.equal(updated.total, 272);

    const viewed = cartOutputSchema.parse(
      await call("view_cart")
    );

    assert.equal(viewed.total, 272);
    console.log("PASS: Cart update and retrieval");

    const preview = previewOutputSchema.parse(
      await call("preview_order")
    );

    assert.ok(preview.confirmation_id);
    console.log("PASS: Confirmation generated");

    // Explicit approval is simulated here for testing.
    const order = placeOutputSchema.parse(
      await call("place_order", {
        confirmation_id: preview.confirmation_id,
      })
    );

    assert.equal(order.status, "PLACED");
    assert.equal(order.total, 272);
    console.log("PASS: Order placement");

    const tracking = trackOutputSchema.parse(
      await call("track_order", {
        order_id: order.order_id,
      })
    );

    assert.equal(tracking.order_id, order.order_id);
    console.log("PASS: Order tracking");

    const cancelled = cancelOutputSchema.parse(
      await call("cancel_order", {
        order_id: order.order_id,
      })
    );

    assert.equal(cancelled.status, "CANCELLED");
    console.log("PASS: Order cancellation");

    const cleared = cartOutputSchema.parse(
      await call("clear_cart")
    );

    assert.equal(cleared.total, 0);

    console.log("PASS: Cart clearing");

    console.log("\nAll MCP smoke checks passed!");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("MCP smoke test failed:", error);
  process.exitCode = 1;
});