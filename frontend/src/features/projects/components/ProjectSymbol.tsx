import { AppWindow, Globe, Smartphone } from 'lucide-react'
import { TemplateSymbol } from '@/features/templates/components/TemplateSymbol'

export function ProjectSymbol({
  type,
  industry,
}: {
  type: string
  industry?: string | null
}) {
  // Match the same industry icon shown on the originating template.
  // Fall back to the project-type icon for legacy/unknown templates.
  if (industry && industry.toUpperCase() !== 'CUSTOM')
    return <TemplateSymbol industry={industry} />
  const Icon =
    type === 'WEBSITE' ? Globe : type === 'WEB_APP' ? AppWindow : Smartphone
  return (
    <span className={`project-symbol type-${type}`}>
      <Icon size={20} />
    </span>
  )
}
