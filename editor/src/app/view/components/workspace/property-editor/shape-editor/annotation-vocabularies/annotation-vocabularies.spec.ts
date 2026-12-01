import { beforeAll, expect, it } from 'vitest';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';
import { type Node, type AttributeInput } from '@ramen-suite/core/model';

import {
  loadVocabulary,
  localizedText,
  type AnnotationPreset,
  type VocabularyId,
  type VocabularyProperty,
} from './annotation-vocabularies';

let tei: readonly AnnotationPreset[];
let atag: readonly AnnotationPreset[];
let cidoc: readonly AnnotationPreset[];

beforeAll(async (): Promise<void> => {
  [tei, atag, cidoc] = await Promise.all([loadVocabulary('tei'), loadVocabulary('atag'), loadVocabulary('cidoc')]);
});

function entry(items: readonly AnnotationPreset[], type: string): AnnotationPreset {
  const found: AnnotationPreset | undefined = items.find((item: AnnotationPreset): boolean => item.type === type);

  if (!found) throw new Error('Missing preset: ' + type);

  return found;
}

it('offers only curated text spans and positions with deliberate editorial properties', (): void => {
  expect(tei.length).toBeGreaterThan(0);
  expect(new Set(tei.map((item: AnnotationPreset): string => item.type)).size).toBe(tei.length);

  for (const type of ['p', 'persName', 'placeName', 'orgName', 'head']) expect(entry(tei, type).properties).toEqual([]);

  for (const type of ['TEI', 'teiHeader', 'elementSpec', 'standOff', 'spanGrp', 'person', 'listPerson', 'graphic', 'media'])
    expect(tei.some((item: AnnotationPreset): boolean => item.type === type)).toBe(false);

  expect(
    tei.every((item: AnnotationPreset): boolean =>
      Object.values(item.descriptions).every((description: string): boolean => description.length < 110),
    ),
  ).toBe(true);
  expect(entry(tei, 'cell').properties.map((property: VocabularyProperty): string => property.name)).toEqual(['cols', 'rows']);
  expect(entry(tei, 'cell').properties.every((property: VocabularyProperty): boolean => property.typeId === 'Integer')).toBe(
    true,
  );
  expect(entry(tei, 'date').properties.map((property: VocabularyProperty): string => property.name)).toEqual([
    'when',
    'notBefore',
    'notAfter',
  ]);
  expect(entry(tei, 'gap').properties.map((property: VocabularyProperty): string => property.name)).toEqual([
    'reason',
    'unit',
    'quantity',
  ]);
  expect(tei.every((item: AnnotationPreset): boolean => item.properties.length <= 3)).toBe(true);
  expect(
    tei
      .flatMap((item: AnnotationPreset): readonly VocabularyProperty[] => item.properties)
      .some((property: VocabularyProperty): boolean =>
        ['xml:id', 'xml:base', 'selector', 'tei:type', 'ana'].includes(property.name),
      ),
  ).toBe(false);
});

it('uses lean Hildegard annotation types with MISO structural fields and editable choice rules', (): void => {
  for (const type of ['person', 'place', 'event', 'expansion', 'unclear']) expect(entry(atag, type).properties).toEqual([]);

  const emphasised: AnnotationPreset = entry(atag, 'emphasised');

  expect(emphasised.properties).toHaveLength(1);
  expect(emphasised.properties[0]).toMatchObject({
    name: 'subType',
    options: ['rubricated', 'initial', 'underlined', 'italic', 'bold', 'smallCaps'],
  });
  expect(emphasised.properties[0]?.constraints?.[0]?.expression).toEqual({
    enum: ['rubricated', 'initial', 'underlined', 'italic', 'bold', 'smallCaps'],
  });
  expect(entry(atag, 'line').properties.map((property: VocabularyProperty): string => property.name)).toEqual(['page', 'url']);
  expect(entry(atag, 'cell').properties.map((property: VocabularyProperty): string => property.name)).toEqual(['cols', 'rows']);
  expect(entry(atag, 'correction').properties.map((property: VocabularyProperty): string => property.name)).toEqual([
    'subType',
    'originalText',
  ]);
  expect(atag.every((item: AnnotationPreset): boolean => item.properties.length <= 2)).toBe(true);
  expect(new Set(atag.map((item: AnnotationPreset): string => item.type)).size).toBe(atag.length);
});

it('offers a small readable CIDOC selection without importing ontology properties', (): void => {
  expect(cidoc.map((item: AnnotationPreset): string => item.type)).toEqual([
    'person',
    'place',
    'group',
    'event',
    'object',
    'document',
    'material',
    'language',
  ]);
  expect(entry(cidoc, 'person').sourceType).toBe('E21_Person');
  expect(entry(cidoc, 'place').sourceType).toBe('E53_Place');
  expect(cidoc.every((item: AnnotationPreset): boolean => item.properties.length === 0)).toBe(true);
  expect(JSON.stringify(cidoc)).not.toContain('P1_is_identified_by');
});
const REPRESENTATIVE_TYPES: Record<VocabularyId, readonly string[]> = {
  tei: [
    'persName',
    'cell',
    'gap',
    'sent',
    'received',
    'opener',
    'closer',
    'postscript',
    'address',
    'addrLine',
    'g',
    'figure',
    'seal',
    'stamp',
    'watermark',
  ],
  atag: ['person', 'cell', 'emphasised', 'correction'],
  cidoc: ['person', 'place', 'event'],
};

it.each<VocabularyId>(['tei', 'atag', 'cidoc'])(
  'creates representative %s annotation types with valid RAMEN properties',
  (id: VocabularyId): void => {
    const catalogs: Record<VocabularyId, readonly AnnotationPreset[]> = { tei, atag, cidoc };
    const model: RamenModel = RamenModel.create('Vocabulary test');
    const node: Node = model.createNode({ name: 'Annotation', refines: RAMEN_ELEMENT.ANNOTATION }).element;

    for (const type of REPRESENTATIVE_TYPES[id]) {
      const preset: AnnotationPreset = entry(catalogs[id], type);

      model.createAnnotationShape({
        node,
        type,
        properties: preset.properties.map(({ name, typeId, bounds, constraints }: VocabularyProperty): AttributeInput => ({
          name,
          typeId,
          bounds,
          constraints,
        })),
      });
    }

    const result: ReturnType<RamenModel['validate']> = model.validate();

    expect(result.valid, JSON.stringify(result)).toBe(true);
  },
);

it('falls back to English for missing vocabulary translations', (): void => {
  expect(localizedText({ en: 'Person', de: 'Person (DE)' }, 'de')).toBe('Person (DE)');
  expect(localizedText({ en: 'Person' }, 'it')).toBe('Person');
});

it('offers sent and received as correspAction variants with an optional Date', (): void => {
  for (const type of ['sent', 'received']) {
    const annotation: AnnotationPreset = entry(tei, type);

    expect(annotation.sourceType).toBe('correspAction[@type="' + type + '"]');
    expect(annotation.properties).toHaveLength(1);
    expect(annotation.properties[0]?.bounds).toEqual({ lowerBound: 0, upperBound: 1 });

    const model: RamenModel = RamenModel.create('Dates');

    expect(model.getDataType(annotation.properties[0]?.typeId ?? '')?.name).toBe('Date');
  }

  for (const type of ['writingSession', 'div-writingSession', 'transmitted', 'redirected', 'forwarded']) {
    expect(
      tei.some((annotation: AnnotationPreset): boolean => annotation.type === type),
      type,
    ).toBe(false);
  }
});
