import { isValidProperty, Property } from './property';
import { isUnitOperational, ProductionUnit } from './production-unit';

export interface AgroValidationIssue {
  code: string;
  message: string;
}

export function validateAgroBase(
  property: Property,
  productionUnits: ProductionUnit[],
): AgroValidationIssue[] {
  const issues: AgroValidationIssue[] = [];

  if (!isValidProperty(property)) {
    issues.push({
      code: 'INVALID_PROPERTY',
      message: 'Property has invalid identification, geometry, or total area.',
    });
  }

  if (productionUnits.length === 0) {
    issues.push({
      code: 'NO_PRODUCTION_UNITS',
      message: 'At least one production unit must be registered for the property.',
    });
  }

  const inactiveUnits = productionUnits.filter((unit) => !isUnitOperational(unit));
  if (inactiveUnits.length > 0) {
    issues.push({
      code: 'INACTIVE_UNITS',
      message: `${inactiveUnits.length} production unit(s) are inactive or without capacity.`,
    });
  }

  return issues;
}
