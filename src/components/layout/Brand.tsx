export default function Brand({ linked = true }: { linked?: boolean }) {
  const content = (
    <>
      <svg width="27" height="24" viewBox="0 0 9 8" aria-hidden="true" className="hh-paw">
        <path
          d="M0 2h2v2H0z M2 0h2v2H2z M5 0h2v2H5z M7 2h2v2H7z M3 3h3v1H3z M2 4h5v3H2z M1 5h1v2H1z M7 5h1v2H7z"
          fill="currentColor"
        />
      </svg>
      <span>Husky Huddle</span>
    </>
  )
  return linked ? (
    <a className="hh-brand" href="#/discover">
      {content}
    </a>
  ) : (
    <div className="hh-brand">{content}</div>
  )
}
