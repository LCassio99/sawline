let seq = 0;
/** Client-side key for rows that don't have a database id yet. */
export const newKey = () => `new-${Date.now().toString(36)}-${seq++}`;

export const fmtDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
