/**
 * Announces a list's result, such as `Showing 26–29 of 29` or a search that matched nothing, to
 * screen readers without moving focus. Keep it mounted while the list is, and change only its
 * text: a status region rendered together with its first text is not announced.
 */
export function ListResultsStatus({ children }: { children: string }) {
  return (
    <p role="status" className="sr-only">
      {children}
    </p>
  )
}
