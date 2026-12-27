import { useMemo, useState } from 'react'
import { usePlanDocument } from '../../hooks/usePlanDocument'
import { matchChecklist } from '../../lib/openspec/checklist'
import { statusLabel } from '../../lib/status'
import { ChecklistFinder } from '../openspec/ChecklistFinder'
import { useOpenTask } from '../../hooks/useOpenTask'
import { Button } from '../ui/Button'

interface Props {
  project: string
  change: string
  files: string[]
  title: string
  labels: string[]
  status: string
}

export function ChecklistComparison({ project, change, files, title, labels, status }: Props) {
  const { openDoc } = useOpenTask()
  const [selected, setSelected] = useState(files[0])
  const file = files.includes(selected) ? selected : files[0]
  const [checked, setChecked] = useState(false)
  const { data, isFetching, isError, refetch } = usePlanDocument(project, change, file, checked)
  const match = useMemo(() => checked && data != null ? matchChecklist([data], title, labels) : null,
    [checked, data, title, labels])

  return (
    <div className="space-y-2 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2">
        {files.length > 1 && (
          <select aria-label="Task file" value={file}
            className="min-h-11 min-w-0 max-w-full rounded border border-(--color-border-control) bg-(--color-surface) px-2 text-base"
            onChange={event => { setSelected(event.target.value); setChecked(false) }}>
            {files.map(path => <option key={path} value={path}>{path}</option>)}
          </select>
        )}
        <Button size="sm" className="min-h-11" disabled={checked && isFetching}
          onClick={() => checked ? void refetch() : setChecked(true)}>
          {!checked ? 'Check task status' : isFetching ? 'Checking…' : isError ? 'Retry' : 'Check again'}
        </Button>
        {checked && data != null && !isError && (
          <ChecklistFinder file={file} data={data} onChoose={line => openDoc(change, file, line)} />
        )}
      </div>
      {checked && !isFetching && (isError ? (
        <p role="alert">Could not read {file}.</p>
      ) : match && (
        <div role="status" className="space-y-1 rounded border border-(--color-border) bg-(--color-surface) p-3">
          {match.kind === 'found' ? (
            <>
              <Button variant="link" size="sm" className="h-auto min-h-11 max-w-full px-0 text-left whitespace-normal"
                onClick={() => openDoc(change, file, match.line)}>{file}, line {match.line}</Button>
              <p>{match.text}</p>
              <p>Issue · {statusLabel(status)} · Task {match.checked ? 'checked' : 'unchecked'}</p>
              {match.checked !== (status === 'closed') && (
                <p className="text-(--color-warning-fg)">{match.checked
                  ? 'The plan marks this task complete, but the issue is still open.'
                  : 'The issue is closed, but the task is still unchecked.'}</p>
              )}
            </>
          ) : match.kind === 'ambiguous'
            ? 'More than one task or task number matches. Check the file before deciding.'
            : 'No matching task in this file. Check the task number or title.'}
        </div>
      ))}
    </div>
  )
}
