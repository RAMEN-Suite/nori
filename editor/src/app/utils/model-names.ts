import { ModelNames } from '@ramen-suite/core/model';

/** Maximum length of a property name. Nodes and data types use `ModelNames.CLASSIFIER_MAX_LENGTH`. */
export const PROPERTY_NAME_MAX_LENGTH: number = 40;

const COPY_SUFFIX: string = 'Copy';

/** Counts name characters in Unicode code points, as Core's schemas do. */
export function nameLength(name: string): number {
  return Array.from(name).length;
}

/** Truncates by Unicode code points, the unit Core uses for name lengths. */
export function truncateName(name: string, maxLength: number): string {
  return Array.from(name).slice(0, maxLength).join('');
}

/**
 * Returns `preferred` or the first free `preferred2`, `preferred3`, … Every candidate is truncated to `maxLength`.
 * `isTaken` decides what counts as a clash, for example a case-folded comparison.
 */
export function availableName(preferred: string, isTaken: (name: string) => boolean, maxLength: number): string {
  let name: string = truncateName(preferred, maxLength);

  for (let suffix: number = 2; isTaken(name); suffix++) {
    const ending: string = String(suffix);

    name = truncateName(preferred, maxLength - ending.length) + ending;
  }

  return name;
}

/** Appends `Copy` to a name and keeps the result within `maxLength`. */
export function copyName(name: string, maxLength: number): string {
  return truncateName(name, maxLength - COPY_SUFFIX.length) + COPY_SUFFIX;
}

/** Builds a lowercase download name such as `letteredition.json` from a model or project name. */
export function exportFileName(name: string, extension: string): string {
  return `${ModelNames.toCamelName(name).toLowerCase()}.${extension}`;
}
