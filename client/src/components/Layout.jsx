import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import '../styles/layout.css'

const links = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/questions', label: 'Questions' },
  { to: '/jobs', label: 'Jobs' },
  { to: '/plan', label: 'Prep Plan' },
  { to: '/admin', label: 'Admin' },
]

function AccountArea() {
  const { user, checking, logout } = useAuth()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)

  // Keep the space while the session check runs so the header does not jump
  if (checking) {
    return <div className="account" aria-hidden="true" />
  }

  if (!user) {
    return (
      <div className="account">
        <NavLink to="/login" className="button">
          Log in
        </NavLink>
      </div>
    )
  }

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await logout()
      navigate('/login')
    } finally {
      setLoggingOut(false)
    }
  }

  const name = user.username || user.email
  return (
    <div className="account">
      <NavLink to="/login" className="account-name" title="My account">
        <span className="avatar" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="account-username">{name}</span>
      </NavLink>
      <button
        type="button"
        className="button button-secondary button-small"
        onClick={handleLogout}
        disabled={loggingOut}
      >
        {loggingOut ? 'Logging out...' : 'Log out'}
      </button>
    </div>
  )
}

function Layout() {
  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <NavLink to="/" className="brand">
            TechPrep
          </NavLink>
          <nav className="nav">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to}>
                {link.label}
              </NavLink>
            ))}
          </nav>
          <AccountArea />
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}

export default Layout
