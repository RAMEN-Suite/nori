/** Keep editor shortcuts out of text fields and controls that own keyboard navigation. */
export function isShortcutEventBlocked(event: KeyboardEvent): boolean {
  return (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    (event.target instanceof Element &&
      !!event.target.closest(
        'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], [role="menu"], [role="listbox"], [role="tree"], [role="grid"], [role="tablist"], [role="slider"], [role="spinbutton"], [role="radiogroup"]',
      ))
  );
}
