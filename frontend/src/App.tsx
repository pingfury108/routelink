import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'
import { Hotels } from './pages/Hotels'
import { RoutesPage } from './pages/Routes'
import { Coordinators } from './pages/Coordinators'
import { TourGroups } from './pages/TourGroups'
import { TourGroupDetail } from './pages/TourGroupDetail'
import { RoomSchedule } from './pages/RoomSchedule'
import { Login } from './pages/Login'
import { ProtectedRoute } from './components/ProtectedRoute'

function App() {
  return (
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
      </Route>
    </Routes>
  )
}

export default App
