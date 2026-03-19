export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface Property {
  id: string;
  name: string;
  ownerId: string;
  areaHectares: number;
  location: GeoPoint;
}

export function isValidProperty(property: Property): boolean {
  return (
    property.name.trim().length > 0 &&
    property.ownerId.trim().length > 0 &&
    property.areaHectares > 0 &&
    property.location.latitude >= -90 &&
    property.location.latitude <= 90 &&
    property.location.longitude >= -180 &&
    property.location.longitude <= 180
  );
}
