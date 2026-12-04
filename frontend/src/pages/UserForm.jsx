import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import api, { getErrorMessage } from '../api'
import { useAuth } from '../auth.jsx'
import { CancelButton, FormHeader, useDrawer } from '../components/Drawer.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'

const emptyForm = { username: '', full_name: '', email: '', password: '', role: 'usuario', is_active: true }

function validate(form, isEdit) {
  const errors = {}
  if (!isEdit && !/^[a-zA-Z0-9_.]{3,50}$/.test(form.username)) {
    errors.username = 'Entre 3 y 50 caracteres: letras, números, punto o guion bajo.'
  }
  if (form.full_name.trim().length < 3) errors.full_name = 'Escribe el nombre completo.'
  if (!/^\S+@\S+\.\S+$/.test(form.email)) errors.email = 'Escribe un correo válido.'
  // Al editar, la contraseña vacía significa "no cambiarla"
  if ((!isEdit || form.password) && form.password.length < 8) {
    errors.password = 'La contraseña debe tener al menos 8 caracteres.'
  }
  return errors
}

export default function UserForm() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const { user: me } = useAuth()
  const isAdmin = me.role === 'admin'
  const navigate = useNavigate()
  const drawer = useDrawer()
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isEdit) return
    api.get(`/users/${id}`)
      .then((res) => setForm({ ...res.data, password: '' }))
      .catch((err) => setServerError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [id, isEdit])

  function handleChange(e) {
    const { name, value, type, checked } = e.target
    setForm({ ...form, [name]: type === 'checkbox' ? checked : value })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const newErrors = validate(form, isEdit)
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSaving(true)
    setServerError('')
    try {
      if (isEdit) {
        const data = { full_name: form.full_name.trim(), email: form.email.trim() }
        if (form.password) data.password = form.password
        if (isAdmin) {
          data.role = form.role
          data.is_active = form.is_active
        }
        await api.put(`/users/${id}`, data)
        if (drawer) drawer.close('Usuario actualizado.')
        else navigate('/usuarios', { state: { message: 'Usuario actualizado.' } })
      } else {
        const { username, full_name, email, password, role } = form
        await api.post('/users', { username: username.trim(), full_name: full_name.trim(), email: email.trim(), password, role })
        if (drawer) drawer.close('Usuario registrado.')
        else navigate('/usuarios', { state: { message: 'Usuario registrado.' } })
      }
    } catch (err) {
      setServerError(getErrorMessage(err))
      setSaving(false)
    }
  }

  // Solo un admin registra usuarios; un usuario normal solo edita su propia cuenta
  if (!isAdmin && (!isEdit || String(me.id) !== id)) return <Navigate to="/usuarios" replace />
  if (loading) return <Loading text="Cargando usuario…" />

  return (
    <>
      <FormHeader title={isEdit ? 'Editar usuario' : 'Registrar usuario'} back="/usuarios" backText="Volver a usuarios" />

      <form className="panel form" onSubmit={handleSubmit} noValidate>
        {serverError && <ErrorMessage text={serverError} />}

        <div className="field">
          <label htmlFor="username">Usuario</label>
          <input id="username" name="username" value={form.username} onChange={handleChange} disabled={isEdit} autoComplete="off" aria-invalid={Boolean(errors.username)} aria-describedby="username-error" />
          {errors.username && <p id="username-error" className="field-error">{errors.username}</p>}
        </div>

        <div className="field">
          <label htmlFor="full_name">Nombre completo</label>
          <input id="full_name" name="full_name" value={form.full_name} onChange={handleChange} aria-invalid={Boolean(errors.full_name)} aria-describedby="full-name-error" />
          {errors.full_name && <p id="full-name-error" className="field-error">{errors.full_name}</p>}
        </div>

        <div className="field">
          <label htmlFor="email">Correo</label>
          <input id="email" name="email" type="email" value={form.email} onChange={handleChange} aria-invalid={Boolean(errors.email)} aria-describedby="email-error" />
          {errors.email && <p id="email-error" className="field-error">{errors.email}</p>}
        </div>

        <div className="field">
          <label htmlFor="password">{isEdit ? 'Nueva contraseña (déjala vacía para no cambiarla)' : 'Contraseña'}</label>
          <input id="password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={handleChange} aria-invalid={Boolean(errors.password)} aria-describedby="password-error" />
          {errors.password && <p id="password-error" className="field-error">{errors.password}</p>}
        </div>

        {isAdmin && (
          <div className="field-row">
            <div className="field">
              <label htmlFor="role">Rol</label>
              <select id="role" name="role" value={form.role} onChange={handleChange}>
                <option value="usuario">Usuario</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            {isEdit && (
              <div className="field field-check">
                <input id="is_active" name="is_active" type="checkbox" checked={form.is_active} onChange={handleChange} />
                <label htmlFor="is_active">Usuario activo</label>
              </div>
            )}
          </div>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Registrar usuario'}
          </button>
          <CancelButton to="/usuarios" />
        </div>
      </form>
    </>
  )
}
