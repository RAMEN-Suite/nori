/** Takes the chosen file from a file input & clears it, so the same file can be chosen again. */
export function takeChosenFile(input: HTMLInputElement): File | undefined {
  const file: File | undefined = input.files?.[0];

  input.value = '';

  return file;
}

/** Reads a file as JSON. Rejects with a `SyntaxError` when the contents are not valid JSON. */
export async function readJsonFile(file: Blob): Promise<unknown> {
  return JSON.parse(await file.text());
}
