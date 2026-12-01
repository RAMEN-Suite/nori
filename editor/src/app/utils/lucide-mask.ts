import { type LucideIconData, type LucideIconNode } from '@lucide/angular';

function escapeAttribute(value: unknown): string {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function svgNode(node: LucideIconNode): string {
  const attributes: Readonly<Record<string, unknown>> = node[1];
  const values: string = Object.entries(attributes)
    .filter(([name]: [string, unknown]): boolean => name !== 'key')
    .map(([name, value]: [string, unknown]): string => `${name}="${escapeAttribute(value)}"`)
    .join(' ');

  return `<${node[0]} ${values}>${node[2]?.map(svgNode).join('') ?? ''}</${node[0]}>`;
}

/** Sushi tab labels are text-only; their decorative masks use the installed Lucide data directly. */
export function lucideMask(icon: LucideIconData): string {
  const size: number = icon.size ?? 24;
  const svg: string = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon.node.map(svgNode).join('')}</svg>`;

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
