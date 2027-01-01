/** Whether a key press belongs to a field, a panel, a dialog or a system shortcut, and not to the reader. */
export function typing(e: KeyboardEvent): boolean {
  return (e.target as Element).matches?.('input:not([type=range]), select, textarea') || (/^(?:Arrow|Page|Home$|End$| $)/.test(e.key) && !!document.querySelector('.panel')) || e.ctrlKey || e.metaKey || e.altKey || !!document.querySelector('dialog[open]');
}
