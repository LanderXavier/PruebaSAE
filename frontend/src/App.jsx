import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Drawer from './components/Drawer.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Projects from './pages/Projects.jsx'
import ProjectForm from './pages/ProjectForm.jsx'
import ProjectDetail from './pages/ProjectDetail.jsx'
import Users from './pages/Users.jsx'
import UserForm from './pages/UserForm.jsx'
import Dashboard from './pages/Dashboard.jsx'
import TaskForm from './pages/TaskForm.jsx'

function PrivateRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <p className="page-loading" role="status">Cargando…</p>
  return user ? children : <Navigate to="/login" replace />
}

const FORMS = [
  ['/proyectos/nuevo', ProjectForm],
  ['/proyectos/:id/editar', ProjectForm],
  ['/proyectos/:id/tareas/nueva', TaskForm],
  ['/proyectos/:id/tareas/:taskId/editar', TaskForm],
  ['/usuarios/nuevo', UserForm],
  ['/usuarios/:id/editar', UserForm],
]

export default function App() {
  const location = useLocation()
  // Si el formulario se abrió desde otra página, esa página queda de fondo y el formulario va en el panel lateral.
  // Abierto directo (enlace pegado o recarga sin fondo), el formulario se muestra como página completa.
  const background = location.state?.background
  const page = background || location

  return (
    <>
      {/* La key recarga la página de fondo al guardar (nueva navegación), pero no al abrir el panel */}
      <Routes location={page} key={page.key}>
        <Route path="/login" element={<Login />} />
        <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route path="/" element={<Navigate to="/panel" replace />} />
          <Route path="/panel" element={<Dashboard />} />
          <Route path="/proyectos" element={<Projects />} />
          <Route path="/proyectos/:id" element={<ProjectDetail />} />
          <Route path="/usuarios" element={<Users />} />
          {FORMS.map(([path, Form]) => <Route key={path} path={path} element={<Form />} />)}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {background && (
        <Routes>
          {FORMS.map(([path, Form]) => (
            <Route key={path} path={path} element={<PrivateRoute><Drawer><Form /></Drawer></PrivateRoute>} />
          ))}
        </Routes>
      )}
    </>
  )
}
