import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import api, { formatDate, getErrorMessage } from '../api'
import { Empty, ErrorMessage, Loading } from '../components/Status.jsx'
import Progress from '../components/Progress.jsx'
import StatusTag from '../components/StatusTag.jsx'

export default function Projects() {
  const location = useLocation()
  const [projects, setProjects] = useState([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function loadProjects() {
    setLoading(true)
    setError('')
    const params = {}
    if (search.trim()) params.q = search.trim()
    if (status) params.status_filter = status
    api.get('/projects', { params })
      .then((res) => setProjects(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }

  // Espera un poco despues de escribir para no llamar a la API en cada tecla;
  // sin filtros (al abrir la pagina) carga al instante
  useEffect(() => {
    const timer = setTimeout(loadProjects, search || status ? 300 : 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status])

  const filtering = search.trim() || status

  return (
    <>
      <div className="page-header">
        <h1>Proyectos</h1>
        <Link to="/proyectos/nuevo" className="btn btn-primary">Crear proyecto</Link>
      </div>

      {location.state?.message && <div className="alert alert-success" role="status">{location.state.message}</div>}

      <div className="filters">
        <div className="field">
          <label htmlFor="search">Buscar por nombre</label>
          <input id="search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="status">Estado</label>
          <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            <option value="Activo">Activo</option>
            <option value="Finalizado">Finalizado</option>
          </select>
        </div>
      </div>

      {loading && <Loading text="Cargando proyectos…" />}
      {!loading && error && <ErrorMessage text={error} onRetry={loadProjects} />}
      {!loading && !error && projects.length === 0 && (
        <Empty>
          {filtering
            ? <p>Ningún proyecto coincide con la búsqueda.</p>
            : <><p>Todavía no hay proyectos registrados.</p><Link to="/proyectos/nuevo" className="btn btn-primary">Crear el primer proyecto</Link></>}
        </Empty>
      )}
      {!loading && !error && projects.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Inicio</th>
              <th scope="col">Fin</th>
              <th scope="col">Estado</th>
              <th scope="col" className="col-progress">Avance</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td data-label="Nombre"><Link to={`/proyectos/${p.id}`} className="row-title">{p.name}</Link></td>
                <td data-label="Inicio" className="num">{formatDate(p.start_date)}</td>
                <td data-label="Fin" className="num">{formatDate(p.end_date)}</td>
                <td data-label="Estado"><StatusTag status={p.status} /></td>
                <td data-label="Avance"><Progress value={p.progress} label={`Avance de ${p.name}`} /></td>
                <td className="actions">
                  <Link to={`/proyectos/${p.id}/editar`} className="btn btn-small">Editar<span className="sr-only"> {p.name}</span></Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
