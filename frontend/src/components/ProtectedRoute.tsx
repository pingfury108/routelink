import { Navigate } from 'react-router-dom'

interface ProtectedRouteProps {
  children: React.ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const adminKey = localStorage.getItem('admin-key')

  if (!adminKey) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}
