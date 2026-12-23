import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/server/src/generated/prisma/client.js";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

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

  console.log("Seeding Twiggy database...");

  await prisma.$transaction(
    async (tx) => {
      await tx.restaurant.createMany({
        data: restaurants.map((r: any) => ({
          id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: r.description,
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours,
          isOpen: r.is_open,
          priceBand: r.price_band,
        })),
        skipDuplicates: true,
      });

      await tx.dish.createMany({
        data: dishes.map((d: any) => ({
          id: d.id,
          restaurantId: d.restaurant_id,
          name: d.name,
          vegType: d.veg_type,
          jainFriendly: d.jain_friendly,
          spiceLevel: d.spice_level,
          allergens: d.allergens,
          price: d.price,
          prepMinutes: d.prep_minutes,
          rating: d.rating,
        })),
        skipDuplicates: true,
      });
    },
    { timeout: 30000 }
  );

  console.log("Restaurants:", await prisma.restaurant.count());
  console.log("Dishes:", await prisma.dish.count());
  console.log(
    "Closed restaurants:",
    await prisma.restaurant.count({
      where: { isOpen: false },
    })
  );

  console.log("Database seeding completed successfully!");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });