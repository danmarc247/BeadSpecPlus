import { useCallback, useEffect, useRef, useState } from 'react'

/** Insecure browser contexts can omit the clipboard entirely. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function useCopyFeedback(resetMs = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current)
  }, [])

  const copy = useCallback(async (key: string, value: string): Promise<boolean> => {
    const copied = await writeClipboard(value)
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    setCopiedKey(copied ? key : null)
    if (copied) {
      timerRef.current = setTimeout(() => {
        setCopiedKey(null)
        timerRef.current = null
      }, resetMs)
    }
    return copied
  }, [resetMs])

  return { copiedKey, copy }
}
