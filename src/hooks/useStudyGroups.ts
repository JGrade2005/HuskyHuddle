import { useState } from 'react'
import {
  createExamples,
  createGroup,
  DEMO_STUDENT,
  loadGroups,
  saveGroups,
  toggleMembership,
  validateGroup,
} from '../services/studyGroups'
import type { NewStudyGroup, StudyGroup } from '../types/studyGroup'

export function useStudyGroups(organizerName = DEMO_STUDENT.name) {
  const [state, setState] = useState(loadGroups)

  function persist(groups: StudyGroup[]) {
    const saved = saveGroups(groups)
    setState({
      groups,
      warning: saved
        ? ''
        : 'Changes are available for this session only. Browser storage is unavailable or full.',
    })
  }

  function addGroup(input: NewStudyGroup): string | null {
    const error = validateGroup(input)
    if (error) return error
    persist([createGroup(input, organizerName), ...state.groups])
    return null
  }

  function changeMembership(id: string) {
    persist(state.groups.map((group) => (group.id === id ? toggleMembership(group) : group)))
  }

  function cancelGroup(id: string) {
    persist(
      state.groups.filter((group) => group.id !== id || group.organizerId !== DEMO_STUDENT.id),
    )
  }

  function addSamples() {
    const ids = new Set(state.groups.map((group) => group.id))
    persist([...state.groups, ...createExamples().filter((group) => !ids.has(group.id))])
  }

  return { ...state, addGroup, changeMembership, cancelGroup, addSamples }
}
