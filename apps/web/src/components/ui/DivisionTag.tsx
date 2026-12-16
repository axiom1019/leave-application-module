/** A division in a table: its short code (AFD, ORD…), with the full name on hover, so tables stay narrow. */
export function DivisionTag({ code, name }: { code: string; name: string }) {
  return <span title={name}>{code || name}</span>;
}
