import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import api, { formatDate, getErrorMessage } from '../api'
import { ErrorMessage, Loading } from '../components/Status.jsx'

export default function ProjectDetail() {
  const { id } = useParams()
  const location = useLocation()
  const [project, setProject] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    api.get(`/projects/${id}`)
      .then((res) => setProject(res.data))
      .catch((err) => setError(getErrorMessage(err)))
  }, [id])

  async function handleDelete() {
    if (!window.confirm(`¿Borrar el proyecto "${project.name}"? No se puede deshacer.`)) return
    setDeleting(true)
    try {
      await api.delete(`/projects/${id}`)
      navigate('/proyectos', { state: { message: 'Proyecto borrado.' } })
    } catch (err) {
      setError(getErrorMessage(err))
      setDeleting(false)
    }
  }

  if (error) return <><Link to="/proyectos" className="back">Volver a proyectos</Link><ErrorMessage text={error} /></>
  if (!project) return <Loading text="Cargando proyecto…" />

  return (
    <>
      <Link to="/proyectos" className="back">Volver a proyectos</Link>
      {location.state?.message && <div className="alert alert-success" role="status">{location.state.message}</div>}
      <div className="page-header">
        <h1>{project.name}</h1>
        <div className="form-actions">
          <Link to={`/proyectos/${project.id}/editar`} className="btn btn-primary">Editar proyecto</Link>
          <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Borrando…' : 'Borrar proyecto'}
          </button>
        </div>
      </div>

      <section className="panel">
        <dl className="details">
          <div><dt>Estado</dt><dd><span className={`tag tag-${project.status.toLowerCase()}`}>{project.status}</span></dd></div>
          <div><dt>Fecha de inicio</dt><dd className="num">{formatDate(project.start_date)}</dd></div>
          <div><dt>Fecha de finalización</dt><dd className="num">{formatDate(project.end_date)}</dd></div>
          <div><dt>Última modificación</dt><dd className="num">{formatDate(project.updated_at)}</dd></div>
        </dl>
        <h2>Descripción</h2>
        <p className="description">{project.description}</p>
      </section>
    </>
  )
}
