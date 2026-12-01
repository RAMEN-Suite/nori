/**
 * Base path of the GitHub Pages build. The project page `sebenns.github.io/NORI/` needs `/NORI/`;
 * a custom domain or a user page needs `/`. CI passes the value from `actions/configure-pages` as `NORI_BASE_HREF`.
 * The desktop build keeps `./` from the `production` configuration, because Electron loads `file://` URLs.
 */
export const DEFAULT_WEB_BASE_HREF: string = '/NORI/';

/** Normalises a base path to start and end with a slash; an empty value means the site root. */
export function webBaseHref(value: string | undefined = process.env['NORI_BASE_HREF']): string {
  const path: string = (value ?? DEFAULT_WEB_BASE_HREF).trim().replace(/^\/+|\/+$/g, '');
  return path ? `/${path}/` : '/';
}
