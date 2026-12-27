/** GitNexus knows that it could not follow some calls. Then its numbers are a minimum. */
export function MissedCallers({ reasons }: { reasons: string[] }) {
  if (reasons.length === 0) return null
  return (
    <div className="rounded-md border border-(--color-border) bg-(--color-surface) px-3 py-2 text-xs text-(--color-fg)">
      <p>GitNexus could not follow every call to this symbol. There can be more callers, and the risk can be higher.</p>
      <details className="mt-1 text-(--color-fg-muted)">
        <summary className="cursor-pointer hover:text-(--color-fg)">What GitNexus says about it</summary>
        <ul className="mt-1 list-disc space-y-1 break-words pl-4">{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
      </details>
    </div>
  )
}
