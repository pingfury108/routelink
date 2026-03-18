import { useState, useEffect } from 'react'
import { routesApi, type Route, type Waypoint } from '../api'

export function RoutesPage() {
  const [routes, setRoutes] = useState<Route[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showDetail, setShowDetail] = useState<Route | null>(null)

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    waypoints: [{ city: '', day_num: 1, nights: 1, sort_order: 0 }] as Waypoint[],
  })

  useEffect(() => {
    loadRoutes()
  }, [])

  const loadRoutes = async () => {
    setLoading(true)
    try {
      const res = await routesApi.list({ page_size: 100 })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRoutes((res as any).data || [])
    } catch (err) {
      console.error('Failed to load routes:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await routesApi.create(formData)
      setShowModal(false)
      setFormData({
        name: '',
        description: '',
        waypoints: [{ city: '', day_num: 1, nights: 1, sort_order: 0 }],
      })
      loadRoutes()
    } catch (err) {
      alert('保存失败')
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除该路线？')) return
    try {
      await routesApi.delete(id)
      loadRoutes()
    } catch (err) {
      alert('删除失败')
    }
  }

  const addWaypoint = () => {
    const lastWp = formData.waypoints[formData.waypoints.length - 1]
    setFormData({
      ...formData,
      waypoints: [
        ...formData.waypoints,
        {
          city: '',
          day_num: (lastWp?.day_num || 0) + (lastWp?.nights || 0),
          nights: 1,
          sort_order: formData.waypoints.length,
        },
      ],
    })
  }

  const updateWaypoint = (index: number, field: keyof Waypoint, value: string | number) => {
    const newWaypoints = [...formData.waypoints]
    newWaypoints[index] = { ...newWaypoints[index], [field]: value }
    setFormData({ ...formData, waypoints: newWaypoints })
  }

  const removeWaypoint = (index: number) => {
    if (formData.waypoints.length <= 1) return
    const newWaypoints = formData.waypoints.filter((_, i) => i !== index)
    setFormData({ ...formData, waypoints: newWaypoints })
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">旅游路线</h1>
        <button
          className="btn btn-primary"
          onClick={() => {
            setFormData({
              name: '',
              description: '',
              waypoints: [{ city: '', day_num: 1, nights: 1, sort_order: 0 }],
            })
            setShowModal(true)
          }}
        >
          添加路线
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table table-zebra">
            <thead>
              <tr>
                <th>路线名称</th>
                <th>描述</th>
                <th>天数</th>
                <th>途径城市</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {routes.map((route) => (
                <tr key={route.id}>
                  <td className="font-medium">{route.name}</td>
                  <td className="max-w-xs truncate">{route.description || '-'}</td>
                  <td>{route.total_days}天</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {route.waypoints?.slice(0, 3).map((wp, i) => (
                        <span key={i} className="badge badge-sm badge-ghost">{wp.city}</span>
                      ))}
                      {(route.waypoints?.length || 0) > 3 && (
                        <span className="badge badge-sm badge-ghost">+{route.waypoints!.length - 3}</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${route.status === 'active' ? 'badge-success' : 'badge-ghost'}`}>
                      {route.status === 'active' ? '启用' : '停用'}
                    </span>
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button
                        className="btn btn-xs btn-ghost"
                        onClick={() => setShowDetail(route)}
                      >
                        详情
                      </button>
                      <button
                        className="btn btn-xs btn-error btn-ghost"
                        onClick={() => handleDelete(route.id)}
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 创建模态框 */}
      {showModal && (
        <div className="modal modal-open">
          <div className="modal-box max-w-2xl">
            <h3 className="font-bold text-lg">添加路线</h3>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="form-control">
                <label className="label"><span className="label-text">路线名称 *</span></label>
                <input
                  type="text"
                  className="input input-bordered"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-control">
                <label className="label"><span className="label-text">描述</span></label>
                <textarea
                  className="textarea textarea-bordered"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="divider">途径点</div>

              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>城市</th>
                      <th>第几天</th>
                      <th>住几晚</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {formData.waypoints.map((wp, index) => (
                      <tr key={index}>
                        <td>
                          <input
                            type="text"
                            className="input input-bordered input-sm w-full"
                            value={wp.city}
                            onChange={(e) => updateWaypoint(index, 'city', e.target.value)}
                            placeholder="城市名"
                            required
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input input-bordered input-sm w-20"
                            value={wp.day_num}
                            onChange={(e) => updateWaypoint(index, 'day_num', parseInt(e.target.value) || 1)}
                            min={1}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input input-bordered input-sm w-20"
                            value={wp.nights}
                            onChange={(e) => updateWaypoint(index, 'nights', parseInt(e.target.value) || 1)}
                            min={1}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-error btn-sm"
                            onClick={() => removeWaypoint(index)}
                            disabled={formData.waypoints.length <= 1}
                          >
                            删除
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button type="button" className="btn btn-outline btn-sm" onClick={addWaypoint}>
                + 添加途径点
              </button>

              <div className="modal-action">
                <button type="button" className="btn" onClick={() => setShowModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">保存</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowModal(false)}></div>
        </div>
      )}

      {/* 详情模态框 */}
      {showDetail && (
        <div className="modal modal-open">
          <div className="modal-box max-w-2xl">
            <h3 className="font-bold text-lg">{showDetail.name}</h3>
            <p className="text-sm text-base-content/70 mt-2">{showDetail.description}</p>
            <div className="divider">行程</div>
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>顺序</th>
                    <th>城市</th>
                    <th>第几天到达</th>
                    <th>停留晚数</th>
                  </tr>
                </thead>
                <tbody>
                  {showDetail.waypoints?.map((wp, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td className="font-medium">{wp.city}</td>
                      <td>第{wp.day_num}天</td>
                      <td>{wp.nights}晚</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-action">
              <button className="btn" onClick={() => setShowDetail(null)}>关闭</button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setShowDetail(null)}></div>
        </div>
      )}
    </div>
  )
}
