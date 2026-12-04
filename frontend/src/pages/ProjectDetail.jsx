import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import api, { TASK_STATUSES, formatDate, getErrorMessage, isOverdue, projectHealth, taskHealth } from '../api'
import Progress, { HealthLabel } from '../components/Progress.jsx'
import { useDrawerLink } from '../components/Drawer.jsx'
import { Empty, ErrorMessage, Loading } from '../components/Status.jsx'
import StatusTag from '../components/StatusTag.jsx'
import useAutoRefresh from '../useAutoRefresh.js'

export default function ProjectDetail() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const drawerLink = useDrawerLink()
  const [project, setProject] = useState(null)
  const [members, setMembers] = useState([])
  const [tasks, setTasks] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(location.state?.message || '')
  const [deleting, setDeleting] = useState(false)

  // Se recarga todo junto porque el avance del proyecto depende de sus tareas
  const load = useCallback(() => {
    return Promise.all([
      api.get(`/projects/${id}`),
      api.get(`/projects/${id}/members`),
      api.get(`/projects/${id}/tasks`),
    ])
      .then(([p, m, t]) => {
        setProject(p.data)
        setMembers(m.data)
        setTasks(t.data)
        setError('')
      })
      .catch((err) => setError(getErrorMessage(err)))
  }, [id])

  useEffect(() => { load() }, [load])
  useAutoRefresh(load)

  async function handleDelete() {
    if (!window.confirm(`¿Borrar el proyecto "${project.name}" y todas sus tareas? No se puede deshacer.`)) return
    setDeleting(true)
    try {
      await api.delete(`/projects/${id}`)
      navigate('/proyectos', { state: { message: 'Proyecto borrado.' } })
    } catch (err) {
      setError(getErrorMessage(err))
      setDeleting(false)
    }
  }

  if (error && !project) return <><Link to="/proyectos" className="back">Volver a proyectos</Link><ErrorMessage text={error} onRetry={load} /></>
  if (!project) return <Loading text="Cargando proyecto…" />

  const finished = project.status === 'Finalizado'
  const canEdit = project.can_edit

  return (
    <>
      <Link to="/proyectos" className="back">Volver a proyectos</Link>
      {notice && <div className="alert alert-success" role="status">{notice}</div>}
      {error && <ErrorMessage text={error} />}

      <div className="page-header">
        <div>
          <h1>{project.name}</h1>
          <p className="page-meta"><StatusTag status={project.status} /> <span className="num">{formatDate(project.start_date)} – {formatDate(project.end_date)}</span></p>
        </div>
        {canEdit && <div className="form-actions">
          <Link to={`/proyectos/${project.id}/editar`} state={drawerLink} className="btn btn-primary">Editar proyecto</Link>
          <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Borrando…' : 'Borrar proyecto'}
          </button>
        </div>}
      </div>
      {!canEdit && <p className="alert alert-info" role="note">Estás viendo este proyecto en modo consulta: solo sus integrantes o un administrador pueden modificarlo.</p>}

      <section className="panel" aria-labelledby="resumen">
        <h2 id="resumen" className="sr-only">Resumen</h2>
        <div className="project-summary">
          <div>
            <p className="label">Avance</p>
            <Progress value={project.progress} label="Avance del proyecto" health={projectHealth(project)} />
            <HealthLabel health={projectHealth(project)} />
            <p className="muted small">{project.task_count === 1 ? '1 tarea' : `${project.task_count} tareas`} · promedio del avance de cada tarea</p>
          </div>
          <dl className="details">
            <div><dt>Fecha de inicio</dt><dd className="num">{formatDate(project.start_date)}</dd></div>
            <div><dt>Fecha de finalización</dt><dd className="num">{formatDate(project.end_date)}</dd></div>
            <div><dt>Última modificación</dt><dd className="num">{formatDate(project.updated_at)}</dd></div>
          </dl>
        </div>
        <h3>Descripción</h3>
        <p className="description">{project.description}</p>
      </section>

      <Tasks project={project} tasks={tasks} finished={finished} canEdit={canEdit} onChange={load} onNotice={setNotice} />
      <Members projectId={project.id} members={members} canEdit={canEdit} onChange={load} onNotice={setNotice} />
    </>
  )
}

function Tasks({ project, tasks, finished, canEdit, onChange, onNotice }) {
  const canAdd = canEdit && !finished
  const drawerLink = useDrawerLink()
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [assignee, setAssignee] = useState('')
  const [error, setError] = useState('')
  // Las tareas del proyecto ya están cargadas: se filtran aquí sin volver a llamar a la API
  const term = search.trim().toLowerCase()
  const visible = tasks.filter((t) =>
    (!filter || t.status === filter)
    && (!assignee || String(t.assignee.id) === assignee)
    && (!term || t.title.toLowerCase().includes(term)))
  const assignees = [...new Map(tasks.map((t) => [t.assignee.id, t.assignee])).values()]
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
  const filtering = filter || assignee || term

  async function handleDelete(task) {
    if (!window.confirm(`¿Borrar la tarea "${task.title}"?`)) return
    setError('')
    try {
      await api.delete(`/tasks/${task.id}`)
      onNotice('Tarea borrada.')
      onChange()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <section aria-labelledby="tareas">
      <div className="section-header">
        <h2 id="tareas">Tareas</h2>
        {canAdd && <Link to={`/proyectos/${project.id}/tareas/nueva`} state={drawerLink} className="btn btn-primary btn-small">Nueva tarea</Link>}
      </div>
      {finished && <p className="muted small">El proyecto está finalizado: no admite tareas nuevas.</p>}
      {error && <ErrorMessage text={error} />}

      {tasks.length > 0 && (
        <div className="filters">
          <div className="field">
            <label htmlFor="task-search">Buscar por título</label>
            <input id="task-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="task-assignee">Responsable</label>
            <select id="task-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Todos</option>
              {assignees.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </div>
        </div>
      )}

      {tasks.length > 0 && (
        <div className="segmented" role="group" aria-label="Filtrar tareas por estado">
          {['', ...TASK_STATUSES].map((s) => (
            <button key={s || 'todas'} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}>
              {s || 'Todas'} <span className="count num">{s ? tasks.filter((t) => t.status === s).length : tasks.length}</span>
            </button>
          ))}
        </div>
      )}

      {tasks.length === 0 && (
        <Empty>
          <p>Este proyecto todavía no tiene tareas.</p>
          {canAdd && <Link to={`/proyectos/${project.id}/tareas/nueva`} state={drawerLink} className="btn btn-primary">Crear la primera tarea</Link>}
        </Empty>
      )}
      {tasks.length > 0 && visible.length === 0 && (
        <Empty>
          <p>Ninguna tarea coincide con los filtros.</p>
          {filtering && <button type="button" className="btn" onClick={() => { setFilter(''); setSearch(''); setAssignee('') }}>Quitar filtros</button>}
        </Empty>
      )}
      {visible.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Tarea</th>
              <th scope="col">Responsable</th>
              <th scope="col">Fecha límite</th>
              <th scope="col">Estado</th>
              <th scope="col" className="col-progress">Avance</th>
              {canEdit && <th scope="col"><span className="sr-only">Acciones</span></th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((t) => (
              <tr key={t.id}>
                <td data-label="Tarea" className="row-title">{t.title}</td>
                <td data-label="Responsable">{t.assignee.full_name}</td>
                <td data-label="Fecha límite" className="num">
                  <span>{t.due_date ? formatDate(t.due_date) : <span className="muted">—</span>}
                  {isOverdue(t) && <span className="tag tag-vencida">Vencida</span>}</span>
                </td>
                <td data-label="Estado"><StatusTag status={t.status} /></td>
                <td data-label="Avance"><Progress value={t.progress} label={`Avance de ${t.title}`} health={taskHealth(t)} /></td>
                {canEdit && <td className="actions">
                  <Link to={`/proyectos/${project.id}/tareas/${t.id}/editar`} state={drawerLink} className="btn btn-small">Actualizar<span className="sr-only"> {t.title}</span></Link>
                  <button type="button" className="btn btn-small btn-quiet" onClick={() => handleDelete(t)}>Borrar<span className="sr-only"> {t.title}</span></button>
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Members({ projectId, members, canEdit, onChange, onNotice }) {
  const [users, setUsers] = useState([])
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get('/users').then((res) => setUsers(res.data)).catch((err) => setError(getErrorMessage(err)))
  }, [])

  const candidates = users.filter((u) => u.is_active && !members.some((m) => m.id === u.id))

  async function run(action, message) {
    setBusy(true)
    setError('')
    try {
      await action()
      onNotice(message)
      await onChange()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function handleAdd(e) {
    e.preventDefault()
    if (!selected) return
    run(() => api.post(`/projects/${projectId}/members`, { user_id: Number(selected) }), 'Integrante agregado.')
      .then(() => setSelected(''))
  }

  function handleRemove(member) {
    if (!window.confirm(`¿Quitar a ${member.full_name} del proyecto?`)) return
    run(() => api.delete(`/projects/${projectId}/members/${member.id}`), 'Integrante quitado.')
  }

  return (
    <section aria-labelledby="integrantes" className="panel members">
      <h2 id="integrantes">Integrantes <span className="count num">{members.length}</span></h2>
      {error && <ErrorMessage text={error} />}

      <div className="members-body">
      {members.length === 0
        ? <p className="muted">Todavía no hay integrantes.</p>
        : (
          <ul className="member-list">
            {members.map((m) => (
              <li key={m.id}>
                <span className="avatar" aria-hidden="true">{initials(m.full_name)}</span>
                <span className="member-name">{m.full_name}<span className="muted small">@{m.username}</span></span>
                {canEdit && <button type="button" className="btn btn-small btn-quiet" onClick={() => handleRemove(m)} disabled={busy}>
                  Quitar<span className="sr-only"> a {m.full_name}</span>
                </button>}
              </li>
            ))}
          </ul>
        )}

      {canEdit && <form className="member-add" onSubmit={handleAdd}>
        <label htmlFor="new-member">Agregar integrante</label>
        <div className="inline-field">
          <select id="new-member" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={candidates.length === 0}>
            <option value="">{candidates.length ? 'Elige un usuario' : 'No hay más usuarios activos'}</option>
            {candidates.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
          </select>
          <button type="submit" className="btn" disabled={!selected || busy}>Agregar</button>
        </div>
      </form>}
      </div>
    </section>
  )
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}
