export interface NotificationMessagePart {
  readonly text: string;
  readonly emphasis: boolean;
  readonly linked: boolean;
}

/** Keeps translated messages as escaped text while marking names and navigation links. */
export function notificationMessageParts(
  message: string,
  emphasis: readonly string[],
  linkLabel?: string,
): readonly NotificationMessagePart[] {
  const markers: readonly string[] = [...new Set([...emphasis, ...(linkLabel ? [linkLabel] : [])])].filter(
    (marker: string): boolean => marker.length > 0,
  );
  const parts: NotificationMessagePart[] = [];
  let offset: number = 0;

  while (offset < message.length) {
    const matches: readonly { marker: string; index: number }[] = markers
      .map((marker: string): { marker: string; index: number } => ({ marker, index: message.indexOf(marker, offset) }))
      .filter((match: { marker: string; index: number }): boolean => match.index >= 0)
      .sort(
        (left: { marker: string; index: number }, right: { marker: string; index: number }): number =>
          left.index - right.index || right.marker.length - left.marker.length,
      );
    const match: { marker: string; index: number } | undefined = matches[0];

    if (!match) {
      parts.push({ text: message.slice(offset), emphasis: false, linked: false });
      break;
    }

    if (match.index > offset) parts.push({ text: message.slice(offset, match.index), emphasis: false, linked: false });

    parts.push({ text: match.marker, emphasis: emphasis.includes(match.marker), linked: match.marker === linkLabel });
    offset = match.index + match.marker.length;
  }

  return parts;
}
