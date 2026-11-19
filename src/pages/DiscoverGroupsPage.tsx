import { useState } from 'react'
import sleepingHusky from '../../resources/ui-demo/source/sleeping-husky.svg'
import { locationLabel } from '../components/groups/GroupLocation'
import GroupResults from '../components/groups/GroupResults'
import { useGroupResults } from '../hooks/useGroupResults'
import { EMPTY_GROUP_FILTERS, type GroupFilters } from '../types/groupDiscovery'
import { STUDY_LOCATIONS } from '../types/studyGroup'

export default function DiscoverGroupsPage() {
  const [filters, setFilters] = useState<GroupFilters>(EMPTY_GROUP_FILTERS)
  const result = useGroupResults('discover', filters)
  return (
    <>
      <section className="hh-page-hero">
        <div>
          <p className="hh-eyebrow">UConn Storrs study groups</p>
          <h1>Find your study pack.</h1>
          <p>Find classmates studying your course, in a place that works for you.</p>
        </div>
        <img src={sleepingHusky} alt="" aria-hidden="true" />
      </section>
      <section className="hh-card hh-group-filters" aria-label="Filter study groups">
        <div className="hh-field hh-group-search">
          <label htmlFor="group-search">Course, group name, or topic</label>
          <input
            id="group-search"
            type="search"
            value={filters.query}
            placeholder="CSE 2050, calculus, exam review…"
            onChange={(event) => setFilters({ ...filters, query: event.target.value })}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="group-location">Meeting location</label>
          <select
            id="group-location"
            value={filters.location}
            onChange={(event) => setFilters({ ...filters, location: event.target.value })}
          >
            <option value="">All locations</option>
            {STUDY_LOCATIONS.map((location) => (
              <option key={location} value={location}>
                {locationLabel(location)}
              </option>
            ))}
          </select>
        </div>
        <div className="hh-field">
          <label htmlFor="group-date">Meeting date (UConn)</label>
          <input
            id="group-date"
            type="date"
            value={filters.date}
            onChange={(event) => setFilters({ ...filters, date: event.target.value })}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="group-time">Time of day (UConn)</label>
          <select
            id="group-time"
            value={filters.timeOfDay}
            onChange={(event) =>
              setFilters({ ...filters, timeOfDay: event.target.value as GroupFilters['timeOfDay'] })
            }
          >
            <option value="">Any time</option>
            <option value="morning">Morning / before noon</option>
            <option value="afternoon">Afternoon / noon to 5 PM</option>
            <option value="evening">Evening / after 5 PM</option>
          </select>
        </div>
        <label className="hh-spots-filter">
          <input
            type="checkbox"
            checked={filters.hasSpots}
            onChange={(event) => setFilters({ ...filters, hasSpots: event.target.checked })}
          />
          Only groups with open spots
        </label>
        <button
          type="button"
          className="hh-text-button"
          onClick={() => setFilters(EMPTY_GROUP_FILTERS)}
        >
          Clear filters
        </button>
      </section>
      <div className="hh-groups-heading">
        <h2>Upcoming study groups</h2>
        {import.meta.env.DEV && (
          <button
            type="button"
            className="hh-button hh-button-secondary"
            disabled={result.loading || Boolean(result.pendingGroupId)}
            onClick={() => {
              setFilters(EMPTY_GROUP_FILTERS)
              void result.loadSamples()
            }}
          >
            {result.pendingGroupId === 'load-samples' ? 'Loading samples…' : 'Load sample groups'}
          </button>
        )}
        <a href="#/my-groups">My groups</a>
      </div>
      {import.meta.env.DEV && (
        <p className="hh-hint">
          No groups? Saved samples may have expired. Load fresh samples without removing existing
          groups or memberships.
        </p>
      )}
      <GroupResults result={result} />
    </>
  )
}
