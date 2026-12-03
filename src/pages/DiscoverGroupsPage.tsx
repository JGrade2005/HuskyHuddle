import { useCallback, useEffect, useRef, useState } from 'react'
import sleepingHusky from '../../resources/ui-demo/source/sleeping-husky.svg'
import CampusMap from '../components/CampusMap'
import DiscoveryGroupCard from '../components/groups/DiscoveryGroupCard'
import GroupDayChips from '../components/groups/GroupDayChips'
import { locationLabel } from '../components/groups/GroupLocation'
import MarkerGuide from '../components/groups/GroupMarker'
import GroupResults from '../components/groups/GroupResults'
import MapTimeBar from '../components/groups/MapTimeBar'
import { useGroupResults } from '../hooks/useGroupResults'
import { useLocations } from '../hooks/useLocations'
import { useTimeBar } from '../hooks/useTimeBar'
import { hasFloorPlan } from '../services/floorPlans'
import { groupsSource } from '../services/locationService'
import { EMPTY_GROUP_FILTERS, type GroupFilters } from '../types/groupDiscovery'

// Sample groups are browser-local fixtures. In API mode they come from supabase/seed.sql instead.
const showSampleButton = import.meta.env.DEV && groupsSource() === 'local'

export default function DiscoverGroupsPage({ mapMode = false }: { mapMode?: boolean }) {
  const initial = new URLSearchParams(window.location.hash.split('?')[1])
  const [selectedLocation, setSelectedLocation] = useState(initial.get('location') ?? '')
  const [selectedGroup, setSelectedGroup] = useState(initial.get('group') ?? '')
  const [showMapList, setShowMapList] = useState(false)
  const sheetClose = useRef<HTMLButtonElement>(null)
  const filterDrawer = useRef<HTMLDetailsElement>(null)
  const [filters, setFilters] = useState<GroupFilters>(EMPTY_GROUP_FILTERS)
  const locationNames = useLocations().locations.map((place) => place.name)
  // Map mode loads every upcoming group, then the time bar narrows it to one day (the list) and
  // one time (the map). The time bar replaces the date filter there.
  const result = useGroupResults('discover', mapMode ? { ...filters, date: '' } : filters)
  const time = useTimeBar(result.groups)
  const { jumpTo } = time
  const pendingJump = useRef(mapMode ? (initial.get('group') ?? '') : '')
  const mapGroups = time.dayGroups.filter(time.onMap)
  const listResult = mapMode ? { ...result, groups: time.dayGroups } : result
  const shownGroups = mapMode ? mapGroups : result.groups
  const locationGroups = shownGroups.filter((group) => group.location === selectedLocation)
  const activeGroup =
    locationGroups.find((group) => group.id === selectedGroup) ??
    (locationGroups.length === 1 ? locationGroups[0] : undefined)
  const selectLocation = useCallback((location: string) => {
    setSelectedLocation(location)
    setSelectedGroup('')
  }, [])
  useEffect(() => {
    if (mapMode && (selectedLocation || selectedGroup)) sheetClose.current?.focus()
  }, [mapMode, selectedLocation, selectedGroup])
  useEffect(() => {
    const group = result.groups.find((entry) => entry.id === pendingJump.current)
    if (!group) return
    pendingJump.current = ''
    jumpTo(group)
  }, [result.groups, jumpTo])
  function closeSelection() {
    const location = selectedLocation
    selectLocation('')
    requestAnimationFrame(() =>
      [...document.querySelectorAll<HTMLElement>('.hh-leaflet-marker')]
        .find((marker) => marker.title.startsWith(locationLabel(location)))
        ?.focus(),
    )
  }
  return (
    <>
      {!mapMode && (
        <section className="hh-page-hero hh-classic-hero">
          <div>
            <p className="hh-eyebrow">UConn Storrs study groups</p>
            <h1>Find your study pack.</h1>
            <p>
              See who is studying what, where, and when. Join a group with one tap, or create a
              group and let classmates find you.
            </p>
            <form
              className="hh-hero-search"
              onSubmit={(event) => {
                event.preventDefault()
                document.getElementById('group-results-heading')?.scrollIntoView({
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
                })
              }}
            >
              <div>
                <label htmlFor="hero-search">Course or subject</label>
                <input
                  id="hero-search"
                  type="search"
                  value={filters.query}
                  onChange={(event) => setFilters({ ...filters, query: event.target.value })}
                  placeholder="CSE 2050, calculus, econ"
                />
              </div>
              <div>
                <label htmlFor="hero-date">When</label>
                <input
                  id="hero-date"
                  type="date"
                  value={filters.date}
                  onChange={(event) => setFilters({ ...filters, date: event.target.value })}
                />
              </div>
              <div>
                <label htmlFor="hero-location">Where</label>
                <select
                  id="hero-location"
                  value={filters.location}
                  onChange={(event) => setFilters({ ...filters, location: event.target.value })}
                >
                  <option value="">Anywhere</option>
                  {locationNames.map((location) => (
                    <option key={location} value={location}>
                      {locationLabel(location)}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit">Find groups</button>
            </form>
          </div>
          <div className="hh-hero-mascot" aria-hidden="true">
            <span className="hh-sleep-z">z</span>
            <span className="hh-sleep-z hh-sleep-z2">z</span>
            <span className="hh-sleep-z hh-sleep-z3">Z</span>
            <img src={sleepingHusky} alt="" />
          </div>
        </section>
      )}
      <div className="hh-mobile-search">
        <label className="hh-visually-hidden" htmlFor="mobile-group-search">
          Search course or subject
        </label>
        <input
          id="mobile-group-search"
          type="search"
          placeholder="Search course or subject"
          value={filters.query}
          onChange={(event) => setFilters({ ...filters, query: event.target.value })}
        />
        <button
          type="button"
          aria-label="Open study group filters"
          onClick={() => {
            if (filterDrawer.current) {
              filterDrawer.current.open = !filterDrawer.current.open
              if (filterDrawer.current.open) filterDrawer.current.querySelector('summary')?.focus()
            }
          }}
        >
          ☷
        </button>
      </div>
      <details className="hh-filter-drawer" ref={filterDrawer}>
        <summary>Search and filters</summary>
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
              {locationNames.map((location) => (
                <option key={location} value={location}>
                  {locationLabel(location)}
                </option>
              ))}
            </select>
          </div>
          {!mapMode && (
            <div className="hh-field">
              <label htmlFor="group-date">Meeting date (UConn)</label>
              <input
                id="group-date"
                type="date"
                value={filters.date}
                onChange={(event) => setFilters({ ...filters, date: event.target.value })}
              />
            </div>
          )}
          <div className="hh-field">
            <label htmlFor="group-time">Time of day (UConn)</label>
            <select
              id="group-time"
              value={filters.timeOfDay}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  timeOfDay: event.target.value as GroupFilters['timeOfDay'],
                })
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
      </details>
      {mapMode && (
        <button
          type="button"
          className="hh-button hh-map-list-toggle"
          aria-pressed={showMapList}
          onClick={() => setShowMapList(!showMapList)}
        >
          {showMapList ? 'Show map' : 'Show list'}
        </button>
      )}
      {mapMode ? (
        <MapTimeBar
          groups={result.groups}
          {...time.bar}
          onDay={(day) => {
            time.bar.onDay(day)
            setSelectedGroup('')
          }}
        />
      ) : (
        <GroupDayChips date={filters.date} onChange={(date) => setFilters({ ...filters, date })} />
      )}
      <div
        className={
          mapMode ? `hh-map-page-layout ${showMapList ? 'hh-show-list' : ''}` : 'hh-home-results'
        }
      >
        <section className="hh-results-column">
          <div className="hh-groups-heading">
            <h2 id="group-results-heading">{mapMode ? 'Campus map' : 'Upcoming on campus'}</h2>
            {showSampleButton && (
              <button
                type="button"
                className="hh-button hh-button-secondary"
                disabled={result.loading || Boolean(result.pendingGroupId)}
                onClick={() => {
                  setFilters(EMPTY_GROUP_FILTERS)
                  void result.loadSamples()
                }}
              >
                {result.pendingGroupId === 'load-samples'
                  ? 'Loading samples…'
                  : 'Load sample groups'}
              </button>
            )}
            <a href="#/my-groups">My groups</a>
          </div>

          <GroupResults
            result={listResult}
            onShowMap={
              mapMode
                ? (group) => {
                    jumpTo(group)
                    setSelectedLocation(group.location)
                    setSelectedGroup(group.id)
                    setShowMapList(false)
                  }
                : undefined
            }
          />
        </section>
        <aside className="hh-map-column">
          <div className="hh-map-stage">
            <CampusMap
              groups={shownGroups}
              now={mapMode ? time.at : Date.now()}
              selectedLocation={selectedLocation}
              onSelectLocation={selectLocation}
              compact={!mapMode}
            />
            {mapMode && (
              <a className="hh-button hh-map-create" href="#/groups/new">
                + Create Group
              </a>
            )}
            {mapMode && <MarkerGuide compact />}
            {mapMode && selectedLocation && (
              <section
                className="hh-map-sheet"
                aria-label="Selected map groups"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.stopPropagation()
                    closeSelection()
                  }
                }}
              >
                <div className="hh-map-sheet-header">
                  <strong>{locationLabel(selectedLocation)}</strong>
                  <button
                    type="button"
                    className="hh-close-map"
                    ref={sheetClose}
                    aria-label="Close selected map groups"
                    onClick={closeSelection}
                  >
                    &times;
                  </button>
                </div>
                {activeGroup ? (
                  <DiscoveryGroupCard
                    group={activeGroup}
                    pendingGroupId={result.pendingGroupId}
                    onChange={result.changeMembership}
                    expanded
                    onRefresh={() => result.refresh(true)}
                  />
                ) : (
                  <div className="hh-building-picker">
                    <p>
                      {locationGroups.length} groups here at this time. Choose one to see details.
                    </p>
                    {locationGroups.map((group) => (
                      <button
                        type="button"
                        key={group.id}
                        onClick={() => setSelectedGroup(group.id)}
                      >
                        <strong>{group.title}</strong>
                        <span>{group.availableSpots} open</span>
                      </button>
                    ))}
                    {!locationGroups.length && (
                      <p>No groups here at this time. Move the time bar to see later groups.</p>
                    )}
                  </div>
                )}
                {hasFloorPlan(selectedLocation) && (
                  <a
                    className="hh-button hh-button-secondary hh-floor-link"
                    href={`#/indoor?building=${encodeURIComponent(selectedLocation)}${time.day === time.bar.today ? '' : `&date=${time.day}`}`}
                  >
                    Open floor plans
                  </a>
                )}
              </section>
            )}
            {!mapMode && (
              <div className="hh-mini-map-footer">
                <span>{result.groups.length} groups on the map</span>
                <a href="#/map">Open map &rarr;</a>
              </div>
            )}
          </div>
          {!mapMode && selectedLocation && (
            <div className="hh-mini-selection">
              <strong>{locationLabel(selectedLocation)}</strong>
              {locationGroups.map((group) => (
                <a
                  key={group.id}
                  href={`#/map?location=${encodeURIComponent(group.location)}&group=${encodeURIComponent(group.id)}`}
                >
                  {group.title} / {group.availableSpots} open
                </a>
              ))}
              {!locationGroups.length && <p>No matching groups here.</p>}
              <button type="button" className="hh-text-button" onClick={() => selectLocation('')}>
                Clear selection
              </button>
            </div>
          )}
          {!mapMode && (
            <a className="hh-open-full-map" href="#/map">
              Open the full map
            </a>
          )}
        </aside>
      </div>
      {!mapMode && (
        <>
          <MarkerGuide />
          <section className="hh-create-callout">
            <div>
              <h2>Nobody studying your course yet?</h2>
              <p>Pick a spot, set a time, and let classmates find you.</p>
            </div>
            <a className="hh-button" href="#/groups/new">
              Create Group
            </a>
          </section>
        </>
      )}
    </>
  )
}
