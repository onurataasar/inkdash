/** The storage calls the page may make; main and preload share this list. */
export const STORE_METHODS = ['list', 'add', 'content', 'original', 'asset', 'update', 'remove', 'loadSettings', 'saveSettings',
  'notes', 'saveNotes', 'reading', 'addReading'] as const;
