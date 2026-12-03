import { describe, expect, it } from 'vitest';

import { readJsonFile, takeChosenFile } from './file-input';

describe('file input helpers', (): void => {
  it('takes the chosen file and clears the input', (): void => {
    const file: File = new File(['{}'], 'model.json');
    const input: HTMLInputElement = document.createElement('input');

    input.type = 'file';
    Object.defineProperty(input, 'files', { value: [file] });

    expect(takeChosenFile(input)).toBe(file);
    expect(input.value).toBe('');
  });

  it('reads JSON and rejects invalid contents', async (): Promise<void> => {
    await expect(readJsonFile(new Blob(['{"a":1}']))).resolves.toEqual({ a: 1 });
    await expect(readJsonFile(new Blob(['{']))).rejects.toBeInstanceOf(SyntaxError);
  });
});
