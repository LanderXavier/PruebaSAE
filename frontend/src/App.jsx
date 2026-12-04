import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Projects from './pages/Projects.jsx'
import ProjectForm from './pages/ProjectForm.jsx'
import ProjectDetail from './pages/ProjectDetail.jsx'
import Users from './pages/Users.jsx'
import Dashboard from './pages/Dashboard.jsx'
import TaskForm from './pages/TaskForm.jsx'
import UserForm from './pages/UserForm.jsx'

function PrivateRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <p className="page-loading" role="status">Cargando…</p>
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path="/" element={<Navigate to="/panel" replace />} />
        <Route path="/panel" element={<Dashboard />} />
        <Route path="/proyectos" element={<Projects />} />
        <Route path="/proyectos/nuevo" element={<ProjectForm />} />
        <Route path="/proyectos/:id" element={<ProjectDetail />} />
        <Route path="/proyectos/:id/editar" element={<ProjectForm />} />
        <Route path="/proyectos/:id/tareas/nueva" element={<TaskForm />} />
        <Route path="/proyectos/:id/tareas/:taskId/editar" element={<TaskForm />} />
        <Route path="/usuarios" element={<Users />} />
        <Route path="/usuarios/nuevo" element={<UserForm />} />
        <Route path="/usuarios/:id/editar" element={<UserForm />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
