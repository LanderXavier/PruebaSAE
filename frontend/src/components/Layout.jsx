import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <>
      <a href="#contenido" className="skip-link">Saltar al contenido</a>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="app-name">Gestión de proyectos</span>
          <nav aria-label="Principal">
            <NavLink to="/panel">Panel</NavLink>
            <NavLink to="/proyectos">Proyectos</NavLink>
            <NavLink to="/usuarios">Usuarios</NavLink>
          </nav>
          <div className="session">
            <span className="session-user">{user.full_name}</span>
            <button type="button" className="btn btn-on-dark" onClick={handleLogout}>Cerrar sesión</button>
          </div>
        </div>
      </header>
      <main id="contenido" className="container">
        <Outlet />
      </main>
    </>
  )
}
