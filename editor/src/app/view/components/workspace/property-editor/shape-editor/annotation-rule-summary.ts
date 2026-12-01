import type { Bounds } from '@ramen-suite/core/model';

export function describeAnnotationRule(
  direction: 'incoming' | 'outgoing',
  bounds: Bounds,
  targets: readonly string[] = [],
): { key: string; params: { min: number; max: number; targets: string } } {
  const { lowerBound: min, upperBound: max }: Bounds = bounds;
  const kind: string = cardinalityKind(min, max);
  const names: readonly string[] = [...new Set(targets)];
  const category: string =
    names.length === 1 ? 'namedTarget' : names.length > 1 ? 'namedTargets' : direction === 'incoming' ? 'item' : 'reference';

  return {
    key: `editor.shapes.simpleRules.overview.${category}.${kind}`,
    params: { min, max, targets: names.join(' / ') },
  };
}

function cardinalityKind(min: number, max: number): string {
  return max === 0
    ? 'none'
    : min === 1 && max === 1
      ? 'one'
      : min === 0 && max === 1
        ? 'optional'
        : min === 0 && max === -1
          ? 'any'
          : min === 1 && max === -1
            ? 'requiredMany'
            : max === -1
              ? 'minimum'
              : 'range';
}
