import { createContext, useContext, useEffect, useState } from 'react'
import api, { refreshAccessToken, setAccessToken } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Al abrir o recargar la app, si la cookie de refresh sigue valida se recupera la sesion
  useEffect(() => {
    refreshAccessToken()
      .then(() => api.get('/auth/me'))
      .then((res) => setUser(res.data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  async function login(username, password) {
    const form = new URLSearchParams({ username, password })
    const res = await api.post('/auth/login', form)
    setAccessToken(res.data.access_token)
    const me = await api.get('/auth/me')
    setUser(me.data)
  }

  async function logout() {
    try {
      await api.post('/auth/logout')
    } finally {
      setAccessToken(null)
      setUser(null)
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
