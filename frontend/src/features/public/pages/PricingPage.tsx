import {
  paidPlan,
  paidPlansEnabled,
  withPlan,
} from '@/features/auth/utils/planIntent'
import { Check, ChevronDown } from 'lucide-react'
import { Link } from 'react-router'
import { useAppSelector } from '@/shared/hooks/useAppStore'
import { publicPlans } from '../publicPlans'
import {
  PageHeading,
  primaryAction,
  publicWidth,
  secondaryAction,
} from '../components/PublicSections'

const comparison = [
  ['Active projects', '2', '10', 'Unlimited'],
  ['Team seats', '1', '1', 'Unlimited'],
  ['Client contacts', 'Unlimited', 'Unlimited', 'Unlimited'],
  ['Built-in templates', 'Yes', 'Yes', 'Yes'],
  ['Private templates', '—', 'Yes', 'Yes'],
  ['Shared team templates', '—', '—', 'Yes'],
  ['Email reminders', '—', 'Basic', 'Advanced'],
  ['Analytics', 'Basic', 'Project', 'Workspace'],
  ['Team assignments and delegated review', '—', '—', 'Yes'],
  ['JSON and Markdown export', 'Yes', 'Yes', 'Yes'],
  ['ZIP export', '—', 'Yes', 'Yes'],
  ['Private storage', '500 MB', '5 GB', '25 GB'],
]

const questions = [
  {
    title: 'Can I use AsanShare for free?',
    answer: 'Yes. Free does not expire and requires no credit card.',
  },
  {
    title: 'Do my clients need a paid account?',
    answer:
      'No. Clients use a private project invitation and do not need a workspace seat.',
  },
  {
    title: 'Can I change my plan?',
    answer:
      'Workspace owners can manage plan changes from Billing. Paid changes depend on billing availability and provider confirmation.',
  },
  {
    title: 'What happens if I downgrade?',
    answer:
      'You may need to reduce active projects, storage or plan-specific settings before changing plans. Review the requirements in Billing.',
  },
  {
    title: 'What happens if my renewal payment fails?',
    answer:
      'A 7-day grace period is followed by 30 days of read-only access. Owners can read and export approved content during that period.',
  },
  {
    title: 'How does storage work?',
    answer:
      'Your storage allowance is shared across all projects in your workspace.',
  },
]

export function PricingPage() {
  const { status, workspaceId } = useAppSelector((state) => state.auth)
  const authenticated = status === 'authenticated'
  const paidEnabled = paidPlansEnabled()
  const billing = workspaceId
    ? '/app/w/' + workspaceId + '/settings?view=billing'
    : '/app'

  return (
    <div className="bg-white">
      <div className={publicWidth + ' py-12 sm:py-16'}>
        <PageHeading
          title="Simple plans. Better projects."
          description={
            paidEnabled
              ? 'Start free. Upgrade as your workload and team grow.'
              : 'Start free today. Solo and Agency are coming soon.'
          }
        />
        <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
          {publicPlans.map(([name, price, description, ...features]) => (
            <article
              key={name}
              className={
                'flex min-w-0 flex-col rounded-xl border bg-white p-6 ' +
                (name === (paidEnabled ? 'Solo' : 'Free')
                  ? 'border-blue-600 ring-1 ring-blue-600'
                  : 'border-slate-200')
              }
            >
              <h2 className="text-xl font-semibold">{name}</h2>
              <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
                {description}
              </p>
              <p className="my-5">
                <span className="text-4xl font-bold tracking-tight">
                  ${price}
                </span>
                <span className="text-sm text-slate-600"> / month</span>
              </p>
              {name !== 'Free' && !paidEnabled ? (
                <button
                  type="button"
                  disabled
                  aria-label={name + ' — Coming soon'}
                  className="min-h-10 cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600"
                >
                  Coming soon
                </button>
              ) : (
                <Link
                  to={
                    authenticated
                      ? name === 'Free'
                        ? '/app'
                        : withPlan(billing, paidPlan(name.toLowerCase()))
                      : name === 'Free'
                        ? '/sign-up'
                        : '/sign-up?plan=' + name.toLowerCase()
                  }
                  className={
                    name === (paidEnabled ? 'Solo' : 'Free')
                      ? primaryAction
                      : secondaryAction
                  }
                >
                  {authenticated
                    ? name === 'Free'
                      ? 'Open workspace'
                      : 'View ' + name + ' in Billing'
                    : name === 'Free'
                      ? 'Get started free'
                      : 'Explore ' + name}
                </Link>
              )}
              <ul className="mt-6 flex-1 space-y-3 border-t border-slate-200 pt-5">
                {features
                  .filter((item) => !item.includes('storage'))
                  .map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-sm leading-6"
                    >
                      <Check
                        size={17}
                        className="mt-1 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                      {item}
                    </li>
                  ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm leading-6 text-slate-600">
          Unlimited client contacts and private client access on every plan.{' '}
          {paidEnabled
            ? 'Paid upgrades and email delivery depend on service availability.'
            : 'Only Free is available at launch. Paid plans are not yet available.'}
        </p>
        <section
          className="mx-auto mt-14 max-w-5xl"
          aria-labelledby="compare-heading"
        >
          <h2 id="compare-heading" className="text-2xl font-bold">
            Compare plans
          </h2>
          <div
            className="mt-5 overflow-x-auto rounded-xl border border-slate-200"
            role="region"
            aria-label="Plan comparison"
            tabIndex={0}
          >
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {['Feature', 'Free', 'Solo', 'Agency'].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-4 py-4 font-semibold"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.map(([feature, ...values]) => (
                  <tr key={feature} className="border-t border-slate-200">
                    <th scope="row" className="px-4 py-3 font-medium">
                      {feature}
                    </th>
                    {values.map((value, index) => (
                      <td key={index} className="px-4 py-3 text-slate-600">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section
          className="mx-auto mt-14 max-w-3xl"
          aria-labelledby="faq-heading"
        >
          <h2 id="faq-heading" className="text-2xl font-bold">
            Frequently asked questions
          </h2>
          <div className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
            {questions
              .filter(
                ({ title }) =>
                  paidEnabled ||
                  ![
                    'Can I change my plan?',
                    'What happens if I downgrade?',
                    'What happens if my renewal payment fails?',
                  ].includes(title),
              )
              .map(({ title, answer }) => (
                <details key={title} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-4 font-medium focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
                    {title}
                    <ChevronDown
                      size={18}
                      className="shrink-0 text-slate-500 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="pb-4 text-sm leading-6 text-slate-600">
                    {answer}
                  </p>
                </details>
              ))}
          </div>
          <p className="mt-5 text-sm text-slate-600">
            More questions?{' '}
            <Link to="/help" className="font-semibold text-blue-700 underline">
              Visit the Help Center
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  )
}
