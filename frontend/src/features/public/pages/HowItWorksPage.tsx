import { CheckCircle2, Download, FileText, Users } from 'lucide-react'
import {
  ExampleChecklist,
  ExampleFrame,
  PageHeading,
  PublicCallToAction,
  publicWidth,
} from '../components/PublicSections'

const steps = [
  {
    Icon: FileText,
    title: 'Create a request',
    description:
      'Choose a template or start from scratch. Organize the content your project needs.',
  },
  {
    Icon: Users,
    title: 'Collect content',
    description:
      'Publish your request and invite clients privately. Track answers and files, with reminders on paid plans.',
  },
  {
    Icon: CheckCircle2,
    title: 'Review and approve',
    description:
      'Review submissions, request changes with feedback and approve the right version.',
  },
  {
    Icon: Download,
    title: 'Export and deliver',
    description:
      'Download approved content for your next stage of design or development.',
  },
]

export function HowItWorksPage() {
  return (
    <div className="bg-white">
      <section className={publicWidth + ' py-12 sm:py-16'}>
        <PageHeading
          title="From request to approved content."
          description="Four simple steps to collect, review and deliver the content your project needs."
        />
        <ol className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map(({ Icon, title, description }, index) => (
            <li
              key={title}
              className="flex min-w-0 flex-col rounded-xl border border-slate-200 p-5"
            >
              <span className="mb-4 flex size-9 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">
                {index + 1}
              </span>
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">
                {description}
              </p>
              <div className="mt-5 rounded-lg bg-slate-50 p-4">
                <Icon
                  size={24}
                  className="mb-3 text-blue-700"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold">
                  {
                    [
                      'Project requirements',
                      'Private invitation',
                      'Content review',
                      'Approved content',
                    ][index]
                  }
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {
                    [
                      'Sections and questions',
                      'Answers and files',
                      'Feedback and approval',
                      'JSON, Markdown or ZIP (paid)',
                    ][index]
                  }
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section
        className={
          publicWidth + ' grid items-center gap-10 pb-8 lg:grid-cols-2'
        }
      >
        <ExampleFrame title="Client submission checklist">
          <ExampleChecklist />
        </ExampleFrame>
        <div>
          <h2 className="text-3xl font-bold tracking-tight">
            One clear place to collaborate.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600">
            Your clients know what is needed, and your team can see what is
            ready. Approved answers and files stay organized by project.
          </p>
        </div>
      </section>
      <PublicCallToAction
        title="Get started with your first project."
        description="Create a free workspace and invite your client when you are ready."
      />
    </div>
  )
}
