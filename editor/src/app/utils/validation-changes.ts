import { type Diagnostic } from '@ramen-suite/core/model';

const DECLARATION_INDEX_PATTERN: RegExp =
  /\/(classifiers|attributes|relations|annotations|properties|literals|constraints)\/\d+(?=\/|$)/gu;
const ANNOTATION_CODE_PREFIX: string = 'RAMEN_ANNOTATION_';

function diagnosticIdentity(issue: Diagnostic): string {
  const path: string | undefined = issue.ref ? issue.path?.replace(DECLARATION_INDEX_PATTERN, '/$1/*') : issue.path;

  return JSON.stringify([issue.code, issue.ref, path, issue.message]);
}

/** Compare one validation root at a time: Core stops before checking annotations when an earlier stage fails. */
export function introducedValidationIssues(
  previous: readonly Diagnostic[],
  current: readonly Diagnostic[],
): readonly Diagnostic[] {
  const errors: readonly Diagnostic[] = previous.filter((issue: Diagnostic): boolean => issue.severity === 'error');
  const identities: ReadonlySet<string> = new Set(errors.map(diagnosticIdentity));
  const annotationsWereHidden: boolean = errors.some(
    (issue: Diagnostic): boolean => !issue.code.startsWith(ANNOTATION_CODE_PREFIX),
  );

  return current.filter(
    (issue: Diagnostic): boolean =>
      issue.severity === 'error' &&
      !identities.has(diagnosticIdentity(issue)) &&
      !(annotationsWereHidden && issue.code.startsWith(ANNOTATION_CODE_PREFIX)),
  );
}
