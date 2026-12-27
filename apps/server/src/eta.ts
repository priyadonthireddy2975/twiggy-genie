type Coordinates = {
  lat: number;
  lng: number;
};

const toRadians = (degrees: number) =>
  degrees * Math.PI / 180;

export function distanceKm(
  from: Coordinates,
  to: Coordinates
): number {
  const earthRadius = 6371;

  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
    Math.cos(toRadians(to.lat)) *
    Math.sin(dLng / 2) ** 2;

  return 2 * earthRadius *
    Math.asin(Math.sqrt(Math.min(1, a)));
}

export function travelTimeMinutes(
  from: Coordinates,
  to: Coordinates
): number {
  const roadDistance = distanceKm(from, to) * 1.25;

  const averageSpeedKmph = 24;

  return Math.max(
    5,
    Math.ceil((roadDistance / averageSpeedKmph) * 60)
  );
}

export function deliveryEtaMinutes(
  prepMinutes: number,
  restaurant: Coordinates,
  user: Coordinates
): number {
  return prepMinutes + travelTimeMinutes(restaurant, user);
}