import { type Node, type Relation } from '@ramen-suite/core/model';
import { RamenModel, RAMEN_ELEMENT, type RamenFile } from '@ramen-suite/core/ramen';

/** A valid two-level model whose refined nodes allow two distinct relationship definitions. */
export function ambiguousRelations(): RamenFile {
  const base: RamenModel = RamenModel.create('Relation definitions');
  const text: Node = base.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  const collection: Node = base.createNode({ name: 'Collection', refines: RAMEN_ELEMENT.COLLECTION }).element;
  const partOf: Relation = base.partOf(text, collection).element;

  base.createRelation({
    name: 'CONTAINED_IN',
    refines: partOf.superTypes[0],
    from: { nodeId: text.id },
    to: { nodeId: collection.id },
  });
  const research: RamenModel = RamenModel.createLevel(base.getModel(), 'Research', base.getModels());

  research.createNode({ name: 'Passage', refines: text.id });
  research.createNode({ name: 'Witness', refines: collection.id });

  if (!research.validate().valid) throw new Error('The ambiguous-relation fixture must be valid before testing the editor.');

  return research.export();
}
