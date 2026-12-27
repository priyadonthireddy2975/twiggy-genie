import { z } from "zod";

import { prisma } from "./db.js";
import { dietSchema, citySchema } from "./profile-schema.js";
import { checkDishSafety, isDietCompatible } from "./guardrails.js";
import { deliveryEtaMinutes } from "./eta.js";
import { CommerceError } from "./commerce-errors.js";

const filters = {
  query: z.string().trim().min(1).max(150).optional(),
  diet: dietSchema.optional(),
  exclude_allergens: z.array(
    z.string().trim().min(1).max(40)
  ).max(15).optional(),
  max_price: z.number().int().positive().optional(),
  max_total: z.number().int().positive().optional(),
  max_eta_minutes: z.number().int().positive().optional(),
  min_rating: z.number().min(0).max(5).optional(),
  min_spice: z.number().int().min(0).max(5).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
  quantity: z.number().int().min(1).max(50).default(1),
};

export const searchRestaurantsSchema = z.object({
  ...filters,
  city: citySchema.optional(),
  cuisine: z.string().trim().max(80).optional(),
  limit: z.number().int().min(1).max(20).default(10),
}).strict();

export const getMenuSchema = z.object({
  ...filters,
  restaurant_id: z.string().regex(/^R\d{3}$/),
}).strict();

type SearchInput = z.infer<typeof searchRestaurantsSchema>;
type MenuInput = z.infer<typeof getMenuSchema>;

export async function getCommerceUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new CommerceError(
      "USER_NOT_FOUND",
      "User not found",
      404
    );
  }

  return user;
}

const restaurantSelect = {
  id: true,
  name: true,
  city: true,
  cuisine: true,
  lat: true,
  lng: true,
  rating: true,
  isOpen: true,
  openHours: true,
  priceBand: true,
} as const;

const dishSelect = {
  id: true,
  name: true,
  vegType: true,
  jainFriendly: true,
  spiceLevel: true,
  allergens: true,
  price: true,
  prepMinutes: true,
  rating: true,
} as const;

type User = Awaited<ReturnType<typeof getCommerceUser>>;

type Dish = {
  id: string;
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
};

function filterDishes(
  dishes: Dish[],
  restaurant: { lat: number; lng: number },
  user: User,
  input: SearchInput | MenuInput,
  restaurantMatchesQuery = false
) {
  const budget = input.max_total ?? user.budget;
  const query = input.query?.toLowerCase();

  return dishes
    .filter((dish) => {
      const safety = checkDishSafety(
        dish,
        user.diet,
        user.allergens,
        input.exclude_allergens
      );

      if (!safety.allowed) return false;

      if (
        input.diet &&
        !isDietCompatible(input.diet, dish)
      ) return false;

      if (
        query &&
        !restaurantMatchesQuery &&
        !dish.name.toLowerCase().includes(query)
      ) return false;

      if (
        input.max_price !== undefined &&
        dish.price > input.max_price
      ) return false;

      if (dish.price * input.quantity > budget) {
        return false;
      }

      if (
        input.min_spice !== undefined &&
        dish.spiceLevel < input.min_spice
      ) return false;

      if (
        input.max_spice !== undefined &&
        dish.spiceLevel > input.max_spice
      ) return false;

      return true;
    })
    .map((dish) => ({
      id: dish.id,
      name: dish.name,
      veg_type: dish.vegType,
      jain_friendly: dish.jainFriendly,
      spice_level: dish.spiceLevel,
      allergens: dish.allergens,
      price: dish.price,
      prep_minutes: dish.prepMinutes,
      rating: dish.rating,
      eta_minutes: deliveryEtaMinutes(
        dish.prepMinutes,
        restaurant,
        user
      ),
    }))
    .filter((dish) =>
      input.max_eta_minutes === undefined ||
      dish.eta_minutes <= input.max_eta_minutes
    )
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        a.eta_minutes - b.eta_minutes ||
        a.price - b.price
    );
}

export async function searchRestaurants(
  userId: string,
  input: SearchInput
) {
  const user = await getCommerceUser(userId);

  if (input.city && input.city !== user.city) {
    throw new CommerceError(
      "CITY_MISMATCH",
      "Update your delivery profile to search another city"
    );
  }

  const restaurants = await prisma.restaurant.findMany({
    where: {
      city: user.city,
      isOpen: true,
      ...(input.cuisine
        ? {
            cuisine: {
              contains: input.cuisine,
              mode: "insensitive",
            },
          }
        : {}),
      ...(input.min_rating !== undefined
        ? { rating: { gte: input.min_rating } }
        : {}),
    },
    select: {
      ...restaurantSelect,
      dishes: { select: dishSelect },
    },
  });

  const results = restaurants
    .map((restaurant) => {
      const query = input.query?.toLowerCase();

      const restaurantMatch = Boolean(
        query &&
        (
          restaurant.name.toLowerCase().includes(query) ||
          restaurant.cuisine.toLowerCase().includes(query)
        )
      );

      const matchingDishes = filterDishes(
        restaurant.dishes,
        restaurant,
        user,
        input,
        restaurantMatch
      );

      return {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        cuisine: restaurant.cuisine,
        rating: restaurant.rating,
        is_open: restaurant.isOpen,
        matched_dishes: matchingDishes.length,
        matching_dishes: matchingDishes.slice(0, 5),
      };
    })
    .filter((restaurant) => restaurant.matched_dishes > 0)
    .sort((a, b) => b.rating - a.rating);

  return {
    count: results.length,
    restaurants: results.slice(0, input.limit),
  };
}

export async function getMenu(
  userId: string,
  input: MenuInput
) {
  const user = await getCommerceUser(userId);

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: input.restaurant_id },
    select: {
      ...restaurantSelect,
      dishes: { select: dishSelect },
    },
  });

  if (!restaurant || restaurant.city !== user.city) {
    throw new CommerceError(
      "RESTAURANT_NOT_FOUND",
      "Restaurant not found in your delivery city",
      404
    );
  }

  const dishes =
    input.min_rating !== undefined &&
    restaurant.rating < input.min_rating
      ? []
      : filterDishes(
          restaurant.dishes,
          restaurant,
          user,
          input
        );

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      cuisine: restaurant.cuisine,
      city: restaurant.city,
      rating: restaurant.rating,
      is_open: restaurant.isOpen,
      orderable: restaurant.isOpen,
    },
    count: dishes.length,
    dishes,
  };
}