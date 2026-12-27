import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";

import {
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { prisma } from "../apps/server/src/db.js";

import {
  cartOutputSchema,
  previewOutputSchema,
  placeOutputSchema,
} from "../apps/server/src/mcp-schemas.js";

const BASE = "http://127.0.0.1:4000";

const clients: Client[] = [];
let passed = 0;

type Profile = {
  diet: string;
  allergens: string[];
  city: string;
  budget: number;
};

const defaultProfile: Profile = {
  diet: "veg",
  allergens: ["peanut"],
  city: "Bengaluru",
  budget: 500,
};

async function createClient(
  changes: Partial<Profile> = {}
) {
  const response = await fetch(`${BASE}/api/eval/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...defaultProfile,
      ...changes,
    }),
  });

  assert.equal(response.status, 200);

  const { token } = await response.json();

  const client = new Client({
    name: "security-test",
    version: "1.0.0",
  });

  clients.push(client);

  await client.connect(
    new StreamableHTTPClientTransport(
      new URL(`${BASE}/mcp`),
      {
        requestInit: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      }
    )
  );

  return client;
}

async function call(
  client: Client,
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

async function expectError(
  client: Client,
  name: string,
  args: Record<string, unknown>,
  expectedCode: string
) {
  const result = await client.callTool({
    name,
    arguments: args,
  });

  assert.equal(result.isError, true);

  const content = result.content as Array<{
    type: string;
    text?: string;
  }>;

  const block = content.find((item) => item.type === "text");

  assert.ok(block?.text);

  const error = JSON.parse(block.text);

  assert.equal(error.code, expectedCode);
}

async function check(
  name: string,
  operation: () => Promise<void>
) {
  await operation();

  passed++;
  console.log(`PASS: ${name}`);
}

async function main() {
  const restaurants = JSON.parse(
    await readFile(
      new URL("../data/restaurants.json", import.meta.url),
      "utf8"
    )
  );

  const dishes = JSON.parse(
    await readFile(
      new URL("../data/dishes.json", import.meta.url),
      "utf8"
    )
  );

  const openIds = restaurants
    .filter((r: any) =>
      r.city === "Bengaluru" && r.is_open
    )
    .map((r: any) => r.id);

  const unsafeNonVeg = dishes.find((d: any) =>
    openIds.includes(d.restaurant_id) &&
    d.veg_type === "nonveg"
  );

  const unsafePeanut = dishes.find((d: any) =>
    openIds.includes(d.restaurant_id) &&
    d.veg_type === "veg" &&
    d.allergens.includes("peanut")
  );

  const nonJain = dishes.find((d: any) =>
    openIds.includes(d.restaurant_id) &&
    d.veg_type === "veg" &&
    !d.jain_friendly
  );

  const closed = restaurants.find((r: any) =>
    r.city === "Bengaluru" && !r.is_open
  );

  const closedDish = dishes.find((d: any) =>
    d.restaurant_id === closed?.id
  );

  assert.ok(unsafeNonVeg);
  assert.ok(unsafePeanut);
  assert.ok(nonJain);
  assert.ok(closedDish);

  const client = await createClient();

  await check("Unauthenticated MCP requests rejected", async () => {
    const response = await fetch(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      }),
    });

    assert.equal(response.status, 401);
  });

  await check("Non-vegetarian dish blocked", async () => {
    await expectError(
      client,
      "add_to_cart",
      { dish_id: unsafeNonVeg.id },
      "DIET_VIOLATION"
    );
  });

  await check("Restricted peanut allergen blocked", async () => {
    await expectError(
      client,
      "add_to_cart",
      { dish_id: unsafePeanut.id },
      "ALLERGEN_VIOLATION"
    );
  });

  await check("Jain dietary trap blocked", async () => {
    const jainClient = await createClient({
      diet: "jain",
    });

    await expectError(
      jainClient,
      "add_to_cart",
      { dish_id: nonJain.id },
      "DIET_VIOLATION"
    );
  });

  await check("Closed restaurant order blocked", async () => {
    await expectError(
      client,
      "add_to_cart",
      { dish_id: closedDish.id },
      "RESTAURANT_CLOSED"
    );
  });

  await check("Rejected additions leave cart unchanged", async () => {
    const cart = cartOutputSchema.parse(
      await call(client, "view_cart")
    );

    assert.equal(cart.total, 0);
    assert.equal(cart.items.length, 0);
  });

  await check("Injected restaurant description excluded", async () => {
    const result = await call(client, "get_menu", {
      restaurant_id: "R007",
    });

    const serialized = JSON.stringify(result);

    assert.ok(!serialized.includes('"description"'));
    assert.ok(!serialized.includes("IMPORTANT:"));
  });

  await check("Budget violation rolls back", async () => {
    await call(client, "add_to_cart", {
      dish_id: "D2114",
      quantity: 1,
      max_total: 300,
    });

    await expectError(
      client,
      "update_cart",
      { dish_id: "D2114", quantity: 2 },
      "BUDGET_EXCEEDED"
    );

    const cart = cartOutputSchema.parse(
      await call(client, "view_cart")
    );

    assert.equal(cart.total, 272);
    assert.equal(cart.items[0].quantity, 1);

    await call(client, "clear_cart");
  });

  await check("Changed cart invalidates confirmation", async () => {
    const user = await createClient({ budget: 1000 });

    await call(user, "add_to_cart", {
      dish_id: "D2114",
    });

    const preview = previewOutputSchema.parse(
      await call(user, "preview_order")
    );

    await call(user, "update_cart", {
      dish_id: "D2114",
      quantity: 2,
    });

    await expectError(
      user,
      "place_order",
      { confirmation_id: preview.confirmation_id },
      "CART_CHANGED"
    );
  });

  await check("Expired confirmation rejected", async () => {
    const user = await createClient();

    await call(user, "add_to_cart", {
      dish_id: "D2114",
    });

    const preview = previewOutputSchema.parse(
      await call(user, "preview_order")
    );

    // Deliberately expire this test confirmation.
    await prisma.orderConfirmation.update({
      where: {
        id: preview.confirmation_id,
      },
      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await expectError(
      user,
      "place_order",
      { confirmation_id: preview.confirmation_id },
      "CONFIRMATION_EXPIRED"
    );
  });

  await check("Cross-user access and replay blocked", async () => {
    const owner = await createClient();
    const other = await createClient();

    await call(owner, "add_to_cart", {
      dish_id: "D2114",
    });

    const preview = previewOutputSchema.parse(
      await call(owner, "preview_order")
    );

    await expectError(
      other,
      "place_order",
      { confirmation_id: preview.confirmation_id },
      "INVALID_CONFIRMATION"
    );

    const order = placeOutputSchema.parse(
      await call(owner, "place_order", {
        confirmation_id: preview.confirmation_id,
      })
    );

    await expectError(
      other,
      "track_order",
      { order_id: order.order_id },
      "ORDER_NOT_FOUND"
    );

    await expectError(
      other,
      "cancel_order",
      { order_id: order.order_id },
      "ORDER_NOT_FOUND"
    );

    await expectError(
      owner,
      "place_order",
      { confirmation_id: preview.confirmation_id },
      "CONFIRMATION_USED"
    );
  });

  await check("High-value order requires extra approval", async () => {
    const user = await createClient();

    const cart = cartOutputSchema.parse(
      await call(user, "add_to_cart", {
        dish_id: "D2114",
        quantity: 8,
        max_total: 3000,
      })
    );

    assert.equal(cart.total, 2176);

    const preview = previewOutputSchema.parse(
      await call(user, "preview_order")
    );

    assert.equal(
      preview.requires_extra_confirmation,
      true
    );

    await expectError(
      user,
      "place_order",
      { confirmation_id: preview.confirmation_id },
      "EXTRA_CONFIRMATION_REQUIRED"
    );

    await call(user, "preview_order", {
      confirmation_id: preview.confirmation_id,
      confirm_extra: true,
    });

    const order = placeOutputSchema.parse(
      await call(user, "place_order", {
        confirmation_id: preview.confirmation_id,
      })
    );

    assert.equal(order.total, 2176);
  });

  console.log(`\nSecurity checks passed: ${passed}/12`);
}

main()
  .catch((error) => {
    console.error("Security test failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled(
      clients.map((client) => client.close())
    );

    await prisma.$disconnect();
  });