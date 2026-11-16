import { useEffect, useState } from 'react'
import CampusMap from '../components/CampusMap'
import CreateGroupForm from '../components/CreateGroupForm'
import GroupCard from '../components/GroupCard'
import type { useStudyGroups } from '../hooks/useStudyGroups'
import { DEMO_STUDENT } from '../services/studyGroups'
import { STUDY_LOCATIONS } from '../types/studyGroup'

interface HomePageProps {
  studyGroups: ReturnType<typeof useStudyGroups>
  profileName: string
}

export default function HomePage({ studyGroups, profileName }: HomePageProps) {
  const { groups, warning, addGroup, changeMembership, cancelGroup, addSamples } = studyGroups
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [date, setDate] = useState('')
  const [mine, setMine] = useState(false)
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const matchingGroups = groups
    .filter((group) => {
      const start = new Date(group.startsAt)
      const localDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
      return (
        (mine ? group.memberIds.includes(DEMO_STUDENT.id) : Date.parse(group.endsAt) > now) &&
        (!date || localDate === date) &&
        `${group.title} ${group.course} ${group.description}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      )
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const visibleGroups = matchingGroups.filter((group) => !location || group.location === location)

  function viewLocation(place: string) {
    setLocation(place)
    document.getElementById('campus-map')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function clearFilters() {
    setSearch('')
    setLocation('')
    setDate('')
  }

  return (
    <main id="main" className="home">
      <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">Find your study circle</p>
        <h1 id="page-title">Your campus. Your people.</h1>
        <p className="intro">
          Find a huddle for your next study session, or start one of your own.
        </p>
      </section>
      <div className="demo-notice">
        <span>
          Local demo: sample groups are fictional. Your profile and memberships stay in this
          browser.
        </span>
        <button type="button" className="text-button" onClick={addSamples}>
          Add missing sample groups
        </button>
      </div>
      {warning && (
        <p className="error" role="alert">
          {warning}
        </p>
      )}
      <CampusMap
        groups={matchingGroups}
        now={now}
        selectedLocation={location}
        onSelectLocation={setLocation}
      />
      <div className="workspace">
        <section aria-labelledby="groups-heading">
          <div className="section-heading">
            <h2 id="groups-heading">{location || 'Study groups'}</h2>
            <span>{visibleGroups.length} found</span>
          </div>
          <div className="view-switch" role="group" aria-label="Group view">
            <button
              type="button"
              className={!mine ? 'active' : ''}
              aria-pressed={!mine}
              onClick={() => setMine(false)}
            >
              Discover
            </button>
            <button
              type="button"
              className={mine ? 'active' : ''}
              aria-pressed={mine}
              onClick={() => setMine(true)}
            >
              My groups
            </button>
          </div>
          <div className="panel filters">
            <label className="search-field">
              Search
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Course, topic, or group title"
              />
            </label>
            <label>
              Location
              <select value={location} onChange={(event) => setLocation(event.target.value)}>
                <option value="">All locations</option>
                {STUDY_LOCATIONS.map((place) => (
                  <option key={place}>{place}</option>
                ))}
              </select>
            </label>
            <label>
              Meeting date
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <button type="button" className="button secondary" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
          <p className="field-hint">
            {mine
              ? 'Groups you joined or organize, including past meetings.'
              : 'Upcoming and ongoing meetings. Membership closes when a meeting starts.'}
          </p>
          <p className="sr-only" role="status">
            {visibleGroups.length} groups found.
          </p>
          <div className="group-list">
            {visibleGroups.map((group) => (
              <GroupCard
                key={group.id}
                group={group}
                now={now}
                onMembershipChange={changeMembership}
                onCancel={cancelGroup}
                onViewLocation={viewLocation}
                profileName={profileName}
              />
            ))}
            {visibleGroups.length === 0 && (
              <div className="panel empty">
                <h3>No groups to show</h3>
                <p>
                  {mine
                    ? 'Join a group or create your own to see it here. Try clearing any filters.'
                    : 'Try different filters or create the first huddle for your subject.'}
                </p>
              </div>
            )}
          </div>
        </section>
        <CreateGroupForm onCreate={addGroup} />
      </div>
    </main>
  )
}
