import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'
import { Hotels } from './pages/Hotels'
import { RoutesPage } from './pages/Routes'
import { Coordinators } from './pages/Coordinators'
import { TourGroups } from './pages/TourGroups'
import { TourGroupDetail } from './pages/TourGroupDetail'
import { RoomSchedule } from './pages/RoomSchedule'
import { BookingStats } from './pages/BookingStats'
import { Login } from './pages/Login'
import { ProtectedRoute } from './components/ProtectedRoute'
import { ToastProvider } from './components/Toast'
import { ConfirmProvider } from './components/ConfirmDialog'

function App() {
  return (
    <ToastProvider>
    <ConfirmProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      }>
        <Route index element={<Home />} />
        <Route path="hotels" element={<Hotels />} />
        <Route path="routes" element={<RoutesPage />} />
        <Route path="coordinators" element={<Coordinators />} />
        <Route path="tour-groups" element={<TourGroups />} />
        <Route path="tour-groups/:id" element={<TourGroupDetail />} />
        <Route path="room-schedule" element={<RoomSchedule />} />
        <Route path="booking-stats" element={<BookingStats />} />
      </Route>
    </Routes>
    </ConfirmProvider>
    </ToastProvider>
  )
}

export default App
