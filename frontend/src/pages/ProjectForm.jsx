import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api, { getErrorMessage } from '../api'
import { CancelButton, FormHeader, useDrawer } from '../components/Drawer.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'

const emptyForm = { name: '', description: '', start_date: '', end_date: '', status: 'Activo' }

function validate(form) {
  const errors = {}
  if (form.name.trim().length < 3) errors.name = 'El nombre debe tener al menos 3 caracteres.'
  if (!form.description.trim()) errors.description = 'La descripción es obligatoria.'
  if (!form.start_date) errors.start_date = 'Elige la fecha de inicio.'
  if (!form.end_date) errors.end_date = 'Elige la fecha de finalización.'
  if (form.start_date && form.end_date && form.end_date < form.start_date) {
    errors.end_date = 'La fecha de finalización no puede ser anterior a la de inicio.'
  }
  return errors
}

export default function ProjectForm() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const drawer = useDrawer()
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isEdit) return
    api.get(`/projects/${id}`)
      .then((res) => {
        const { name, description, start_date, end_date, status } = res.data
        setForm({ name, description, start_date, end_date, status })
      })
      .catch((err) => setServerError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [id, isEdit])

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const newErrors = validate(form)
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSaving(true)
    setServerError('')
    try {
      const data = { ...form, name: form.name.trim(), description: form.description.trim() }
      if (isEdit) {
        await api.put(`/projects/${id}`, data)
        if (drawer) drawer.close('Proyecto actualizado.')
        else navigate(`/proyectos/${id}`, { state: { message: 'Proyecto actualizado.' } })
      } else {
        delete data.status
        const res = await api.post('/projects', data)
        // Un proyecto nuevo se abre en su detalle para agregarle integrantes y tareas
        if (drawer) drawer.close('Proyecto creado.', `/proyectos/${res.data.id}`)
        else navigate(`/proyectos/${res.data.id}`, { state: { message: 'Proyecto creado.' } })
      }
    } catch (err) {
      setServerError(getErrorMessage(err))
      setSaving(false)
    }
  }

  if (loading) return <Loading text="Cargando proyecto…" />

  return (
    <>
      <FormHeader title={isEdit ? 'Editar proyecto' : 'Nuevo proyecto'} back={isEdit ? `/proyectos/${id}` : '/proyectos'} />

      <form className="panel form" onSubmit={handleSubmit} noValidate>
        {serverError && <ErrorMessage text={serverError} />}

        <div className="field">
          <label htmlFor="name">Nombre</label>
          <input id="name" name="name" value={form.name} onChange={handleChange} aria-invalid={Boolean(errors.name)} aria-describedby="name-error" />
          {errors.name && <p id="name-error" className="field-error">{errors.name}</p>}
        </div>

        <div className="field">
          <label htmlFor="description">Descripción</label>
          <textarea id="description" name="description" rows="4" value={form.description} onChange={handleChange} aria-invalid={Boolean(errors.description)} aria-describedby="description-error" />
          {errors.description && <p id="description-error" className="field-error">{errors.description}</p>}
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="start_date">Fecha de inicio</label>
            <input id="start_date" name="start_date" type="date" value={form.start_date} onChange={handleChange} aria-invalid={Boolean(errors.start_date)} aria-describedby="start-error" />
            {errors.start_date && <p id="start-error" className="field-error">{errors.start_date}</p>}
          </div>
          <div className="field">
            <label htmlFor="end_date">Fecha de finalización</label>
            <input id="end_date" name="end_date" type="date" min={form.start_date || undefined} value={form.end_date} onChange={handleChange} aria-invalid={Boolean(errors.end_date)} aria-describedby="end-error" />
            {errors.end_date && <p id="end-error" className="field-error">{errors.end_date}</p>}
          </div>
        </div>

        {isEdit && (
          <div className="field">
            <label htmlFor="status">Estado</label>
            <select id="status" name="status" value={form.status} onChange={handleChange}>
              <option value="Activo">Activo</option>
              <option value="Finalizado">Finalizado</option>
            </select>
          </div>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear proyecto'}
          </button>
          <CancelButton to={isEdit ? `/proyectos/${id}` : '/proyectos'} />
        </div>
      </form>
    </>
  )
}
