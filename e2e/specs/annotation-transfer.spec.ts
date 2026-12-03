import { readFile } from 'node:fs/promises';

import { type Download, type FileChooser, type JSHandle, type Locator, type Page } from '@playwright/test';
import { type Attribute, type Classifier, type Node } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT, RamenModel, type AnnotationShape, type RamenFile } from '@ramen-suite/core/ramen';

import { createCorrespondenceModel } from '../../editor/src/app/examples/correspondence';
import { type AnnotationDefinitions, type TransferAnnotation } from '../../editor/src/app/utils/annotations/definitions';
import { readAnnotationFile } from '../../editor/src/app/utils/annotations/file';
import { applyAnnotationImport } from '../../editor/src/app/utils/annotations/import';
import { expect, test } from '../support/console-guard';
import { chooseProjectFile, configureApp, createExample, createProject, openNode } from '../support/workspace';

interface AnnotationDownload extends AnnotationDefinitions {
  readonly document: RamenFile;
}

function vocabularyFile(definitions: AnnotationDefinitions): RamenFile {
  const draft: RamenModel = RamenModel.create('Annotation vocabulary');

  for (const annotation of definitions.annotations)
    applyAnnotationImport(draft, RAMEN_ELEMENT.ANNOTATION, annotation, definitions.dataTypes);

  return draft.export();
}

const imported: RamenFile = vocabularyFile({
  dataTypes: [],
  annotations: [
    { type: 'review', properties: [{ name: 'note', type: 'String', bounds: { lowerBound: 0, upperBound: 1 } }] },
    {
      type: 'sent',
      description: 'Imported sending action.',
      properties: [
        { name: 'sequence', type: 'Integer', bounds: { lowerBound: 0, upperBound: 1 } },
        { name: 'note', type: 'String', bounds: { lowerBound: 0, upperBound: 1 } },
      ],
    },
  ],
});

async function openTransfer(page: Page, editor: Locator, mode: 'Import' | 'Export'): Promise<Locator> {
  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  const addPosition: number = await editor
    .getByRole('button', { name: 'Create annotation', exact: true })
    .evaluate((element: HTMLElement): number => element.getBoundingClientRect().left);
  const menu: Locator = editor.getByRole('button', { name: 'Transfer annotations', exact: true });

  expect(await menu.evaluate((element: HTMLElement): number => element.getBoundingClientRect().left)).toBeGreaterThan(
    addPosition,
  );
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Import annotations', exact: true }).locator('svg')).toHaveCount(1);
  await expect(page.getByRole('menuitem', { name: 'Export annotations', exact: true }).locator('svg')).toHaveCount(1);
  await page.getByRole('menuitem', { name: `${mode} annotations`, exact: true }).click();

  const dialog: Locator = page.getByRole('dialog', { name: `${mode} annotations`, exact: true });

  await expect(dialog).toBeVisible();

  return dialog;
}

async function loadFile(dialog: Locator, input: unknown): Promise<void> {
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: 'annotations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(input)) });
}

async function expectOriginalSent(editor: Locator): Promise<void> {
  await editor.getByRole('button', { name: 'sent', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Property name', exact: true })).toHaveValue('date');
  await expect(
    editor.getByRole('region', { name: /^Annotates\b/ }).getByRole('button', { name: 'Letter', exact: true }),
  ).toBeVisible();
}

async function downloadAnnotations(page: Page, dialog: Locator): Promise<AnnotationDownload> {
  await page.evaluate((): void => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
  });
  await expect(dialog.locator('footer').getByRole('button')).toHaveCount(2);
  const pending: Promise<Download> = page.waitForEvent('download');

  await dialog.getByRole('button', { name: 'Export annotations', exact: true }).click();
  const download: Download = await pending;
  const path: string | null = await download.path();

  if (!path) throw new Error('Missing annotation export.');

  const input: unknown = JSON.parse(await readFile(path, 'utf8'));

  const draft: RamenModel = RamenModel.import(input);

  expect(input).not.toHaveProperty('format');
  expect(input).not.toHaveProperty('version');
  expect(draft.getModel().relations).toEqual([]);
  expect(draft.getAnnotationShapes().every((shape: AnnotationShape): boolean => !shape.relations.length)).toBe(true);

  return { ...readAnnotationFile(input), document: draft.export() };
}

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
  await createExample(page);
});

test('exports selected annotation names and properties without relationships or source model identities', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await page.addInitScript((): void => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
  });
  await page.evaluate((): void => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
  });
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Export');

  for (const name of ['received', 'paragraph', 'person', 'place'])
    await dialog.getByRole('button', { name: `Select ${name}`, exact: true }).click();

  const file: AnnotationDownload = await downloadAnnotations(page, dialog);

  expect(file.annotations.map((annotation: AnnotationDownload['annotations'][number]): string => annotation.type)).toEqual([
    'sent',
  ]);
  expect(file.annotations[0]?.properties).toMatchObject([{ name: 'date', type: 'Date' }]);
  expect(file.annotations[0]?.description).toBeTruthy();
  expect(file.annotations[0]).not.toHaveProperty('relations');
  expect(file.annotations[0]).not.toHaveProperty('annotationId');
});

test('adds a type and replaces an existing type with empty relationships, with separate undo steps', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await expectOriginalSent(editor);
  const dialog: Locator = await openTransfer(page, editor, 'Import');

  await loadFile(dialog, imported);
  await expect(dialog.getByRole('button', { name: 'Add review', exact: true })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Replace sent', exact: true })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Add review', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Replace sent', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Replace sent', exact: true })).toContainText('sequence, note');
  await expect(
    dialog.getByRole('button', { name: 'Replace sent', exact: true }).locator('svg[lucideTriangleExclamationPoint]'),
  ).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Replace sent', exact: true }).locator('.transfer-status').hover();

  await expect(page.getByRole('tooltip')).toHaveText('Existing annotation will be replaced.');
  await expect(dialog.getByRole('button', { name: 'Import & replace', exact: true }).locator('svg[lucideRefreshCw]')).toHaveCount(
    1,
  );
  await dialog.getByRole('button', { name: 'Import & replace', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await editor.getByRole('button', { name: 'sent', exact: true }).click();

  await expect(editor.getByRole('textbox', { name: 'Property name', exact: true }).first()).toHaveValue('sequence');
  await expect(editor.getByRole('textbox', { name: 'Description (optional)', exact: true })).toHaveValue(
    'Imported sending action.',
  );
  await expect(editor.locator('[data-shape-property]').getByRole('combobox').first()).toHaveValue('Integer');
  await expect(editor.locator('nori-annotation-rule-row')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Undo change', exact: true }).click();

  await expectOriginalSent(editor);
  await expect(editor.getByRole('button', { name: 'review', exact: true })).toBeVisible();
  await editor.getByRole('button', { name: 'Undo change', exact: true }).click();

  await expect(editor.getByRole('button', { name: 'review', exact: true })).toHaveCount(0);
});

test('rejects foreign files and unresolved Core property references', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Import');

  await loadFile(dialog, { annotations: [] });

  await expect(dialog.getByRole('alert')).toContainText('does not contain supported annotations');
  await expect(dialog.getByRole('button', { name: /^Add / })).toHaveCount(0);
  const broken: RamenFile = structuredClone(imported);
  const property: Attribute | undefined = broken.annotations[0]?.properties[0];

  if (!property) throw new Error('Missing fixture property.');

  property.typeId = 'missing_type_0123456789';
  await loadFile(dialog, broken);

  await expect(dialog.getByRole('alert')).toContainText('does not contain supported annotations');
  await expect(dialog.getByRole('list', { name: 'Annotations', exact: true }).getByRole('button')).toHaveCount(0);
});

test('keeps the import dialog within the viewport after reading a file', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Import');

  await expect(dialog).toBeVisible();
  const height: number = await dialog.evaluate((element: HTMLElement): number => element.getBoundingClientRect().height);

  await loadFile(dialog, imported);
  await expect(dialog.getByRole('button', { name: 'Add review', exact: true })).toBeVisible();
  const bounds: { top: number; bottom: number; height: number; viewport: number } = await dialog.evaluate(
    (element: HTMLElement): { top: number; bottom: number; height: number; viewport: number } => {
      const rect: DOMRect = element.getBoundingClientRect();

      return { top: rect.top, bottom: rect.bottom, height: rect.height, viewport: window.innerHeight };
    },
  );

  expect(bounds.top).toBeGreaterThanOrEqual(16);
  expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewport - 16);
  expect(Math.abs(bounds.height - height)).toBeLessThanOrEqual(1);
  await expect(dialog.locator('footer').getByRole('button', { name: 'Import & replace', exact: true })).toBeInViewport();
});

function scrollableAnnotations(): RamenFile {
  const model: RamenModel = RamenModel.load(createCorrespondenceModel());
  const owner: Node | undefined = model
    .getModel()
    .classifiers.find((item: Classifier): item is Node => item.kind === 'Node' && item.name === 'Annotation');

  if (!owner) throw new Error('Missing fixture annotation node.');

  for (let index: number = 0; index < 30; index++)
    model.createAnnotationShape({
      node: owner,
      type: `custom-${index}`,
      properties: [{ name: 'note', typeId: 'String', bounds: { lowerBound: 0, upperBound: 1 } }],
      relations: [],
    });

  return model.export();
}

interface ScrollFrameLayout {
  readonly frameWidth: number;
  readonly frameTop: number;
  readonly frameBottom: number;
  readonly hintWidth: number;
  readonly hintHeight: number;
  readonly hintTop: number;
  readonly hintBottom: number;
  readonly scrollHeight: number;
  readonly scrollRight: number;
  readonly frameRight: number;
  readonly contentHeight: number;
}

async function expectScrollFrame(frame: Locator): Promise<void> {
  const layout: ScrollFrameLayout = await frame.evaluate((element: HTMLElement): ScrollFrameLayout => {
    const scroll: HTMLElement | null = element.querySelector('[noriScrollOverflow]');
    const hint: HTMLElement | null = element.querySelector('nori-scroll-hints');

    if (!scroll || !hint) throw new Error('Missing scroll surface or hints.');

    const bounds: DOMRect = element.getBoundingClientRect();
    const hints: DOMRect = hint.getBoundingClientRect();

    return {
      frameWidth: bounds.width,
      frameTop: bounds.top,
      frameBottom: bounds.bottom,
      hintWidth: hints.width,
      hintHeight: hints.height,
      hintTop: hints.top,
      hintBottom: hints.bottom,
      scrollHeight: scroll.clientHeight,
      contentHeight: scroll.scrollHeight,
      scrollRight: scroll.getBoundingClientRect().right,
      frameRight: bounds.right,
    };
  });

  expect(layout.contentHeight).toBeGreaterThan(layout.scrollHeight);
  expect(layout.hintHeight).toBeGreaterThanOrEqual(layout.scrollHeight - 1);
  expect(layout.hintWidth).toBeGreaterThanOrEqual(layout.frameWidth - 2);
  expect(layout.hintTop).toBeGreaterThanOrEqual(layout.frameTop);
  expect(layout.hintBottom).toBeLessThanOrEqual(layout.frameBottom);
  expect(layout.frameRight - layout.scrollRight).toBeLessThanOrEqual(1);
}

test('toggles export rows by clicking anywhere & keeps scroll hints inside the frame', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await chooseProjectFile(page, {
    name: 'many-annotations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(scrollableAnnotations())),
  });
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Export');
  const row: Locator = dialog.getByRole('list', { name: 'Annotations', exact: true }).getByRole('button').first();

  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await row.click({ position: { x: 8, y: 8 } });

  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await expectScrollFrame(dialog.locator('.transfer-frame'));
  await expect(dialog.locator('.scroll-hint-down')).toHaveClass(/is-visible/);
  await expect(dialog.locator('.scroll-hint-up')).not.toHaveClass(/is-visible/);
  await dialog.locator('[noriScrollOverflow]').evaluate((element: HTMLElement): void => {
    element.scrollTop = element.scrollHeight;
  });

  await expect(dialog.locator('.scroll-hint-up')).toHaveClass(/is-visible/);
  await expect(dialog.locator('.scroll-hint-down')).not.toHaveClass(/is-visible/);
});

function annotationsWithCustomType(): RamenFile {
  const model: RamenModel = RamenModel.load(createCorrespondenceModel());
  const owner: Node | undefined = model
    .getModel()
    .classifiers.find((item: Classifier): item is Node => item.kind === 'Node' && item.name === 'Annotation');

  if (!owner) throw new Error('Missing fixture annotation node.');

  const typeId: string = model.createDataType({ name: 'PrivateDate', baseType: 'String' }).element.id;

  model.createDataType({ name: 'UnusedType', baseType: 'Integer' });

  model.createAnnotationShape({
    node: owner,
    type: 'custom-type',
    description: 'A reusable annotation.',
    properties: [
      { name: 'projectOnly', typeId, bounds: { lowerBound: 0, upperBound: 1 } },
      { name: 'note', typeId: 'String', bounds: { lowerBound: 0, upperBound: 1 } },
    ],
    relations: [],
  });

  return model.export();
}

async function expectCustomTypeImport(page: Page, file: RamenFile): Promise<void> {
  await createProject(page, 'Annotation import target', true);
  const targetEditor: Locator = await openNode(page, 'Annotation');
  const importDialog: Locator = await openTransfer(page, targetEditor, 'Import');

  await loadFile(importDialog, file);
  await expect(importDialog.getByRole('list', { name: 'Annotations', exact: true }).getByRole('button')).toHaveCount(1);
  await expect(importDialog.getByRole('button', { name: 'Add custom-type', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await importDialog.locator('.nori-dialog-actions').getByRole('button', { name: 'Import annotations', exact: true }).click();
  await targetEditor.getByRole('button', { name: 'custom-type', exact: true }).click();

  await expect(targetEditor.getByRole('textbox', { name: 'Property name', exact: true }).first()).toHaveValue('projectOnly');
  await expect(targetEditor.locator('[data-shape-property]').first().getByRole('combobox')).toHaveValue('PrivateDate');
  await targetEditor.getByRole('button', { name: 'Undo change', exact: true }).click();

  await expect(targetEditor.getByRole('button', { name: 'custom-type', exact: true })).toHaveCount(0);
  await targetEditor.getByRole('button', { name: 'Redo change', exact: true }).click();
  await targetEditor.getByRole('button', { name: 'custom-type', exact: true }).click();

  await expect(targetEditor.locator('[data-shape-property]').first().getByRole('combobox')).toHaveValue('PrivateDate');
  await page.reload();
  const reloaded: Locator = await openNode(page, 'Annotation');

  await reloaded.getByRole('button', { name: 'Annotations', exact: true }).click();
  await reloaded.getByRole('button', { name: 'custom-type', exact: true }).click();

  await expect(reloaded.locator('[data-shape-property]').first().getByRole('combobox')).toHaveValue('PrivateDate');
}

test('exports all properties and automatically bundles their required custom data types', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await chooseProjectFile(page, {
    name: 'custom-types.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(annotationsWithCustomType())),
  });
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Export');

  for (const name of ['sent', 'received', 'paragraph', 'person', 'place'])
    await dialog.getByRole('button', { name: `Select ${name}`, exact: true }).click();

  const file: AnnotationDownload = await downloadAnnotations(page, dialog);

  expect(file.annotations).toHaveLength(1);
  expect(file.annotations[0]).toMatchObject({
    type: 'custom-type',
    description: 'A reusable annotation.',
    properties: [
      { name: 'projectOnly', type: 'PrivateDate' },
      { name: 'note', type: 'String' },
    ],
  });
  expect(file.annotations[0]?.properties).toHaveLength(2);
  expect(file.dataTypes).toMatchObject([{ name: 'PrivateDate', baseType: 'String' }]);
  expect(file.dataTypes).toHaveLength(1);

  await expectCustomTypeImport(page, file.document);
});

function annotationsWithInheritance(): RamenFile {
  const model: RamenModel = RamenModel.load(createCorrespondenceModel());
  const owner: Node | undefined = model
    .getModel()
    .classifiers.find((item: Classifier): item is Node => item.kind === 'Node' && item.name === 'Annotation');

  if (!owner) throw new Error('Missing fixture annotation node.');

  const refined: Node = model.createNode({ name: 'LetterNote', refines: owner }).element;

  model.createAnnotationShape({ node: refined, type: 'note', relations: [] });

  return model.export();
}

test('exports inherited annotations together with locally defined annotations', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await chooseProjectFile(page, {
    name: 'inherited-annotations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(annotationsWithInheritance())),
  });
  const editor: Locator = await openNode(page, 'LetterNote');
  const dialog: Locator = await openTransfer(page, editor, 'Export');
  const names: readonly string[] = ['note', 'paragraph', 'person', 'place', 'received', 'sent'];

  await expect(dialog.getByRole('button', { pressed: true })).toHaveCount(names.length);
  const file: AnnotationDownload = await downloadAnnotations(page, dialog);

  expect(file.annotations.map((annotation: AnnotationDownload['annotations'][number]): string => annotation.type).sort()).toEqual(
    names,
  );
  expect(
    file.annotations.find((annotation: AnnotationDownload['annotations'][number]): boolean => annotation.type === 'sent')
      ?.properties,
  ).toMatchObject([{ name: 'date', type: 'Date' }]);
});

test('keeps the import dialog closed after importing and after reopening with animations', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await configureApp(page, { animations: true });
  await page.reload();
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Import');

  await loadFile(dialog, imported);
  await dialog.locator('footer').getByRole('button', { name: 'Import & replace', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'review', exact: true })).toBeVisible();
  const reopened: Locator = await openTransfer(page, editor, 'Import');

  await expect(reopened.locator('.transfer-file')).toBeVisible();
  await expect(reopened.getByRole('button', { pressed: true })).toHaveCount(0);
  await reopened.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(reopened).toHaveCount(0);

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'Transfer annotations', exact: true })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

test('keeps export open when the save picker is cancelled and closes after a successful download', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Export');

  await dialog.getByRole('button', { name: 'Deselect all', exact: true }).click();
  await dialog.getByRole('button', { name: 'Select sent', exact: true }).click();
  await page.evaluate((): void => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: (): Promise<FileSystemFileHandle> => Promise.reject(new DOMException('Cancelled by the user', 'AbortError')),
    });
  });
  await dialog.getByRole('button', { name: 'Export annotations', exact: true }).click();

  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Export annotations', exact: true })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Select sent', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  const file: AnnotationDownload = await downloadAnnotations(page, dialog);

  expect(file.annotations.map((annotation: AnnotationDownload['annotations'][number]): string => annotation.type)).toEqual([
    'sent',
  ]);
  await expect(dialog).toHaveCount(0);
});

test('blocks conflicting bundled data types without adding extra type rows', async ({ page }: { page: Page }): Promise<void> => {
  await chooseProjectFile(page, {
    name: 'custom-types.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(annotationsWithCustomType())),
  });
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Import');
  const file: RamenFile = vocabularyFile({
    dataTypes: [{ name: 'PrivateDate', baseType: 'Integer' }],
    annotations: [
      { type: 'otherCustom', properties: [{ name: 'value', type: 'PrivateDate', bounds: { lowerBound: 0, upperBound: 1 } }] },
      { type: 'portable', properties: [] },
    ],
  });

  await loadFile(dialog, file);

  await expect(dialog.getByRole('list', { name: 'Annotations', exact: true }).getByRole('button')).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: 'Add otherCustom', exact: true })).toBeDisabled();
  await expect(
    dialog.getByText('Data type has a different definition: PrivateDate. Rename the existing type first.', { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Add portable', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.locator('footer').getByRole('button', { name: 'Import annotations', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'portable', exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'otherCustom', exact: true })).toHaveCount(0);
});

test('opens an exported annotation vocabulary as a regular Nori model', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Export');
  const exported: AnnotationDownload = await downloadAnnotations(page, dialog);

  await chooseProjectFile(page, {
    name: 'annotation-vocabulary.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported.document)),
  });
  const vocabulary: Locator = await openNode(page, 'Annotation');

  await vocabulary.getByRole('button', { name: 'Annotations', exact: true }).click();
  await expect(vocabulary.getByRole('button', { name: 'sent', exact: true })).toBeVisible();
  await expect(vocabulary.getByRole('button', { name: 'received', exact: true })).toBeVisible();
  await vocabulary.getByRole('button', { name: 'sent', exact: true }).click();

  await expect(vocabulary.getByRole('textbox', { name: 'Property name', exact: true }).first()).toHaveValue('date');
  await expect(vocabulary.locator('nori-annotation-rule-row')).toHaveCount(0);
});

test('opens the file picker from the whole drop zone without a separate button', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Import');
  const zone: Locator = dialog.locator('.transfer-file');

  await expect(zone.locator('button')).toHaveCount(0);
  const choosing: Promise<FileChooser> = page.waitForEvent('filechooser');

  await zone.click({ position: { x: 8, y: 8 } });
  const chooser: FileChooser = await choosing;

  await chooser.setFiles({
    name: 'annotations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(imported)),
  });

  await expect(zone).toHaveCount(0);
  await expect(dialog.getByRole('button', { pressed: true })).toHaveCount(2);
  await expect(dialog.getByRole('searchbox', { name: 'Find an annotation…', exact: true })).toBeVisible();
});

test('accepts annotation files dropped into the picker', async ({ page }: { page: Page }): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');
  const dialog: Locator = await openTransfer(page, editor, 'Import');
  const zone: Locator = dialog.locator('.transfer-file');
  const file: RamenFile = vocabularyFile({
    dataTypes: [],
    annotations: ['zeta', 'sent', 'Alpha', 'beta'].map((type: string): TransferAnnotation => ({ type, properties: [] })),
  });
  const dropping: JSHandle<DataTransfer> = await page.evaluateHandle((contents: string): DataTransfer => {
    const transfer: DataTransfer = new DataTransfer();

    transfer.items.add(new File([contents], 'annotations.json', { type: 'application/json' }));

    return transfer;
  }, JSON.stringify(file));

  await zone.dispatchEvent('dragenter', { dataTransfer: dropping });
  await zone.dispatchEvent('drop', { dataTransfer: dropping });
  await dropping.dispose();

  await expect(dialog.getByRole('button', { pressed: true })).toHaveCount(4);
  await expect(dialog.getByRole('button', { name: 'Add Alpha', exact: true })).toBeVisible();
});

async function requestDeleteAll(editor: Locator, page: Page): Promise<Locator> {
  await editor.getByRole('button', { name: 'Transfer annotations', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Remove annotations', exact: true }).click();

  return page.getByRole('dialog', { name: 'Remove annotations?', exact: true });
}

test('confirms deleting all local annotations, supports cancellation and restores them in one undo step', async ({
  page,
}: {
  page: Page;
}): Promise<void> => {
  const editor: Locator = await openNode(page, 'Annotation');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  const rows: Locator = editor.locator('[data-shape-id]');

  await expect(rows.first()).toBeVisible();
  const count: number = await rows.count();

  expect(count).toBeGreaterThan(1);
  const cancelled: Locator = await requestDeleteAll(editor, page);

  await expect(cancelled.locator('strong')).toHaveText(`${count} annotations`);
  await cancelled.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(rows).toHaveCount(count);
  const confirmed: Locator = await requestDeleteAll(editor, page);

  const deleting: Locator = confirmed.getByRole('button', { name: 'Remove annotations', exact: true });

  await deleting.click();
  await expect(confirmed).toHaveCount(0);
  await expect(rows).toHaveCount(0);
  await editor.getByRole('button', { name: 'Undo change', exact: true }).click();

  await expect(rows).toHaveCount(count);
  await editor.getByRole('button', { name: 'Redo change', exact: true }).click();
  await expect(rows).toHaveCount(0);
  await page.reload();
  const reopened: Locator = await openNode(page, 'Annotation');

  await reopened.getByRole('button', { name: 'Annotations', exact: true }).click();
  await expect(reopened.getByRole('button', { name: 'Transfer annotations', exact: true })).toBeVisible();
  await expect(reopened.locator('[data-shape-id]')).toHaveCount(0);
});

test('preserves inherited annotations when deleting local annotations', async ({ page }: { page: Page }): Promise<void> => {
  await chooseProjectFile(page, {
    name: 'inherited-annotations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(annotationsWithInheritance())),
  });
  const editor: Locator = await openNode(page, 'LetterNote');

  await editor.getByRole('button', { name: 'Annotations', exact: true }).click();
  await expect(editor.locator('[data-shape-id]')).toHaveCount(6);
  const dialog: Locator = await requestDeleteAll(editor, page);

  await expect(dialog.locator('strong')).toHaveText('1 annotation');
  await expect(dialog).toContainText('Inherited annotations');
  await dialog.getByRole('button', { name: 'Remove annotations', exact: true }).click();

  await expect(editor.locator('[data-shape-id]')).toHaveCount(5);
  await expect(editor.getByRole('button', { name: 'note', exact: true })).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'sent', exact: true })).toBeVisible();
  await editor.getByRole('button', { name: 'Transfer annotations', exact: true }).click();

  await expect(page.getByRole('menuitem', { name: 'Remove annotations', exact: true })).toBeDisabled();
});
