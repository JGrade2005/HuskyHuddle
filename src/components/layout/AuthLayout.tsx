import type { ReactNode } from 'react'
import sleepingHusky from '../../../resources/ui-demo/source/sleeping-husky.svg'
import Brand from './Brand'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="hh-auth-layout">
      <aside className="hh-auth-about" aria-label="About Husky Huddle">
        <Brand linked={false} />
        <div className="hh-auth-pitch">
          <h2>Your study pack is waiting.</h2>
          <p>
            Husky Huddle is for UConn students. Find study groups and a place to learn together.
          </p>
          <ul>
            <li>Classmates see your display name, major, and graduation year.</li>
            <li>Your email is never shown on group cards or rosters.</li>
          </ul>
        </div>
        <img className="hh-husky" src={sleepingHusky} alt="A pixel husky curled up asleep" />
      </aside>
      <main id="main" tabIndex={-1} className="hh-auth-main">
        {children}
      </main>
    </div>
  )
}
