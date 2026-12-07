import {
  BedDouble,
  Dumbbell,
  Car,
  Calculator,
  MessagesSquare,
  Camera,
  CalendarDays,
  Plane,
  Building2,
  PawPrint,
  ContactRound,
  Store,
  CalendarCheck,
  BookOpen,
  Boxes,
  PackageCheck,
  Activity,
  UsersRound,
  ClipboardList,
  Trophy,
  BriefcaseBusiness,
  GraduationCap,
  HandHeart,
  HardHat,
  Megaphone,
  PaintRoller,
  ShoppingCart,
  Stethoscope,
  Truck,
  UserRound,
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
  ['briefcase-business', BriefcaseBusiness],
  ['shopping-cart', ShoppingCart],
  ['hard-hat', HardHat],
  ['stethoscope', Stethoscope],
  ['user-round', UserRound],
  ['graduation-cap', GraduationCap],
  ['hand-heart', HandHeart],
  ['truck', Truck],
  ['paint-roller', PaintRoller],
  ['megaphone', Megaphone],
  ['bed-double', BedDouble],
  ['dumbbell', Dumbbell],
  ['car', Car],
  ['calculator', Calculator],
  ['messages-square', MessagesSquare],
  ['camera', Camera],
  ['calendar-days', CalendarDays],
  ['plane', Plane],
  ['building-2', Building2],
  ['paw-print', PawPrint],
  ['contact-round', ContactRound],
  ['store', Store],
  ['calendar-check', CalendarCheck],
  ['book-open', BookOpen],
  ['boxes', Boxes],
  ['package-check', PackageCheck],
  ['activity', Activity],
  ['users-round', UsersRound],
  ['clipboard-list', ClipboardList],
  ['trophy', Trophy],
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
