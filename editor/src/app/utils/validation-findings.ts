import {
  ModelRef,
  type Attribute,
  type Classifier,
  type Diagnostic,
  type Model,
  type Node,
  type Relation,
} from '@ramen-suite/core/model';
import { RamenModelFormat, type AnnotationShape } from '@ramen-suite/core/ramen';

import { type WorkspaceLocation } from '../models/workspace-location';
import { validationGuidance } from './validation-guidance';

export interface ValidationLevel {
  readonly model: Model;
  readonly levelIndex: number;
}

export interface FindingTarget {
  readonly kind: 'model' | 'node' | 'property' | 'relation' | 'datatype' | 'shape';
  readonly name: string;
  readonly modelName: string;
  readonly modelId: string;
  readonly location: WorkspaceLocation;
  readonly typeRef?: string;
}

export interface ValidationFinding {
  readonly id: string;
  readonly diagnostic: Diagnostic;
  readonly guidance: string;
  readonly targets: readonly FindingTarget[];
}

const POINTER_SLASH: RegExp = /~1/g;
const POINTER_TILDE: RegExp = /~0/g;

function pathParts(diagnostic: Diagnostic): readonly string[] {
  return (diagnostic.path ?? '')
    .split('/')
    .map((part: string): string => part.replace(POINTER_SLASH, '/').replace(POINTER_TILDE, '~'));
}

function pathValue(parts: readonly string[], section: string): string | undefined {
  const index: number = parts.indexOf(section);

  return index < 0 ? undefined : parts[index + 1];
}

function fromPath<T extends { readonly id: string }>(items: readonly T[], value: string | undefined): T | undefined {
  return value === undefined ? undefined : (items.find((item: T): boolean => item.id === value) ?? items[Number(value)]);
}

function target(
  level: ValidationLevel,
  projectId: string,
  name: string,
  kind: FindingTarget['kind'],
  location: Partial<WorkspaceLocation> = {},
  typeRef?: string,
): FindingTarget {
  return {
    kind,
    name,
    modelName: level.model.name,
    modelId: level.model.id,
    typeRef,
    location: { projectId, levelIndex: level.levelIndex, ...location },
  };
}

function propertyTarget(level: ValidationLevel, projectId: string, node: Node, property: Attribute): FindingTarget {
  return target(level, projectId, `${node.name}.${property.name}`, 'property', { nodeId: node.id, attributeId: property.id });
}

function classifierTarget(level: ValidationLevel, projectId: string, classifier: Classifier): FindingTarget {
  return target(
    level,
    projectId,
    classifier.name,
    classifier.kind === 'Node' ? 'node' : 'datatype',
    classifier.kind === 'Node' ? { nodeId: classifier.id } : {},
    classifier.kind === 'DataType' ? classifier.id : undefined,
  );
}

function relationTarget(level: ValidationLevel, projectId: string, relation: Relation): FindingTarget {
  const name: (reference: string) => string = (reference: string): string =>
    level.model.classifiers.find((item: Classifier): boolean => item.id === ModelRef.localId(reference))?.name ??
    ModelRef.localId(reference);

  return target(level, projectId, `${name(relation.from.nodeId)} → ${name(relation.to.nodeId)} · ${relation.name}`, 'relation', {
    relationId: relation.id,
    nodeId: relation.from.nodeId,
  });
}

function annotationTarget(
  level: ValidationLevel,
  projectId: string,
  shape: AnnotationShape,
  diagnostic: Diagnostic,
  parts: readonly string[],
): FindingTarget {
  const property: Attribute | undefined =
    shape.properties.find((item: Attribute): boolean => item.id === diagnostic.ref) ??
    fromPath(shape.properties, pathValue(parts, 'properties'));
  const node: Classifier | undefined = level.model.classifiers.find(
    (item: Classifier): boolean => item.id === shape.annotationId,
  );

  return target(
    level,
    projectId,
    `${node?.name ?? 'Annotation'} · ${shape.type}${property ? ` · ${property.name}` : ''}`,
    'shape',
    { nodeId: shape.annotationId, shapeId: shape.id, attributeId: property?.id },
  );
}

function resolveLevel(
  level: ValidationLevel,
  projectId: string,
  diagnostic: Diagnostic,
  parts: readonly string[],
): readonly FindingTarget[] {
  const model: Model = level.model;
  const shapes: readonly AnnotationShape[] = RamenModelFormat.isDocument(model) ? model.annotations : [];
  const shape: AnnotationShape | undefined =
    fromPath(shapes, pathValue(parts, 'annotations')) ??
    shapes.find(
      (item: AnnotationShape): boolean =>
        item.id === diagnostic.ref || item.properties.some((property: Attribute): boolean => property.id === diagnostic.ref),
    );

  if (shape) return [annotationTarget(level, projectId, shape, diagnostic, parts)];

  const relation: Relation | undefined =
    fromPath(model.relations, pathValue(parts, 'relations')) ??
    model.relations.find((item: Relation): boolean => [item.id, item.from.id, item.to.id].includes(diagnostic.ref ?? ''));

  if (relation) return [relationTarget(level, projectId, relation)];

  return resolveClassifier(level, projectId, diagnostic, parts);
}

function resolveClassifier(
  level: ValidationLevel,
  projectId: string,
  diagnostic: Diagnostic,
  parts: readonly string[],
): readonly FindingTarget[] {
  const classifier: Classifier | undefined =
    fromPath(level.model.classifiers, pathValue(parts, 'classifiers')) ??
    level.model.classifiers.find(
      (item: Classifier): boolean =>
        item.id === ModelRef.localId(diagnostic.ref ?? '') ||
        (item.kind === 'Node' && item.attributes.some((attribute: Attribute): boolean => attribute.id === diagnostic.ref)),
    );

  if (!classifier) return [];

  if (classifier.kind === 'Node') {
    const property: Attribute | undefined =
      classifier.attributes.find((item: Attribute): boolean => item.id === diagnostic.ref) ??
      fromPath(classifier.attributes, pathValue(parts, 'attributes'));

    if (property) return [propertyTarget(level, projectId, classifier, property)];
  }

  const conflicts: readonly Classifier[] =
    diagnostic.code.includes('NAME_') && diagnostic.code !== 'CLASSIFIER_NAME_INVALID'
      ? level.model.classifiers.filter(
          (item: Classifier): boolean => item.name.toLocaleLowerCase() === classifier.name.toLocaleLowerCase(),
        )
      : [classifier];

  return conflicts.map((item: Classifier): FindingTarget => classifierTarget(level, projectId, item));
}

/** Resolves Core's IDs and diagnostic paths without interpreting human-readable error messages. */
export function validationFindings(
  diagnostics: readonly Diagnostic[],
  levels: readonly ValidationLevel[],
  projectId: string,
): readonly ValidationFinding[] {
  return diagnostics
    .map((diagnostic: Diagnostic): ValidationFinding => {
      const parts: readonly string[] = pathParts(diagnostic);
      const modelPart: string | undefined = pathValue(parts, 'models');
      const owner: ValidationLevel | undefined =
        levels.find((level: ValidationLevel): boolean => level.model.id === modelPart) ??
        (modelPart === undefined ? undefined : levels[Number(modelPart)]);
      const candidates: readonly ValidationLevel[] = owner ? [owner] : levels;
      const targets: readonly FindingTarget[] = candidates.flatMap((level: ValidationLevel): readonly FindingTarget[] =>
        resolveLevel(level, projectId, diagnostic, parts),
      );

      return {
        id: JSON.stringify([projectId, diagnostic.code, diagnostic.path, diagnostic.ref, diagnostic.message]),
        diagnostic,
        guidance: validationGuidance(diagnostic.code),
        targets: targets.length ? targets : owner ? [target(owner, projectId, owner.model.name, 'model')] : [],
      };
    })
    .sort((left: ValidationFinding, right: ValidationFinding): number => {
      const rank: Readonly<Record<Diagnostic['severity'], number>> = { error: 0, warn: 1, info: 2 };

      return rank[left.diagnostic.severity] - rank[right.diagnostic.severity];
    });
}
