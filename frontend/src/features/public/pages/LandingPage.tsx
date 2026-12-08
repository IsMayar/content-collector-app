import {
  Check,
  FileText,
  FolderCheck,
  Layers,
  Monitor,
  Smartphone,
  Users,
} from 'lucide-react'
import { Link } from 'react-router'
import {
  ExampleChecklist,
  ExampleFrame,
  PublicCallToAction,
  StartLink,
  publicWidth,
  secondaryAction,
} from '../components/PublicSections'

const features = [
  {
    Icon: FileText,
    title: 'Content requests',
    description: 'Create clear, structured requests with reusable templates.',
  },
  {
    Icon: Users,
    title: 'Client portal',
    description: 'Give clients one private place to submit answers and files.',
  },
  {
    Icon: FolderCheck,
    title: 'Review & export',
    description:
      'Review submissions, request changes and export approved content.',
  },
]

const projectTypes = [
  { Icon: Monitor, title: 'Websites' },
  { Icon: Layers, title: 'Web apps' },
  { Icon: Smartphone, title: 'Mobile apps' },
]

export function LandingPage() {
  return (
    <div className="bg-white">
      <section
        className={
          publicWidth +
          ' grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-20'
        }
      >
        <div>
          <h1 className="max-w-2xl text-4xl font-bold leading-[1.1] tracking-tight text-[#0A1A2F] sm:text-5xl">
            Collect client content. Keep projects moving.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
            Request, collect, review and organize content for websites, web apps
            and mobile apps — all in one workspace.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <StartLink />
            <Link to="/how-it-works" className={secondaryAction}>
              See how it works
            </Link>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            Free plan available. No credit card required.
          </p>
        </div>
        <ExampleFrame title="Website redesign">
          <div className="grid gap-4 sm:grid-cols-[110px_minmax(0,1fr)]">
            <div className="hidden space-y-3 rounded-lg bg-[#0A1A2F] p-3 text-sm text-white sm:block">
              <p className="font-semibold">Projects</p>
              <p>Templates</p>
              <p>Team</p>
              <p>Insights</p>
            </div>
            <div className="min-w-0">
              <div className="mb-3 flex items-center justify-between gap-2 text-sm">
                <strong>Content progress</strong>
                <span>2 of 4 submitted</span>
              </div>
              <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-1/2 rounded-full bg-blue-600" />
              </div>
              <ExampleChecklist />
            </div>
          </div>
        </ExampleFrame>
      </section>

      <section
        aria-label="Core features"
        className={publicWidth + ' grid gap-7 pb-12 md:grid-cols-3'}
      >
        {features.map(({ Icon, title, description }) => (
          <article key={title} className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Icon size={23} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {description}
              </p>
            </div>
          </article>
        ))}
      </section>

      <section className={publicWidth}>
        <div className="grid gap-6 rounded-2xl bg-slate-50 p-6 lg:grid-cols-[1fr_1.5fr] lg:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              Built for your digital projects
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Collect the information your next project needs.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {projectTypes.map(({ Icon, title }) => (
              <div
                key={title}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm font-medium"
              >
                <Icon size={22} className="text-blue-700" aria-hidden="true" />
                {title}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        className={
          publicWidth +
          ' grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-16'
        }
      >
        <ExampleFrame title="Client portal">
          <h2 className="mb-3 text-lg font-semibold">Your project checklist</h2>
          <ExampleChecklist />
        </ExampleFrame>
        <div>
          <h2 className="text-3xl font-bold tracking-tight">
            A simpler experience for your clients.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600">
            Clients use a private invitation to provide the right content, save
            drafts and respond to feedback without a workspace seat.
          </p>
          <ul className="mt-5 space-y-3 text-sm text-slate-700">
            {[
              'Clear content requirements',
              'Easy file uploads and answers',
              'Progress and feedback in one place',
            ].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <Check size={18} className="text-blue-700" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <PublicCallToAction
        title="Ready to start collecting?"
        description="Create your first content request and keep your next project moving."
      />
    </div>
  )
}
