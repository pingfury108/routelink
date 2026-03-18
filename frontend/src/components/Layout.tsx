import { Link } from 'react-router-dom'

interface LayoutProps {
  children: React.ReactNode
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-base-100">
      {/* Navbar */}
      <nav className="navbar bg-base-200 shadow-lg">
        <div className="navbar-start">
          <Link to="/" className="btn btn-ghost text-xl">
            RouteLink
          </Link>
        </div>
        <div className="navbar-center hidden lg:flex">
          <ul className="menu menu-horizontal px-1">
            <li><Link to="/">首页</Link></li>
            {/* TODO: 添加更多导航链接 */}
          </ul>
        </div>
        <div className="navbar-end">
          {/* TODO: 添加用户操作 */}
        </div>
      </nav>

      {/* Main Content */}
      <main className="container mx-auto p-4">
        {children}
      </main>
    </div>
  )
}
