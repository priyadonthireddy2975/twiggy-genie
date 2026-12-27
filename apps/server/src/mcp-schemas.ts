import { z } from "zod";

const vegType = z.enum(["veg", "egg", "nonveg"]);

const orderStatus = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

const dishSchema = z.object({
  id: z.string(),
  name: z.string(),
  veg_type: vegType,
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
  eta_minutes: z.number(),
});

export const searchOutputSchema = z.object({
  count: z.number(),
  restaurants: z.array(z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    rating: z.number(),
    is_open: z.boolean(),
    matched_dishes: z.number(),
    matching_dishes: z.array(dishSchema),
  })),
});

export const menuOutputSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    cuisine: z.string(),
    city: z.string(),
    rating: z.number(),
    is_open: z.boolean(),
    orderable: z.boolean(),
  }),
  count: z.number(),
  dishes: z.array(dishSchema),
});

export const cartOutputSchema = z.object({
  cart_id: z.string(),
  version: z.number(),
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    is_open: z.boolean(),
  }).nullable(),

  items: z.array(z.object({
    dish_id: z.string(),
    name: z.string(),
    quantity: z.number(),
    unit_price: z.number(),
    line_total: z.number(),
    veg_type: vegType,
    allergens: z.array(z.string()),
    spice_level: z.number(),
  })),

  total: z.number(),
  eta_minutes: z.number().nullable(),
  budget: z.number(),
  max_total: z.number(),
  max_eta_minutes: z.number().nullable(),
  requires_extra_confirmation: z.boolean(),
});

export const previewOutputSchema = z.object({
  confirmation_id: z.string(),
  expires_at: z.string(),
  requires_extra_confirmation: z.boolean(),
  extra_confirmed: z.boolean(),
  cart: cartOutputSchema,
  message: z.string().optional(),
});

export const placeOutputSchema = z.object({
  order_id: z.string(),
  status: orderStatus,
  total: z.number(),
  eta_minutes: z.number(),
  placed_at: z.string(),
  message: z.string(),
});

export const trackOutputSchema = z.object({
  order_id: z.string(),
  status: orderStatus,

  restaurant: z.object({
    id: z.string(),
    name: z.string(),
  }),

  total: z.number(),
  eta_minutes: z.number(),
  placed_at: z.string(),
  can_cancel: z.boolean(),
  simulated: z.boolean(),

  items: z.array(z.object({
    dish_id: z.string(),
    name: z.string(),
    quantity: z.number(),
    unit_price: z.number(),
  })),
});

export const cancelOutputSchema = z.object({
  order_id: z.string(),
  status: orderStatus,
  message: z.string(),
});