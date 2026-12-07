import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TemplatePreview } from '@/features/templates/components/TemplatePreview'
import { filterTemplates } from '@/features/templates/pages/filterTemplates'
import { templates } from '@/mocks/productDb'

describe('canonical template library', () => {
  it('loads every current template and retains version history', () => {
    expect(templates).toHaveLength(40)
    expect(new Set(templates.map((t) => t.id)).size).toBe(40)
    expect(new Set(templates.map((t) => t.versionId)).size).toBe(40)
    const versionCount = templates.reduce((count, t) => {
      return count + 1 + Object.keys(t.publishedVersions || {}).length
    }, 0)
    expect(versionCount).toBe(52)
    expect(filterTemplates(templates, '', 'WEBSITE', '')).toHaveLength(28)
    expect(filterTemplates(templates, '', 'WEB_APP', '')).toHaveLength(6)
    expect(filterTemplates(templates, '', 'MOBILE_APP', '')).toHaveLength(6)
    const sports = filterTemplates(templates, 'sports', 'MOBILE_APP', '')
    expect(sports).toHaveLength(1)
    for (const key of ['website.ecommerce', 'website.construction']) {
      const template = templates.find((t) => t.definition.key === key)!
      expect(template.version).toBe(2)
      const previous = Object.values(template.publishedVersions || {})
      expect(previous).toHaveLength(1)
      expect(previous[0].version).toBe(1)
    }
  })

  it.each(templates.map((template) => [template.title, template] as const))(
    'renders every section and question in %s with correct metadata',
    (_title, template) => {
      const { definition } = template
      render(<TemplatePreview definition={definition} />)
      const navigation = screen.getByRole('navigation', {
        name: 'Template sections',
      })
      const buttons = within(navigation).getAllByRole('button')
      expect(buttons).toHaveLength(definition.sections.length)
      definition.sections.forEach((section, index) => {
        fireEvent.click(buttons[index])
        expect(buttons[index]).toHaveAttribute('aria-pressed', 'true')
        const articles = screen.getAllByRole('article')
        expect(articles).toHaveLength(section.items.length)
        section.items.forEach((item, itemIndex) => {
          const article = within(articles[itemIndex])
          const heading = article.getByRole('heading', { name: item.label })
          expect(heading).toBeInTheDocument()
          expect(article.getByText(item.instructions)).toBeInTheDocument()
          const requirement = item.required ? 'Required' : 'Optional'
          expect(article.getByText(requirement)).toBeInTheDocument()
          if (item.type === 'FILE' || item.type === 'IMAGE') {
            const fileLimit = article.getByText(/Up to \d+ files/)
            expect(fileLimit).toBeInTheDocument()
          }
          if (item.type === 'REPEATER') {
            const rowLimit = article.getByText(/Up to \d+ entries/)
            expect(rowLimit).toBeInTheDocument()
          }
        })
      })
    },
  )
})
