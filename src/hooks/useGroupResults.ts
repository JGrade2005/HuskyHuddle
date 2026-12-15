import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { GROUP_STORAGE_KEY, groupService } from '../services/groupDiscovery'
import { GROUPS_CHANGED_EVENT } from '../services/groupEvents'
import type { GroupFilters, GroupView } from '../types/groupDiscovery'
import { EMPTY_GROUP_FILTERS } from '../types/groupDiscovery'

export function useGroupResults(
  mode: 'discover' | 'mine' | 'details' | 'edit',
  filters: GroupFilters = EMPTY_GROUP_FILTERS,
  groupId = '',
) {
  const { user } = useAuth()
  const userId = user?.id
  const currentUserId = useRef(userId)
  currentUserId.current = userId
  const [groups, setGroups] = useState<GroupView[]>([])
  const [loadedUserId, setLoadedUserId] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const [pendingGroupId, setPendingGroupId] = useState('')
  const request = useRef(0)
  const mounted = useRef(false)
  const submitting = useRef(false)
  const { query, location, date, timeOfDay, hasSpots } = filters

  const refresh = useCallback(
    async (background = false) => {
      const currentRequest = ++request.current
      if (!background) setLoading(true)
      try {
        if (!userId) throw new Error('Sign in before browsing groups.')
        const result =
          mode === 'edit'
            ? [await groupService.getGroupForEditing(groupId)]
            : mode === 'details'
              ? [await groupService.getGroupById(groupId)]
              : mode === 'mine'
                ? await groupService.getMyGroups()
                : await groupService.listGroups({ query, location, date, timeOfDay, hasSpots })
        if (mounted.current && currentRequest === request.current) {
          setGroups(result)
          setLoadedUserId(userId)
          setError('')
        }
      } catch (error) {
        if (mounted.current && currentRequest === request.current) {
          setError(
            error instanceof Error ? error.message : 'Could not load groups. Please try again.',
          )
          if (!background || mode === 'details' || mode === 'edit') setGroups([])
        }
      } finally {
        if (mounted.current && currentRequest === request.current) setLoading(false)
      }
    },
    [userId, mode, groupId, query, location, date, timeOfDay, hasSpots],
  )

  const latestRefresh = useRef(refresh)
  useEffect(() => {
    latestRefresh.current = refresh
  }, [refresh])

  useEffect(() => {
    mounted.current = true
    setNotice(null)
    void refresh()
    const reload = () => {
      if (submitting.current) return
      void refresh(true)
    }
    const storage = (event: StorageEvent) => {
      if (event.key === GROUP_STORAGE_KEY || event.key === null) reload()
    }
    const timer = window.setInterval(reload, 30_000)
    window.addEventListener('storage', storage)
    window.addEventListener('focus', reload)
    window.addEventListener(GROUPS_CHANGED_EVENT, reload)
    return () => {
      mounted.current = false
      request.current++
      window.clearInterval(timer)
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', reload)
      window.removeEventListener(GROUPS_CHANGED_EVENT, reload)
    }
  }, [refresh])

  async function changeMembership(id: string, action: 'join' | 'leave') {
    if (submitting.current) return
    const actorId = userId
    submitting.current = true
    setPendingGroupId(id)
    setNotice(null)
    try {
      const updated =
        action === 'join' ? await groupService.joinGroup(id) : await groupService.leaveGroup(id)
      if (!mounted.current || currentUserId.current !== actorId) return
      setGroups((current) =>
        current
          .map((group) => (group.id === id ? updated : group))
          .filter((group) => mode !== 'mine' || group.viewer.isMember),
      )
      setNotice({
        kind: 'success',
        message:
          action === 'join'
            ? `You joined ${updated.title}. Find it in My groups.`
            : `You left ${updated.title}. Your spot is available again.`,
      })
      await latestRefresh.current(true)
    } catch (error) {
      if (mounted.current && currentUserId.current === actorId) {
        setNotice({
          kind: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Membership could not be updated. Please try again.',
        })
        await latestRefresh.current(true)
      }
    } finally {
      submitting.current = false
      if (mounted.current) setPendingGroupId('')
    }
  }

  async function loadSamples() {
    if (submitting.current) return
    submitting.current = true
    setPendingGroupId('load-samples')
    setNotice(null)
    try {
      const added = await groupService.addSampleGroups()
      if (!mounted.current) return
      setNotice({
        kind: 'success',
        message: added
          ? `Added ${added} upcoming sample groups. Your saved groups and memberships were kept.`
          : 'Upcoming sample groups are already available. Your saved groups and memberships were kept.',
      })
      await latestRefresh.current(true)
    } catch (error) {
      if (mounted.current)
        setNotice({
          kind: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Could not load sample groups. Please try again.',
        })
    } finally {
      submitting.current = false
      if (mounted.current) setPendingGroupId('')
    }
  }

  return {
    groups: loadedUserId === userId ? groups : [],
    loading,
    error,
    notice,
    pendingGroupId,
    refresh,
    changeMembership,
    loadSamples,
  }
}
