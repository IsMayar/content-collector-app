import { Link } from 'react-router'

export function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark" aria-hidden="true">
        A
      </span>
      <span className="brand-copy">
        <strong>AsanShare</strong>
        <small>BY AYAANTRIX</small>
      </span>
      <span className="sr-only"> home</span>
    </Link>
  )
}
