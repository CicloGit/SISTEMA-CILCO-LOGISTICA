import { Rule } from '../engine';

export interface FranchiseTerritoryInput {
  customerRegion: string;
  franchiseTerritories: string[];
}

export interface FranchiseTerritoryResult {
  matched: boolean;
  matchedTerritory?: string;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export const franchiseTerritoryRule: Rule<
  FranchiseTerritoryInput,
  Record<string, never>,
  FranchiseTerritoryResult
> = {
  name: 'FRANCHISE_TERRITORY_MATCH',
  when: (input) => input.customerRegion.trim().length > 0,
  then: (input) => {
    const region = normalize(input.customerRegion);
    const matchedTerritory = input.franchiseTerritories.find(
      (territory) => normalize(territory) === region,
    );

    return {
      matched: Boolean(matchedTerritory),
      matchedTerritory,
    };
  },
};
