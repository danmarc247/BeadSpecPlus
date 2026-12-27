import { useState } from 'react'
import { SearchField } from '../shared/SearchField'
import { GLOSSARY, searchGlossary } from '../../../lib/help/gasCityGlossary'

export function Glossary() {
  const [search, setSearch] = useState('')
  const terms = searchGlossary(search)
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Words you will see</h3>
        <SearchField label="Search the words" value={search} onChange={setSearch} />
      </div>
      <p role="status" className="sr-only">{terms.length} of {GLOSSARY.length} words</p>
      {terms.length === 0
        ? <p className="wrap-anywhere py-4 text-sm text-(--color-fg-muted)">No word matches “{search}”. The Gas City documentation may have it.</p>
        : (
          <dl className="gap-x-8 @md:columns-2">
            {terms.map(term => (
              <div key={term.id} className="break-inside-avoid border-b border-(--color-border) py-2.5 text-sm">
                <dt className="font-medium">
                  {term.term}
                  {term.also && <span className="ml-2 text-xs font-normal text-(--color-fg-muted)">{term.also.join(', ')}</span>}
                </dt>
                <dd className="mt-0.5 text-(--color-fg-muted)">{term.meaning}</dd>
              </div>
            ))}
          </dl>
        )}
    </section>
  )
}
