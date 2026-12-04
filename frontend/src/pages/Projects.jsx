import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import api, { formatDate, getErrorMessage, projectHealth } from '../api'
import Progress, { HealthLabel } from '../components/Progress.jsx'
import { useDrawerLink } from '../components/Drawer.jsx'
import { Empty, ErrorMessage, Loading } from '../components/Status.jsx'
import StatusTag from '../components/StatusTag.jsx'
import useAutoRefresh from '../useAutoRefresh.js'

const STATUS_FILTERS = [['', 'Todos'], ['Activo', 'Activos'], ['Finalizado', 'Finalizados']]

const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name, 'es'),
  end_date: (a, b) => a.end_date.localeCompare(b.end_date),
  progress: (a, b) => a.progress - b.progress,
}

function daysUntil(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(y, m - 1, d) - today) / 86400000)
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

// Indicación del plazo de un proyecto activo, la que más le importa a quien lo administra
function deadline(project) {
  if (project.status === 'Finalizado') return null
  const toStart = daysUntil(project.start_date)
  if (toStart > 0) return { text: `Empieza en ${plural(toStart, 'día')}`, tone: 'muted' }
  const left = daysUntil(project.end_date)
  if (left < 0) return { text: `Atrasado ${plural(-left, 'día')}`, tone: 'late' }
  if (left === 0) return { text: 'Termina hoy', tone: 'soon' }
  return { text: `${left === 1 ? 'Queda' : 'Quedan'} ${plural(left, 'día')}`, tone: left <= 7 ? 'soon' : 'muted' }
}

function SortHeader({ field, sort, onSort, children, className }) {
  const active = sort.key === field
  return (
    <th scope="col" className={className} aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="sort" onClick={() => onSort(field)}>
        {children}
        <span className="sort-arrow" aria-hidden="true">{active ? (sort.dir === 1 ? '↑' : '↓') : ''}</span>
      </button>
    </th>
  )
}

export default function Projects() {
  const location = useLocation()
  const navigate = useNavigate()
  const drawerLink = useDrawerLink()
  const [projects, setProjects] = useState([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState({ key: 'end_date', dir: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // La búsqueda va al servidor; el estado se filtra aquí para poder mostrar cuántos hay de cada uno
  function loadProjects() {
    setLoading(true)
    setError('')
    api.get('/projects', { params: search.trim() ? { q: search.trim() } : {} })
      .then((res) => setProjects(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }

  // Espera un poco después de escribir para no llamar a la API en cada tecla
  useEffect(() => {
    const timer = setTimeout(loadProjects, search ? 300 : 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // Actualización en segundo plano: sin el mensaje de "Cargando" para que la tabla no parpadee
  useAutoRefresh(() => {
    api.get('/projects', { params: search.trim() ? { q: search.trim() } : {} }).then((res) => setProjects(res.data)).catch(() => {})
  })

  const counts = { '': projects.length, Activo: 0, Finalizado: 0 }
  projects.forEach((p) => { counts[p.status] += 1 })

  const visible = projects
    .filter((p) => !status || p.status === status)
    // Los finalizados van siempre al final; dentro de cada grupo manda el orden elegido
    .sort((a, b) => (a.status === 'Finalizado') - (b.status === 'Finalizado') || SORTS[sort.key](a, b) * sort.dir)

  function sortBy(key) {
    setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }))
  }

  // Toda la fila abre el proyecto; los enlaces y botones de la fila siguen funcionando por su cuenta
  function openRow(e, id) {
    if (e.target.closest('a, button')) return
    navigate(`/proyectos/${id}`)
  }

  return (
    <>
      <div className="page-header">
        <h1>Proyectos</h1>
        <Link to="/proyectos/nuevo" state={drawerLink} className="btn btn-primary">Crear proyecto</Link>
      </div>

      {location.state?.message && <div className="alert alert-success" role="status">{location.state.message}</div>}

      <div className="toolbar">
        <div className="search-field">
          <label htmlFor="search" className="sr-only">Buscar por nombre</label>
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg>
          <input id="search" type="search" placeholder="Buscar por nombre" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="segmented" role="group" aria-label="Filtrar por estado">
          {STATUS_FILTERS.map(([value, label]) => (
            <button key={label} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>
              {label} <span className="count num">{counts[value]}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && <Loading text="Cargando proyectos…" />}
      {!loading && error && <ErrorMessage text={error} onRetry={loadProjects} />}
      {!loading && !error && visible.length === 0 && (
        <Empty>
          {search.trim() || status
            ? <p>Ningún proyecto coincide con la búsqueda.</p>
            : <><p>Todavía no hay proyectos registrados.</p><Link to="/proyectos/nuevo" state={drawerLink} className="btn btn-primary">Crear el primer proyecto</Link></>}
        </Empty>
      )}
      {!loading && !error && visible.length > 0 && (
        <table className="table table-projects">
          <thead>
            <tr>
              <SortHeader field="name" sort={sort} onSort={sortBy}>Proyecto</SortHeader>
              <SortHeader field="end_date" sort={sort} onSort={sortBy}>Periodo</SortHeader>
              <th scope="col" className="col-num">Integrantes</th>
              <SortHeader field="progress" sort={sort} onSort={sortBy} className="col-progress">Avance</SortHeader>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => {
              const due = deadline(p)
              const health = projectHealth(p)
              return (
                <tr key={p.id} className="row-link" onClick={(e) => openRow(e, p.id)}>
                  <td data-label="Proyecto" className="cell-project">
                    <Link to={`/proyectos/${p.id}`} className="row-title">{p.name}</Link>
                    <span className="row-sub">{p.description}</span>
                  </td>
                  <td data-label="Periodo">
                    <span className="cell-stack">
                      <span className="num">{formatDate(p.start_date)} – {formatDate(p.end_date)}</span>
                      {due && <span className={`deadline deadline-${due.tone}`}>{due.text}</span>}
                    </span>
                  </td>
                  <td data-label="Integrantes" className="num col-num">{p.member_count}</td>
                  <td data-label="Avance">
                    <span className="cell-stack cell-progress">
                      <Progress value={p.progress} label={`Avance de ${p.name}`} health={health} />
                      <span className="muted small num">
                        {p.task_count === 0 ? 'Sin tareas' : `${p.task_count - p.open_task_count}/${p.task_count} tareas finalizadas`}
                        {(health === 'risk' || health === 'late') && <> · <HealthLabel health={health} /></>}
                      </span>
                    </span>
                  </td>
                  <td data-label="Estado"><StatusTag status={p.status} /></td>
                  <td className="actions">
                    {p.can_edit && <Link to={`/proyectos/${p.id}/editar`} state={drawerLink} className="btn btn-small">Editar<span className="sr-only"> {p.name}</span></Link>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
