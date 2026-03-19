export interface Territory {
  state: string;
  city?: string;
  regionCode?: string;
}

export interface FranchiseNode {
  id: string;
  name: string;
  isActive: boolean;
  territories: Territory[];
}

export interface CustomerAddress {
  state: string;
  city: string;
  regionCode?: string;
}

function normalize(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function matchesTerritory(territory: Territory, address: CustomerAddress): boolean {
  const sameState = normalize(territory.state) === normalize(address.state);
  if (!sameState) {
    return false;
  }

  if (territory.city && normalize(territory.city) !== normalize(address.city)) {
    return false;
  }

  if (
    territory.regionCode &&
    normalize(territory.regionCode) !== normalize(address.regionCode)
  ) {
    return false;
  }

  return true;
}

export function findResponsibleFranchise(
  franchises: FranchiseNode[],
  address: CustomerAddress,
): FranchiseNode | null {
  return (
    franchises.find(
      (franchise) =>
        franchise.isActive &&
        franchise.territories.some((territory) => matchesTerritory(territory, address)),
    ) ?? null
  );
}
