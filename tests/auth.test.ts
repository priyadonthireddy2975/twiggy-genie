import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";

import { app } from "../apps/server/src/app.js";
import { prisma } from "../apps/server/src/db.js";

let server: Server;
let baseUrl: string;

const testUserIds: string[] = [];

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Test server failed to start");
  }

  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  try {
    await prisma.$transaction([
      prisma.cart.deleteMany({
        where: { userId: { in: testUserIds } },
      }),
      prisma.user.deleteMany({
        where: { id: { in: testUserIds } },
      }),
    ]);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

    await prisma.$disconnect();
  }
});

async function request(
  path: string,
  method = "GET",
  body?: object,
  token?: string
) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  return {
    status: response.status,
    data: await response.json(),
  };
}

const profile = {
  city: "Hyderabad",
  diet: "veg",
  allergens: ["peanut"],
  budget: 500,
};

async function createEvalUser() {
  const result = await request(
    "/api/eval/token",
    "POST",
    profile
  );

  assert.equal(result.status, 200);
  assert.ok(result.data.token);

  const user = await request(
    "/api/profile",
    "GET",
    undefined,
    result.data.token
  );

  assert.equal(user.status, 200);

  testUserIds.push(user.data.user.id);

  return {
    token: result.data.token,
    user: user.data.user,
  };
}

test("Health endpoint connects to PostgreSQL", async () => {
  const result = await request("/api/health");

  assert.equal(result.status, 200);
  assert.equal(result.data.database, "connected");
});

test("Registration and login work securely", async () => {
  const email = `test-${randomUUID()}@example.invalid`;
  const password = "TwiggyTest123!";

  const result = await request(
    "/api/auth/register",
    "POST",
    {
      name: "Automated Test",
      email,
      password,
      address: "Test Delivery Address",
      ...profile,
    }
  );

  assert.equal(result.status, 201);
  assert.ok(result.data.token);

  testUserIds.push(result.data.user.id);

  assert.equal(
    Object.hasOwn(result.data.user, "passwordHash"),
    false
  );

  const login = await request(
    "/api/auth/login",
    "POST",
    { email, password }
  );

  assert.equal(login.status, 200);
  assert.equal(login.data.user.id, result.data.user.id);
  assert.ok(login.data.token);

  const wrongPassword = await request(
    "/api/auth/login",
    "POST",
    { email, password: "IncorrectPassword" }
  );

  assert.equal(wrongPassword.status, 401);
});

test("Unauthenticated profile access is rejected", async () => {
  const result = await request("/api/profile");

  assert.equal(result.status, 401);
});

test("Invalid bearer tokens are rejected", async () => {
  const result = await request(
    "/api/profile",
    "GET",
    undefined,
    "invalid-token"
  );

  assert.equal(result.status, 401);
});

test("Evaluation tokens create fresh isolated users", async () => {
  const first = await createEvalUser();
  const second = await createEvalUser();

  assert.notEqual(first.user.id, second.user.id);
  assert.notEqual(first.token, second.token);

  assert.equal(first.user.diet, "veg");
  assert.deepEqual(first.user.allergens, ["peanut"]);
  assert.equal(first.user.budget, 500);
});

test("Profile updates cannot affect another user", async () => {
  const first = await createEvalUser();
  const second = await createEvalUser();

  const updated = await request(
    "/api/profile",
    "PATCH",
    { budget: 750 },
    first.token
  );

  assert.equal(updated.status, 200);
  assert.equal(updated.data.user.budget, 750);
  assert.equal(updated.data.cartReset, true);

  const other = await request(
    "/api/profile",
    "GET",
    undefined,
    second.token
  );

  assert.equal(other.data.user.budget, 500);
});

test("Invalid evaluation profiles are rejected", async () => {
  const result = await request(
    "/api/eval/token",
    "POST",
    {
      diet: "invalid-diet",
      allergens: [],
      city: "Hyderabad",
      budget: -10,
    }
  );

  assert.equal(result.status, 400);
});