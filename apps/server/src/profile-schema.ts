import { z } from "zod";

export const cities = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const citySchema = z.enum(cities);

export const dietSchema = z.enum([
  "veg",
  "jain",
  "eggetarian",
  "nonveg",
]);

export const allergenSchema = z.enum([
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
]);

export const cityCoordinates: Record<
  (typeof cities)[number],
  { lat: number; lng: number }
> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export const profileShape = {
  city: citySchema,
  address: z.string().trim().min(5).max(300),
  diet: dietSchema,
  allergens: z.array(allergenSchema).max(7).default([]),
  budget: z.number().int().positive().max(100000).default(500),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
};

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  city: true,
  address: true,
  lat: true,
  lng: true,
  diet: true,
  allergens: true,
  budget: true,
  createdAt: true,
} as const;