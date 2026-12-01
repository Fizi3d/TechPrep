import { useCallback, useEffect, useMemo, useState } from 'react'
import { get, post } from '../api/client.js'
import { AuthContext } from './context.js'

// Provides who is logged in to the whole app; read it with useAuth() from ./useAuth.js.
// `user` is null when logged out and undefined while the first check is running.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined)

  const refresh = useCallback(async () => {
    try {
      const data = await get('/api/me')
      setUser(data.user || null)
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    // Ask the server once on load whether the session cookie is still valid
    let ignore = false
    get('/api/me')
      .then((data) => {
        if (!ignore) setUser(data.user || null)
      })
      .catch(() => {
        if (!ignore) setUser(null)
      })
    return () => {
      ignore = true
    }
  }, [])

  const logout = useCallback(async () => {
    await post('/api/logout')
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, checking: user === undefined, setUser, refresh, logout }),
    [user, refresh, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
