import { type Model, type Node, type Relation } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel } from '@ramen-suite/core/ramen';

/** Creates a fresh correspondence example with collection and annotation definitions. */
export function createCorrespondenceModel(): Model {
  const edition: RamenModel = RamenModel.create('Correspondence');
  const corpus: Node = edition.createNode({
    name: 'Corpus',
    refines: RAMEN_ELEMENT.COLLECTION,
    description: 'A collection of letters.',
  }).element;
  const letter: Node = edition.createNode({
    name: 'Letter',
    refines: RAMEN_ELEMENT.COLLECTION,
    description: 'A letter in the corpus, with its text and correspondence annotations.',
  }).element;
  const text: Node = edition.createNode({
    name: 'Text',
    refines: RAMEN_ELEMENT.CONTENT,
    description: 'The transcribed text of a letter.',
  }).element;
  const person: Node = edition.createNode({ name: 'Person', refines: RAMEN_ELEMENT.ENTITY }).element;
  const place: Node = edition.createNode({ name: 'Place', refines: RAMEN_ELEMENT.ENTITY }).element;
  const annotation: Node = edition.createNode({
    name: 'Annotation',
    refines: RAMEN_ELEMENT.ANNOTATION,
    description: 'Annotations describing a letter or a passage of its text.',
  }).element;

  edition.createAttribute(text, { name: 'text', typeId: 'String', bounds: { lowerBound: 1, upperBound: 1 } });
  edition.partOf(letter, corpus);
  edition.partOf(text, letter);
  const letterAnnotation: Relation = edition.hasAnnotation(letter, annotation).element;
  const textAnnotation: Relation = edition.hasAnnotation(text, annotation).element;
  const refersToPerson: Relation = edition.refersTo(annotation, person).element;
  const refersToPlace: Relation = edition.refersTo(annotation, place).element;

  createAnnotations(edition, annotation, {
    letter: letterAnnotation,
    text: textAnnotation,
    person: refersToPerson,
    place: refersToPlace,
  });

  return edition.getModel();
}

function createAnnotations(
  edition: RamenModel,
  annotation: Node,
  connections: Readonly<Record<'letter' | 'text' | 'person' | 'place', Relation>>,
): void {
  for (const type of ['sent', 'received']) {
    edition.createAnnotationShape({
      node: annotation,
      type,
      description: type === 'sent' ? 'Who sent the letter, when and from where.' : 'Who received the letter, when and where.',
      properties: [{ name: 'date', typeId: RAMEN_ELEMENT.DATE, bounds: { lowerBound: 0, upperBound: 1 } }],
      relations: [
        { relation: connections.letter, direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } },
        { relation: connections.person, direction: 'outgoing', bounds: { lowerBound: 1, upperBound: -1 } },
        { relation: connections.place, direction: 'outgoing', bounds: { lowerBound: 0, upperBound: 1 } },
      ],
    });
  }

  edition.createAnnotationShape({
    node: annotation,
    type: 'paragraph',
    description: 'A paragraph in the letter text.',
    relations: [{ relation: connections.text, direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } }],
  });

  for (const [type, relation] of [
    ['person', connections.person],
    ['place', connections.place],
  ] as const) {
    edition.createAnnotationShape({
      node: annotation,
      type,
      description: type === 'person' ? 'Mention of a person in the letter text.' : 'Mention of a place in the letter text.',
      relations: [
        { relation: connections.text, direction: 'incoming', bounds: { lowerBound: 1, upperBound: 1 } },
        { relation, direction: 'outgoing', bounds: { lowerBound: 1, upperBound: 1 } },
      ],
    });
  }
}
