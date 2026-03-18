import { Link, Outlet, useNavigate } from 'react-router-dom'

export function Layout() {
  const navigate = useNavigate()

  const handleLogout = () => {
    localStorage.removeItem('admin-key')
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-base-100">
      <nav className="navbar bg-base-200 shadow-lg">
        <div className="navbar-start">
          <Link to="/" className="btn btn-ghost text-xl font-bold">
            RouteLink
          </Link>
        </div>

        <div className="navbar-center hidden lg:flex">
          <ul className="menu menu-horizontal px-1">
            <li><Link to="/">首页</Link></li>
            <li><Link to="/hotels">酒店</Link></li>
            <li><Link to="/routes">路线</Link></li>
            <li><Link to="/coordinators">计调</Link></li>
            <li><Link to="/tour-groups">旅行团</Link></li>
            <li><Link to="/room-schedule">房间调度</Link></li>
          </ul>
        </div>

        <div className="navbar-end">
          <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
            退出
          </button>
        </div>
      </nav>

      <main className="container mx-auto p-4">
        <Outlet />
      </main>
    </div>
  )
}
