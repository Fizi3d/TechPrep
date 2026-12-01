import { createContext } from 'react'

// Who is logged in, shared by the whole app (the header, the login page, ...)
export const AuthContext = createContext(null)
