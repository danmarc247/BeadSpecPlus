export type BudgetStatus = 'off' | 'ok' | 'warning' | 'exceeded'

export const BUDGET_WARNING_PERCENT = 80
export const BUDGET_EXCEEDED_PERCENT = 100

export interface BudgetEvaluation {
  status: BudgetStatus
  percentUsed: number
  remainingUsd: number
  overByUsd: number
  dailyBudgetUsd: number | null
  spentUsd: number | null
}

/** Evaluates today's spend against an optional daily USD cap. */
export function evaluateBudget(
  spentUsd: number | null,
  dailyBudgetUsd: number | null,
): BudgetEvaluation {
  if (
    dailyBudgetUsd === null
    || !Number.isFinite(dailyBudgetUsd)
    || dailyBudgetUsd <= 0
    || spentUsd === null
    || !Number.isFinite(spentUsd)
  ) {
    return {
      status: 'off',
      percentUsed: 0,
      remainingUsd: dailyBudgetUsd !== null && Number.isFinite(dailyBudgetUsd) && dailyBudgetUsd > 0 ? dailyBudgetUsd : 0,
      overByUsd: 0,
      dailyBudgetUsd,
      spentUsd,
    }
  }

  const safeSpent = Math.max(0, spentUsd)
  const percentUsed = (safeSpent / dailyBudgetUsd) * 100
  const remainingUsd = Math.max(0, dailyBudgetUsd - safeSpent)
  const overByUsd = Math.max(0, safeSpent - dailyBudgetUsd)
  const status: BudgetStatus = percentUsed >= BUDGET_EXCEEDED_PERCENT
    ? 'exceeded'
    : percentUsed >= BUDGET_WARNING_PERCENT
      ? 'warning'
      : 'ok'

  return {
    status,
    percentUsed,
    remainingUsd,
    overByUsd,
    dailyBudgetUsd,
    spentUsd: safeSpent,
  }
}

/** Returns true when auto-suspend should fire for this city. Who resumes it is not overruled until the next day or another cap. */
export function shouldAutoSuspend(
  cityPath: string,
  status: BudgetStatus,
  autoSuspend: boolean,
  paused: boolean,
  lastSuspendedDate: Record<string, string>,
  key: string,
): boolean {
  if (!cityPath || !key) return false
  if (status !== 'exceeded') return false
  if (!autoSuspend || paused) return false
  return lastSuspendedDate[cityPath] !== key
}

/** What a city is suspended for once: this day and this cap. */
export const capKey = (dailyBudgetUsd: number, now?: Date) => `${todayDateKey(now)} ${dailyBudgetUsd}`

/** Local calendar date key (YYYY-MM-DD). */
export function todayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export type ParsedBudgetInput =
  | { ok: true; value: number | null }
  | { ok: false; error: string }

/** Parses a user-entered USD budget cap; empty input clears the cap. */
export function parseBudgetInput(raw: string): ParsedBudgetInput {
  const trimmed = raw.trim().replace(/^\$/, '').trim()
  if (trimmed === '') return { ok: true, value: null }
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, error: 'Enter a positive USD amount or leave blank to turn off.' }
  }
  return { ok: true, value: Math.round(parsed * 100) / 100 }
}
