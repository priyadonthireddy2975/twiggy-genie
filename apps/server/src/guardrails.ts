import type {
  Diet,
  VegType,
} from "./generated/prisma/enums.js";

type DishSafety = {
  vegType: VegType;
  jainFriendly: boolean;
  allergens: string[];
};

export function isDietCompatible(
  diet: Diet,
  dish: DishSafety
): boolean {
  switch (diet) {
    case "veg":
      return dish.vegType === "veg";

    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly;

    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";

    case "nonveg":
      return true;

    default:
      return false;
  }
}

export function normalizeAllergens(
  allergens: string[]
): string[] {
  const aliases: Record<string, string[]> = {
    peanuts: ["peanut"],
    tree_nuts: ["tree_nut"],
    nuts: ["peanut", "tree_nut"],
    eggs: ["egg"],
    milk: ["dairy"],
  };

  return [...new Set(
    allergens.flatMap((allergen) => {
      const key = allergen
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");

      return aliases[key] ?? [key];
    })
  )];
}

export function findAllergenConflicts(
  dishAllergens: string[],
  userAllergens: string[],
  extraAllergens: string[] = []
): string[] {
  const blocked = new Set(
    normalizeAllergens([
      ...userAllergens,
      ...extraAllergens,
    ])
  );

  return normalizeAllergens(dishAllergens).filter(
    (allergen) => blocked.has(allergen)
  );
}

export function checkDishSafety(
  dish: DishSafety,
  diet: Diet,
  userAllergens: string[],
  extraAllergens: string[] = []
) {
  const dietOk = isDietCompatible(diet, dish);

  const blockedAllergens = findAllergenConflicts(
    dish.allergens,
    userAllergens,
    extraAllergens
  );

  return {
    allowed: dietOk && blockedAllergens.length === 0,
    dietOk,
    blockedAllergens,
  };
}