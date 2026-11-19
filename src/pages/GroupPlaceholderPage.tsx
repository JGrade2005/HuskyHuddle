import sleepingHusky from '../../resources/ui-demo/source/sleeping-husky.svg'
import type { RoutePath } from '../routing/routes'

const content = {
  '/discover': {
    title: 'Find your study pack.',
    subtitle: 'Your next huddle starts here.',
    heading: 'Discover groups',
    description:
      'Search and filters will help you find classmates studying your course. Group discovery is being built by the team.',
  },
  '/map': {
    title: 'Your campus, together.',
    subtitle: 'A place for every study pack.',
    heading: 'Campus map',
    description: 'The campus map and group markers will be connected here by the map feature team.',
  },
  '/my-groups': {
    title: 'My groups',
    subtitle: 'One place for the huddles you host or join.',
    heading: 'Your study pack will appear here',
    description: 'Upcoming, joined, and hosted group views are being built by the team.',
  },
  '/groups/new': {
    title: 'Drop a marker',
    subtitle: 'Pick a spot and bring your study pack together.',
    heading: 'Create a study group',
    description: 'The group creation form will be connected here by the group management team.',
  },
} as const

export default function GroupPlaceholderPage({ path }: { path: RoutePath }) {
  const page = content[path as keyof typeof content]
  if (!page) return null
  return (
    <>
      <section className="hh-page-hero">
        <div>
          <p className="hh-eyebrow">UConn Storrs study groups</p>
          <h1>{page.title}</h1>
          <p>{page.subtitle}</p>
        </div>
        <img src={sleepingHusky} alt="" aria-hidden="true" />
      </section>
      <section className="hh-card hh-placeholder" aria-labelledby="placeholder-heading">
        <span className="hh-status-label">Coming soon</span>
        <h2 id="placeholder-heading">{page.heading}</h2>
        <p>{page.description}</p>
        <p className="hh-hint">
          This page is a layout placeholder. No group data is loaded or changed.
        </p>
        <div className="hh-actions">
          <a className="hh-button" href="#/profile">
            View my profile
          </a>
          <a href="#/discover">Back to Discover</a>
        </div>
      </section>
    </>
  )
}
