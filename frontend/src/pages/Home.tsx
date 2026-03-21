import { Link } from 'react-router-dom'

export function Home() {
  const menuItems = [
    { path: '/hotels', title: '酒店管理', desc: '管理酒店、房型及季节性价格', icon: '🏨' },
    { path: '/routes', title: '旅游路线', desc: '创建和管理旅游路线及途径点', icon: '🗺️' },
    { path: '/coordinators', title: '计调人员', desc: '管理计调人员信息', icon: '👥' },
    { path: '/tour-groups', title: '旅行团', desc: '管理旅行团及房间需求', icon: '🚌' },
    { path: '/room-schedule', title: '房间调度', desc: '日历视图查看房间预订情况', icon: '📅' },
    { path: '/booking-stats', title: '订房统计', desc: '按酒店/团队/路线统计预订数据', icon: '📊' },
  ]

  return (
    <div className="space-y-6">
      <div className="hero bg-base-200 rounded-box">
        <div className="hero-content text-center py-12">
          <div className="max-w-md">
            <h1 className="text-3xl md:text-5xl font-bold">RouteLink</h1>
            <p className="py-4 md:py-6 text-base md:text-lg">
              行程链管理系统 - 将酒店、单价、路线紧密连接
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {menuItems.map((item) => (
          <Link key={item.path} to={item.path} className="card bg-base-200 hover:bg-base-300 transition-colors">
            <div className="card-body">
              <div className="text-4xl mb-2">{item.icon}</div>
              <h2 className="card-title">{item.title}</h2>
              <p className="text-base-content/70">{item.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
