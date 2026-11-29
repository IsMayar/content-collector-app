import type { ReactNode } from 'react'

type AuthHeadingProps = {
  eyebrow?: string
  title: string
  description?: string
}

export function AuthHeading({ eyebrow, title, description }: AuthHeadingProps) {
  return (
    <header className="mb-7 w-full">
      {eyebrow && (
        <p className=" mb-1.5 text-[11px]! leading-4 font-semibold tracking-[0.08em] text-blue-600! uppercase">
          {eyebrow}
        </p>
      )}
      <h1 className="m-0 text-left text-[28px]! leading-[1.18]! font-bold! tracking-[-0.025em] text-[#0A1A2F]! sm:text-[30px]!">
        {title}
      </h1>
      {description && (
        <p className="mb-0 mt-2 text-left text-[14px]! leading-[1.6] text-slate-600!">
          {description}
        </p>
      )}
    </header>
  )
}

export function AuthCard({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[420px]">{children}</div>
}
