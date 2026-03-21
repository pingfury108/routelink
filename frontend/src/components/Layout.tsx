import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'

export function Layout() {
  const navigate = useNavigate()
  const navItems = [
    { to: '/', label: '首页' },
    { to: '/hotels', label: '酒店' },
    { to: '/routes', label: '路线' },
    { to: '/coordinators', label: '计调' },
    { to: '/tour-groups', label: '旅行团' },
    { to: '/room-schedule', label: '房间调度' },
    { to: '/booking-stats', label: '订房统计' },
  ]

  const handleLogout = () => {
    localStorage.removeItem('admin-key')
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-base-100">
      <nav className="navbar bg-base-200 shadow-lg">
        <div className="navbar-start">
          <div className="dropdown lg:hidden">
            <div tabIndex={0} role="button" className="btn btn-ghost btn-circle">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </div>
            <ul
              tabIndex={0}
              className="menu menu-sm dropdown-content mt-3 z-[60] p-2 shadow bg-base-100 rounded-box w-52"
            >
              {navItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) => (isActive ? 'active' : '')}
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
          <Link to="/" className="btn btn-ghost text-xl font-bold">
            RouteLink
          </Link>
        </div>

        <div className="navbar-center hidden lg:flex">
          <ul className="menu menu-horizontal px-1">
            {navItems.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) => (isActive ? 'active' : '')}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div className="navbar-end">
          <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
            退出
          </button>
        </div>
      </nav>

      <main className="container mx-auto p-3 sm:p-4">
        <Outlet />
      </main>
    </div>
  )
}
