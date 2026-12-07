import { FieldSymbol } from '@/features/structure-editor/components/FieldSymbol'
import type { TemplateDefinition } from '@/features/templates/types/template.types'
import type { FieldType } from '@/features/structure-editor/types/structure.types'
import { FileText } from 'lucide-react'
import { useState } from 'react'
const fieldLabels: Record<FieldType, string> = {
  SHORT_TEXT: 'Short text',
  LONG_TEXT: 'Long text',
  URL: 'Link',
  SINGLE_SELECT: 'Single choice',
  MULTI_SELECT: 'Multiple choices',
  IMAGE: 'Image upload',
  FILE: 'File upload',
  REPEATER: 'Repeatable entries',
}

export function TemplatePreview({
  definition,
}: {
  definition: TemplateDefinition
}) {
  const [selected, setSelected] = useState('')
  const section =
    definition.sections.find((s) => s.key === selected) ||
    definition.sections[0]
  return (
    <div className="template-preview-layout">
      <nav aria-label="Template sections">
        {definition.sections.map((s) => (
          <button
            type="button"
            className={s.key === section?.key ? 'selected' : ''}
            key={s.key}
            aria-pressed={s.key === section?.key}
            onClick={() => setSelected(s.key)}
          >
            <FileText size={18} />
            <span>
              {s.title}
              <small>{s.items.length} items</small>
            </span>
          </button>
        ))}
      </nav>
      <section className="template-request-list">
        <h2>{definition.title} · Requested content</h2>
        {section?.items.map((i) => (
          <article key={i.key}>
            <FieldSymbol type={i.type} />
            <div>
              <h3>{i.label}</h3>
              <p>{i.instructions}</p>
            </div>
            <aside>
              <strong>{i.required ? 'Required' : 'Optional'}</strong>
              <p>{fieldLabels[i.type]}</p>
              {['IMAGE', 'FILE'].includes(i.type) && (
                <p>
                  Up to {i.validation.maxFiles || 1} files
                  {i.validation.allowedExtensions?.length
                    ? ` · ${i.validation.allowedExtensions.join(', ')}`
                    : ''}
                </p>
              )}
              {i.type === 'REPEATER' && (
                <p>
                  Up to {i.validation.maxRows || 20} entries ·{' '}
                  {i.validation.columns
                    ?.map((column) => column.label)
                    .join(', ')}
                </p>
              )}
              {i.example && <p>Example: {i.example}</p>}
            </aside>
          </article>
        ))}
      </section>
    </div>
  )
}
