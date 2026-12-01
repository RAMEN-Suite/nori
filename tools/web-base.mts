const BASE_PATH_SLASHES_PATTERN: RegExp = /^\/+|\/+$/g;

// Subdirectory deployments need a base path such as /NORI/; an empty path means the domain root.
export const DEFAULT_WEB_BASE_HREF: string = '/NORI/';

/** Normalises a base path to start and end with a slash; an empty value means the site root. */
export function webBaseHref(value: string | undefined = process.env['NORI_BASE_HREF']): string {
  const path: string = (value ?? DEFAULT_WEB_BASE_HREF).trim().replace(BASE_PATH_SLASHES_PATTERN, '');

  return path ? `/${path}/` : '/';
}
