import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import api, { getErrorMessage } from '../api'
import { useAuth } from '../auth.jsx'
import { useDrawerLink } from '../components/Drawer.jsx'
import { Empty, ErrorMessage, Loading } from '../components/Status.jsx'

export default function Users() {
  const { user: me } = useAuth()
  const location = useLocation()
  const drawerLink = useDrawerLink()
  const isAdmin = me.role === 'admin'
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function loadUsers() {
    setLoading(true)
    setError('')
    api.get('/users', { params: search.trim() ? { q: search.trim() } : {} })
      .then((res) => setUsers(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const timer = setTimeout(loadUsers, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  return (
    <>
      <div className="page-header">
        <h1>Usuarios</h1>
        {isAdmin && <Link to="/usuarios/nuevo" state={drawerLink} className="btn btn-primary">Registrar usuario</Link>}
      </div>

      {location.state?.message && <div className="alert alert-success" role="status">{location.state.message}</div>}

      <div className="filters">
        <div className="field">
          <label htmlFor="search">Buscar por nombre, usuario o correo</label>
          <input id="search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading && <Loading text="Cargando usuarios…" />}
      {!loading && error && <ErrorMessage text={error} onRetry={loadUsers} />}
      {!loading && !error && users.length === 0 && <Empty><p>Ningún usuario coincide con la búsqueda.</p></Empty>}
      {!loading && !error && users.length > 0 && (
        <table className="table table-users">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Usuario</th>
              <th scope="col">Correo</th>
              <th scope="col">Rol</th>
              {isAdmin && <th scope="col" className="col-num">Proyectos</th>}
              {isAdmin && <th scope="col" className="col-num">Tareas abiertas</th>}
              {isAdmin && <th scope="col">Estado</th>}
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td data-label="Nombre" className="row-title">{u.full_name}</td>
                <td data-label="Usuario">{u.username}</td>
                <td data-label="Correo" className="break">{u.email}</td>
                <td data-label="Rol">{u.role === 'admin' ? 'Administrador' : 'Usuario'}</td>
                {/* Carga de trabajo y estado: solo los ve el administrador */}
                {isAdmin && <td data-label="Proyectos" className="num col-num">{u.project_count}</td>}
                {isAdmin && <td data-label="Tareas abiertas" className="num col-num">{u.open_task_count}</td>}
                {isAdmin && (
                  <td data-label="Estado">
                    <span className={`tag ${u.is_active ? 'tag-activo' : 'tag-inactivo'}`}>{u.is_active ? 'Activo' : 'Inactivo'}</span>
                  </td>
                )}
                <td className="actions">
                  {(isAdmin || me.id === u.id) && (
                    <Link to={`/usuarios/${u.id}/editar`} state={drawerLink} className="btn btn-small">Editar<span className="sr-only"> {u.full_name}</span></Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
