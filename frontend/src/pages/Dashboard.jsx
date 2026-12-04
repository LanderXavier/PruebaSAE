import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { TASK_STATUSES, formatDate, getErrorMessage, isOverdue, scheduleHealth, slug } from '../api'
import { useAuth } from '../auth.jsx'
import { useDrawerLink } from '../components/Drawer.jsx'
import Progress, { HealthLabel } from '../components/Progress.jsx'
import { Empty, ErrorMessage, Loading } from '../components/Status.jsx'
import useAutoRefresh from '../useAutoRefresh.js'

// Los mismos bloques sirven para el panel general (admin) y el personal (cada usuario); solo cambian los textos
const COPY = {
  general: {
    title: 'Panel general',
    intro: 'Así van todos los proyectos hoy.',
    stats: ['Proyectos activos', 'Proyectos finalizados', 'Tareas abiertas', 'Tareas vencidas', 'Avance general'],
    projects: 'Avance de proyectos activos',
    noProjects: 'No hay proyectos activos.',
    tasks: 'Tareas por estado',
  },
  personal: {
    title: 'Mi panel',
    intro: 'Así van tus proyectos y tus tareas.',
    stats: ['Mis proyectos activos', 'Proyectos finalizados', 'Mis tareas abiertas', 'Mis tareas vencidas', 'Mi avance'],
    projects: 'Avance de mis proyectos',
    noProjects: 'Todavía no participas en proyectos activos. Cuando te agreguen como integrante aparecerán aquí.',
    tasks: 'Mis tareas por estado',
  },
}

export default function Dashboard() {
  const { user } = useAuth()
  const drawerLink = useDrawerLink()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.get('/dashboard').then((res) => { setData(res.data); setError('') }).catch((err) => setError(getErrorMessage(err)))
  }, [])

  useEffect(() => { load() }, [load])
  // En segundo plano un fallo de red no reemplaza el panel por un error; se reintenta en la siguiente vuelta
  useAutoRefresh(() => { api.get('/dashboard').then((res) => setData(res.data)).catch(() => {}) })

  if (error) return <ErrorMessage text={error} onRetry={load} />
  if (!data) return <Loading text="Cargando panel…" />

  const copy = COPY[data.scope]
  const { projects_by_status: projects, tasks_by_status: tasks } = data
  const totalTasks = TASK_STATUSES.reduce((sum, s) => sum + tasks[s], 0)
  const openTasks = totalTasks - tasks.Finalizada

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{copy.title}</h1>
          <p className="page-meta">Hola, {user.full_name.split(' ')[0]}. {copy.intro}</p>
        </div>
        <Link to="/proyectos/nuevo" state={drawerLink} className="btn btn-primary">Crear proyecto</Link>
      </div>

      <section className="panel stats" aria-label="Indicadores">
        <Stat label={copy.stats[0]} value={projects.Activo} />
        <Stat label={copy.stats[1]} value={projects.Finalizado} />
        <Stat label={copy.stats[2]} value={openTasks} />
        <Stat label={copy.stats[3]} value={data.overdue_tasks} alert={data.overdue_tasks > 0} />
        <div className="stat stat-wide">
          <p className="label">{copy.stats[4]}</p>
          <Progress value={data.overall_progress} label={copy.stats[4]} />
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel" aria-labelledby="avance-proyectos">
          <h2 id="avance-proyectos">{copy.projects}</h2>
          {data.active_projects.length === 0
            ? <p className="muted">{copy.noProjects}</p>
            : (
              <>
                <ul className="progress-list">
                  {data.active_projects.map((p) => {
                    const health = scheduleHealth(p.progress, p.start_date, p.end_date, false)
                    return (
                      <li key={p.id}>
                        <div className="progress-list-head">
                          <Link to={`/proyectos/${p.id}`} className="row-title">{p.name}</Link>
                          <span className="muted small num">Termina {formatDate(p.end_date)}</span>
                        </div>
                        <Progress value={p.progress} label={`Avance de ${p.name}`} health={health} />
                        {p.task_count === 0
                          ? <p className="muted small">Sin tareas todavía</p>
                          : (health === 'risk' || health === 'late') && <p className="small"><HealthLabel health={health} /></p>}
                      </li>
                    )
                  })}
                </ul>
                <HealthLegend />
              </>
            )}
        </section>

        <section className="panel" aria-labelledby="tareas-estado">
          <h2 id="tareas-estado">{copy.tasks}</h2>
          {totalTasks === 0
            ? <p className="muted">{data.scope === 'personal' ? 'No tienes tareas asignadas.' : 'Todavía no hay tareas.'}</p>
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
        <h2 id="mis-tareas">Mis próximas entregas</h2>
        {data.my_tasks.length > 0 && <p className="muted small">Mueve el avance o cambia el estado y pulsa Guardar. Para editar el resto de la tarea, abre su nombre.</p>}
        {data.my_tasks.length === 0
          ? <Empty><p>No tienes tareas abiertas asignadas. Todo al día.</p></Empty>
          : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Tarea</th>
                  <th scope="col">Proyecto</th>
                  <th scope="col">Fecha límite</th>
                  <th scope="col" className="col-quick">Avance y estado</th>
                </tr>
              </thead>
              <tbody>
                {data.my_tasks.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Tarea"><Link to={`/proyectos/${t.project.id}/tareas/${t.id}/editar`} state={drawerLink} className="row-title">{t.title}</Link></td>
                    <td data-label="Proyecto"><Link to={`/proyectos/${t.project.id}`}>{t.project.name}</Link></td>
                    <td data-label="Fecha límite" className="num">
                      <span>
                        {t.due_date ? formatDate(t.due_date) : <span className="muted">—</span>}
                        {isOverdue(t) && <span className="tag tag-vencida">Vencida</span>}
                      </span>
                    </td>
                    <td data-label="Avance y estado" className="cell-quick"><QuickUpdate key={t.updated_at} task={t} onSaved={load} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </>
  )
}

// El responsable actualiza su tarea sin abrir el formulario completo
function QuickUpdate({ task, onSaved }) {
  const [status, setStatus] = useState(task.status)
  const [progress, setProgress] = useState(task.progress)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [askFinish, setAskFinish] = useState(false)
  const dialog = useRef(null)

  // Diálogo nativo: showModal da foco, Esc y bloqueo del fondo sin código extra
  useEffect(() => {
    if (askFinish) dialog.current?.showModal()
    else dialog.current?.close()
  }, [askFinish])
  const dirty = status !== task.status || progress !== task.progress

  function changeProgress(value) {
    setProgress(value)
    // Llegar al 100 % suele significar que la tarea terminó: se pregunta en vez de asumirlo
    setAskFinish(value === 100 && status !== 'Finalizada')
  }

  function changeStatus(value) {
    setStatus(value)
    setAskFinish(false)
    if (value === 'Finalizada') setProgress(100)
  }

  async function save(e, newStatus = status) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.put(`/tasks/${task.id}`, { status: newStatus, progress })
      onSaved()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="quick-update" onSubmit={save}>
      <label className="sr-only" htmlFor={`pr-${task.id}`}>Avance de {task.title}</label>
      <input id={`pr-${task.id}`} type="range" min="0" max="100" step="5" value={progress}
        disabled={status === 'Finalizada'} onChange={(e) => changeProgress(Number(e.target.value))} />
      <output htmlFor={`pr-${task.id}`} className="num">{progress}%</output>
      <label className="sr-only" htmlFor={`st-${task.id}`}>Estado de {task.title}</label>
      <select id={`st-${task.id}`} value={status} onChange={(e) => changeStatus(e.target.value)}>
        {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      {/* Siempre ocupa su lugar; solo se muestra cuando hay cambios */}
      <button type="submit" className="btn btn-primary btn-small" hidden={!dirty} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby={`fin-${task.id}`}
        onCancel={(e) => { e.preventDefault(); setAskFinish(false) }}>
        <h2 id={`fin-${task.id}`}>¿Dar por finalizada la tarea?</h2>
        <p><strong>{task.title}</strong> llegó al 100 %. Si la finalizas, cuenta como completada en el proyecto.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" autoFocus disabled={saving} onClick={(e) => save(e, 'Finalizada')}>
            {saving ? 'Guardando…' : 'Sí, finalizar'}
          </button>
          <button type="button" className="btn" onClick={() => setAskFinish(false)}>Todavía no</button>
        </div>
      </dialog>
      {error && <p className="field-error" role="alert">{error}</p>}
    </form>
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

// Explica qué significa cada color de las barras
function HealthLegend() {
  return (
    <p className="health-legend small muted">
      <span>Ritmo frente al plazo:</span>
      <span><span className="swatch health-swatch-ok" aria-hidden="true" /> A tiempo</span>
      <span><span className="swatch health-swatch-risk" aria-hidden="true" /> En riesgo</span>
      <span><span className="swatch health-swatch-late" aria-hidden="true" /> Retrasado</span>
    </p>
  )
}
