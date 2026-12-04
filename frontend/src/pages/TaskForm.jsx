import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { TASK_STATUSES, formatDate, getErrorMessage } from '../api'
import { CancelButton, FormHeader, useDrawer } from '../components/Drawer.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'

const emptyForm = { title: '', description: '', assignee_id: '', status: 'Pendiente', progress: 0, due_date: '' }

function validate(form, project) {
  const errors = {}
  if (form.title.trim().length < 3) errors.title = 'El título debe tener al menos 3 caracteres.'
  if (!form.assignee_id) errors.assignee_id = 'Elige quién es responsable de la tarea.'
  const progress = Number(form.progress)
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) errors.progress = 'Escribe un número entero entre 0 y 100.'
  if (form.due_date && (form.due_date < project.start_date || form.due_date > project.end_date)) {
    errors.due_date = `Debe estar entre ${formatDate(project.start_date)} y ${formatDate(project.end_date)}.`
  }
  return errors
}

export default function TaskForm() {
  const { id: projectId, taskId } = useParams()
  const isEdit = Boolean(taskId)
  const navigate = useNavigate()
  const drawer = useDrawer()
  const [project, setProject] = useState(null)
  const [members, setMembers] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [dates, setDates] = useState(null)
  const backTo = `/proyectos/${projectId}`

  useEffect(() => {
    const requests = [api.get(`/projects/${projectId}`), api.get(`/projects/${projectId}/members`)]
    if (isEdit) requests.push(api.get(`/tasks/${taskId}`))
    Promise.all(requests)
      .then(([p, m, t]) => {
        setProject(p.data)
        setMembers(m.data)
        if (t) {
          const { title, description, assignee, status, progress, due_date, created_at, updated_at } = t.data
          setForm({ title, description, assignee_id: String(assignee.id), status, progress, due_date: due_date || '' })
          setDates({ created_at, updated_at })
          // Un responsable que ya dejó el proyecto se muestra igual para no perderlo al guardar
          if (!m.data.some((u) => u.id === assignee.id)) setMembers([...m.data, assignee])
        }
      })
      .catch((err) => setServerError(getErrorMessage(err)))
  }, [projectId, taskId, isEdit])

  function handleChange(e) {
    const { name, value } = e.target
    const next = { ...form, [name]: value }
    // Completar una tarea la deja al 100 %, igual que en el servidor
    if (name === 'status' && value === 'Finalizada') next.progress = 100
    setForm(next)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const newErrors = validate(form, project)
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSaving(true)
    setServerError('')
    const data = {
      title: form.title.trim(),
      description: form.description.trim(),
      assignee_id: Number(form.assignee_id),
      status: form.status,
      progress: Number(form.progress),
      due_date: form.due_date || null,
    }
    try {
      if (isEdit) await api.put(`/tasks/${taskId}`, data)
      else await api.post(`/projects/${projectId}/tasks`, data)
      const message = isEdit ? 'Tarea actualizada.' : 'Tarea creada.'
      if (drawer) drawer.close(message)
      else navigate(backTo, { state: { message } })
    } catch (err) {
      setServerError(getErrorMessage(err))
      setSaving(false)
    }
  }

  if (!project && serverError) return <><Link to={backTo} className="back">Volver al proyecto</Link><ErrorMessage text={serverError} /></>
  if (!project) return <Loading text="Cargando…" />

  return (
    <>
      <FormHeader
        title={isEdit ? 'Editar tarea' : 'Nueva tarea'}
        meta={dates ? `Creada el ${formatDate(dates.created_at)} · Última modificación el ${formatDate(dates.updated_at)}` : `Proyecto: ${project.name}`}
        back={backTo}
        backText={`Volver a ${project.name}`}
      />

      <form className="panel form" onSubmit={handleSubmit} noValidate>
        {serverError && <ErrorMessage text={serverError} />}

        <div className="field">
          <label htmlFor="title">Título</label>
          <input id="title" name="title" value={form.title} onChange={handleChange} aria-invalid={Boolean(errors.title)} aria-describedby="title-error" />
          {errors.title && <p id="title-error" className="field-error">{errors.title}</p>}
        </div>

        <div className="field">
          <label htmlFor="description">Descripción <span className="optional">(opcional)</span></label>
          <textarea id="description" name="description" rows="3" value={form.description} onChange={handleChange} />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="assignee_id">Responsable</label>
            <select id="assignee_id" name="assignee_id" value={form.assignee_id} onChange={handleChange} aria-invalid={Boolean(errors.assignee_id)} aria-describedby="assignee-hint">
              <option value="">Elige un integrante</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            {errors.assignee_id
              ? <p id="assignee-hint" className="field-error">{errors.assignee_id}</p>
              : <p id="assignee-hint" className="hint">Solo integrantes del proyecto. Agrégalos desde el detalle del proyecto.</p>}
          </div>
          <div className="field">
            <label htmlFor="due_date">Fecha límite <span className="optional">(opcional)</span></label>
            <input id="due_date" name="due_date" type="date" min={project.start_date} max={project.end_date} value={form.due_date} onChange={handleChange} aria-invalid={Boolean(errors.due_date)} aria-describedby="due-error" />
            {errors.due_date && <p id="due-error" className="field-error">{errors.due_date}</p>}
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="status">Estado</label>
            <select id="status" name="status" value={form.status} onChange={handleChange}>
              {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="progress">Avance (%)</label>
            <input id="progress" name="progress" type="number" inputMode="numeric" min="0" max="100" step="5" value={form.progress} onChange={handleChange} disabled={form.status === 'Finalizada'} aria-invalid={Boolean(errors.progress)} aria-describedby="progress-error" />
            {errors.progress && <p id="progress-error" className="field-error">{errors.progress}</p>}
          </div>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear tarea'}
          </button>
          <CancelButton to={backTo} />
        </div>
      </form>
    </>
  )
}
