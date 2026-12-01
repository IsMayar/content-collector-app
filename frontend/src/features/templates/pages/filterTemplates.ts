import type { TemplateCardData } from '@/features/templates/types/template.types'

export function filterTemplates(
  templates: TemplateCardData[],
  search: string,
  type: string,
  industry: string,
) {
  const term = search.trim().toLowerCase()
  return templates.filter(
    (template) =>
      (!type || template.projectType === type) &&
      (!industry || template.industry === industry) &&
      (!term ||
        (template.title + ' ' + template.industry + ' ' + template.projectType)
          .replaceAll('_', ' ')
          .toLowerCase()
          .includes(term)),
  )
}
