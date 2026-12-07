import { projectTypes } from '@/features/projects/types/projectOptions'
import { TemplateEditor } from '@/features/templates/components/TemplateEditor'
import { TemplatePreview } from '@/features/templates/components/TemplatePreview'
import { TemplateSymbol } from '@/features/templates/components/TemplateSymbol'
import type {
  TemplateCardData,
  TemplateDefinition,
} from '@/features/templates/types/template.types'
import { useData } from '@/services/api/resourceApi'
import {
  Empty,
  ErrorNotice,
  Field,
  Heading,
  QueryState,
} from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { useState } from 'react'
import { Notice } from '@/shared/components/Feedback'
import { Link } from 'react-router'
import { filterTemplates } from './filterTemplates'

export function TemplatesPage() {
  const { id, base, owner } = useWorkspace()
  const query = useData<{ data: TemplateCardData[] }>(
    `workspaces/${id}/templates`,
  )
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const [industry, setIndustry] = useState('')
  const [preview, setPreview] = useState('')
  const [editing, setEditing] = useState('')
  const detail = useData<{ definition: TemplateDefinition }>(
    preview ? `workspaces/${id}/template-versions/${preview}` : '',
  )
  const command = useCommand()
  const [message, setMessage] = useState('')
  const [library, setLibrary] = useState('builtin')
  const selected = query.data?.data.find((t) => t.versionId === preview)
  const libraryTemplates = (query.data?.data || []).filter((t) =>
    library === 'builtin' ? t.isBuiltin : !t.isBuiltin,
  )
  const filtered = filterTemplates(libraryTemplates, search, type, industry)
  return (
    <>
      {selected ? (
        <>
          <button
            className="back-link"
            onClick={() => {
              setPreview('')
              setEditing('')
              setMessage('')
            }}
          >
            Templates / {selected.industry.replaceAll('_', ' ')}
          </button>
          <Heading
            title={selected.title}
            description="Collect all the content you need from your client. Explore the sections, questions and examples in this template."
          >
            {owner && (
              <Link
                className="primary-button"
                to={`${base}/projects/new?type=${selected.projectType}&template=${selected.versionId}`}
              >
                Use this template
              </Link>
            )}
          </Heading>
          <QueryState query={detail}>
            {detail.data && (
              <TemplatePreview
                key={preview}
                definition={detail.data.definition}
              />
            )}
          </QueryState>
          <div className="actions template-actions">
            {owner && !selected.isBuiltin && (
              <button
                className="secondary-button"
                onClick={() => setEditing(selected.id)}
              >
                Edit workspace template
              </button>
            )}
            {owner && detail.data && selected.isBuiltin && (
              <p className="max-w-sm text-xs leading-5 text-slate-600">
                Save a separate, editable version under My templates. Your
                current projects and the original template will not change.
              </p>
            )}
            {owner && detail.data && selected.isBuiltin && (
              <button
                className="secondary-button"
                disabled={command.pending}
                onClick={async () => {
                  if (
                    await command.run(`workspaces/${id}/templates`, {
                      definition: {
                        ...detail.data!.definition,
                        title: `${selected.title} — workspace copy`,
                      },
                    })
                  )
                    setMessage(
                      'Saved to My templates. You can edit your copy without changing the built-in template.',
                    )
                }}
              >
                Save an editable copy
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <Heading
            title="Project templates"
            description="Reusable starting structures for new projects. Your live client work is in Projects."
          />
          <nav className="reference-tabs" aria-label="Template library">
            {[
              ['builtin', 'Built-in templates'],
              ['workspace', 'My templates'],
            ].map(([key, label]) => (
              <button
                key={key}
                className={library === key ? 'active' : ''}
                aria-pressed={library === key}
                onClick={() => {
                  setLibrary(key)
                  setIndustry('')
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="filter-bar">
            <Field label="Search templates">
              <input
                type="search"
                value={search}
                placeholder="Search by name or industry"
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
            <Field label="Project type">
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All types</option>
                {projectTypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Industry">
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
              >
                <option value="">All industries</option>
                {[...new Set(libraryTemplates.map((t) => t.industry))]
                  .sort()
                  .map((i) => (
                    <option key={i} value={i}>
                      {i.replaceAll('_', ' ')}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
          <QueryState query={query}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
              <span>
                {filtered.length}{' '}
                {filtered.length === 1 ? 'template' : 'templates'}
              </span>
              {(search || type || industry) && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setSearch('')
                    setType('')
                    setIndustry('')
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
            <div className="template-grid template-library-grid">
              {filtered.map((t) => (
                <article className="template-card" key={t.id}>
                  <TemplateSymbol industry={t.industry} icon={t.icon} />
                  <div className="template-copy">
                    <p className="eyebrow">
                      {t.isBuiltin ? 'Built-in' : 'Workspace'} ·{' '}
                      {t.projectType.replaceAll('_', ' ')}
                    </p>
                    <h2>{t.title}</h2>
                    <p>{t.industry.replaceAll('_', ' ')}</p>
                    <div className="template-card-actions">
                      <button
                        className="secondary-button"
                        onClick={() => setPreview(t.versionId)}
                      >
                        Preview
                      </button>
                      {owner && (
                        <Link
                          className="primary-button template-use-button"
                          to={`${base}/projects/new?type=${t.projectType}&template=${t.versionId}`}
                        >
                          Use template{' '}
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!filtered.length && libraryTemplates.length > 0 && (
              <Empty
                title="No matching templates"
                description="Try a different search or clear your filters."
              />
            )}
            {library === 'workspace' && !libraryTemplates.length && (
              <Empty
                title="Your templates will appear here"
                description="Preview a built-in template and save an editable copy to My templates."
              />
            )}
          </QueryState>
          <p className="reference-info">
            ⓘ Templates are saved as a stable snapshot. Changes to a template do
            not affect existing projects.
          </p>
        </>
      )}
      <ErrorNotice error={command.error} />
      {message && (
        <div className="mt-3 max-w-xl text-sm">
          <Notice>{message}</Notice>
          <button
            type="button"
            className="text-link mt-2"
            onClick={() => {
              setPreview('')
              setLibrary('workspace')
              setMessage('')
            }}
          >
            View My templates
          </button>
        </div>
      )}
      {editing && detail.data && (
        <TemplateEditor
          root={`workspaces/${id}/templates/${editing}`}
          definition={detail.data.definition}
          onClose={() => setEditing('')}
        />
      )}
    </>
  )
}
