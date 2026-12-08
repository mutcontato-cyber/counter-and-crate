/** Partial delivery problems are internal occurrences, never fiscal repudiation. */
export function invoiceProblemEvent(choice: string): '210220'|'210240'|null {
  return choice==='unknown'?'210220':choice==='refused'?'210240':null;
}