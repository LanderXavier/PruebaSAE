import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { TASK_STATUSES, formatDate, getErrorMessage, isOverdue, slug } from '../api'
import { useAuth } from '../auth.jsx'
import Progress from '../components/Progress.jsx'
import { Empty, ErrorMessage, Loading } from '../components/Status.jsx'
import StatusTag from '../components/StatusTag.jsx'

export default function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.get('/dashboard').then((res) => { setData(res.data); setError('') }).catch((err) => setError(getErrorMessage(err)))
  }, [])

  useEffect(() => { load() }, [load])

  if (error) return <ErrorMessage text={error} onRetry={load} />
  if (!data) return <Loading text="Cargando panel…" />

  const { projects_by_status: projects, tasks_by_status: tasks } = data
  const totalTasks = TASK_STATUSES.reduce((sum, s) => sum + tasks[s], 0)
  const openTasks = totalTasks - tasks.Finalizada

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Panel</h1>
          <p className="page-meta">Hola, {user.full_name.split(' ')[0]}. Así van los proyectos hoy.</p>
        </div>
        <Link to="/proyectos/nuevo" className="btn btn-primary">Crear proyecto</Link>
      </div>

      <section className="panel stats" aria-label="Indicadores">
        <Stat label="Proyectos activos" value={projects.Activo} />
        <Stat label="Proyectos finalizados" value={projects.Finalizado} />
        <Stat label="Tareas abiertas" value={openTasks} />
        <Stat label="Tareas vencidas" value={data.overdue_tasks} alert={data.overdue_tasks > 0} />
        <div className="stat stat-wide">
          <p className="label">Avance general</p>
          <Progress value={data.overall_progress} label="Avance general de todas las tareas" />
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel" aria-labelledby="avance-proyectos">
          <h2 id="avance-proyectos">Avance de proyectos activos</h2>
          {data.active_projects.length === 0
            ? <p className="muted">No hay proyectos activos.</p>
            : (
              <ul className="progress-list">
                {data.active_projects.map((p) => (
                  <li key={p.id}>
                    <div className="progress-list-head">
                      <Link to={`/proyectos/${p.id}`} className="row-title">{p.name}</Link>
                      <span className="muted small num">Termina {formatDate(p.end_date)}</span>
                    </div>
                    <Progress value={p.progress} label={`Avance de ${p.name}`} />
                    {p.task_count === 0 && <p className="muted small">Sin tareas todavía</p>}
                  </li>
                ))}
              </ul>
            )}
        </section>

        <section className="panel" aria-labelledby="tareas-estado">
          <h2 id="tareas-estado">Tareas por estado</h2>
          {totalTasks === 0
            ? <p className="muted">Todavía no hay tareas.</p>
            : (
              <>
                <div className="stacked-bar" aria-hidden="true">
                  {TASK_STATUSES.filter((s) => tasks[s] > 0).map((s) => (
                    <span key={s} className={`seg seg-${slug(s)}`} style={{ flexGrow: tasks[s] }} />
                  ))}
                </div>
                <ul className="legend">
                  {TASK_STATUSES.map((s) => (
                    <li key={s}>
                      <span className={`swatch seg-${slug(s)}`} aria-hidden="true" />
                      <span>{s}</span>
                      <span className="num">{tasks[s]}</span>
                      <span className="muted num">{Math.round((tasks[s] / totalTasks) * 100)}%</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
        </section>
      </div>

      <section aria-labelledby="mis-tareas">
        <h2 id="mis-tareas">Mis tareas pendientes</h2>
        {data.my_tasks.length === 0
          ? <Empty><p>No tienes tareas abiertas asignadas.</p></Empty>
          : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Tarea</th>
                  <th scope="col">Proyecto</th>
                  <th scope="col">Fecha límite</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="col-progress">Avance</th>
                </tr>
              </thead>
              <tbody>
                {data.my_tasks.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Tarea"><Link to={`/proyectos/${t.project.id}/tareas/${t.id}/editar`} className="row-title">{t.title}</Link></td>
                    <td data-label="Proyecto"><Link to={`/proyectos/${t.project.id}`}>{t.project.name}</Link></td>
                    <td data-label="Fecha límite" className="num">
                      <span>{t.due_date ? formatDate(t.due_date) : <span className="muted">—</span>}
                      {isOverdue(t) && <span className="tag tag-vencida">Vencida</span>}</span>
                    </td>
                    <td data-label="Estado"><StatusTag status={t.status} /></td>
                    <td data-label="Avance"><Progress value={t.progress} label={`Avance de ${t.title}`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </>
  )
}

function Stat({ label, value, alert }) {
  return (
    <div className={`stat${alert ? ' stat-alert' : ''}`}>
      <p className="label">{label}</p>
      <p className="stat-value num">{value}</p>
    </div>
  )
}
