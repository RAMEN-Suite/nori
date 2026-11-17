import { DataTypes, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type RamenFile } from '@ramen-suite/core/ramen';
import { describe, expect, it } from 'vitest';
import { readProjectForEditing, type ImportedProject } from './project-import';

function makeImportFile(): RamenFile {
  const model: RamenModel = RamenModel.create('Letter Edition');
  const text: Node = model.createNode({ name: 'Text', refines: RAMEN_ELEMENT.CONTENT }).element;
  model.createAttribute(text, { name: 'source', typeId: DataTypes.String });
  model.createAttribute(text, { name: 'sourceUrl', typeId: DataTypes.String });
  return model.export({ name: 'Test project', description: 'A project for import tests.' });
}

describe('Project import', (): void => {
  it('preserves the model and project metadata on a valid round trip', (): void => {
    const validFile: RamenFile = makeImportFile();
    const project: ImportedProject = readProjectForEditing(validFile);
    const model: RamenModel = RamenModel.load(
      project.root,
      project.models.filter((entry): boolean => entry.id !== project.root.id),
    );
    expect(model.export(project.project)).toEqual(RamenModel.import(validFile).export(project.project));
  });

  it('opens semantic errors for repair without changing the source file', (): void => {
    const duplicateProperty: RamenFile = makeImportFile();
    const textEntry: RamenFile['classifiers'][number] | undefined = duplicateProperty.classifiers.find(
      (entry): boolean => entry.modelId === duplicateProperty.id && entry.name === 'Text',
    );
    if (textEntry?.kind !== 'Node' || !textEntry.attributes[1]) throw new Error('Expected two properties on Text.');
    textEntry.attributes[1].name = 'source';
    const before: unknown = structuredClone(duplicateProperty);
    const project: ImportedProject = readProjectForEditing(duplicateProperty);
    const model: RamenModel = RamenModel.load(
      project.root,
      project.models.filter((entry): boolean => entry.id !== project.root.id),
    );
    expect(model.validate().valid).toBe(false);
    const text: Node | undefined = model
      .getModel()
      .classifiers.find((node): node is Node => node.kind === 'Node' && node.name === 'Text');
    const duplicate: string | undefined = text?.attributes[1]?.id;
    if (!text || !duplicate) throw new Error('Expected the duplicate property in the fixture.');
    model.updateAttribute(text.id, duplicate, { name: 'sourceUrl' });
    expect(model.validate().valid).toBe(true);
    expect(duplicateProperty).toEqual(before);
  });

  it('rejects a structurally invalid file', (): void => {
    expect((): ImportedProject => readProjectForEditing({ ...makeImportFile(), classifiers: null })).toThrow(/array/);
  });
});
