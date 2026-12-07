import {
  HeartPulse,
  Globe,
  Monitor,
  Smartphone,
  House,
  Rocket,
  Scale,
  Scissors,
  Utensils,
  Wrench,
  Zap,
} from 'lucide-react'

const icons = new Map([
  ['wrench', Wrench],
  ['zap', Zap],
  ['heart-pulse', HeartPulse],
  ['utensils', Utensils],
  ['scale', Scale],
  ['house', House],
  ['scissors', Scissors],
  ['rocket', Rocket],
  ['globe', Globe],
  ['monitor', Monitor],
  ['smartphone', Smartphone],
])

export function TemplateSymbol({
  industry,
  icon,
}: {
  industry: string
  icon?: string
}) {
  const key = industry.toLowerCase()
  const legacyIcon = key.includes('plumb')
    ? Wrench
    : key.includes('electric')
      ? Zap
      : key.includes('dent')
        ? HeartPulse
        : key.includes('restaurant')
          ? Utensils
          : key.includes('law')
            ? Scale
            : key.includes('estate')
              ? House
              : key.includes('salon')
                ? Scissors
                : Rocket
  const Icon = icon ? (icons.get(icon) ?? Globe) : legacyIcon
  return (
    <span className={`template-symbol symbol-${key}`}>
      <Icon size={27} />
    </span>
  )
}
