import { useContext } from 'react'
import { AuthContext } from './context.js'

// { user, checking, setUser, refresh, logout }
// `user` is null when logged out and undefined while the first session check runs
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return context
}
