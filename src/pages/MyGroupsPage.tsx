import GroupResults from '../components/groups/GroupResults'
import { useGroupResults } from '../hooks/useGroupResults'

export default function MyGroupsPage() {
  const result = useGroupResults('mine')
  return (
    <>
      <div className="hh-page-intro">
        <h1>My groups</h1>
        <p>Your joined and hosted huddles. Past and cancelled meetings stay here for reference.</p>
        <a href="#/discover">Find another study group</a>
      </div>
      <GroupResults result={result} mine />
    </>
  )
}
