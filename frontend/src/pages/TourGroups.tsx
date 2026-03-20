import { useState } from 'react'
import { Link } from 'react-router-dom'
import { tourGroupsApi, routesApi, coordinatorsApi, type TourGroup, type Route, type Coordinator } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/ConfirmDialog'
import { AIFormAssist } from '../components/AIFormAssist'

export function TourGroups() {
  const { toast } = useToast()
  const { confirm } = useConfirm()
  const [groups, setGroups] = useState<TourGroup[]>([])
  const [routes, setRoutes] = useState<Route[]>([])
  const [coordinators, setCoordinators] = useState<Coordinator[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)

  const [formData, setFormData] = useState({
    group_code: '',
    route_id: 0,
    coordinator_id: 0,
    start_date: '',
    driver_name: '',
    driver_phone: '',
    guide_name: '',
    guide_phone: '',
    people_count: 0,
    remark: '',
  })

  useStrictSafeEffect(() => {
    loadGroups()
    loadRoutes()
    loadCoordinators()
  }, [])

  const loadGroups = async () => {
    setLoading(true)
    try {
      const res = await tourGroupsApi.list({ page_size: 100 })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setGroups((res as any).data || [])
    } catch (err) {
      console.error('Failed to load groups:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadRoutes = async () => {
    try {
      const res = await routesApi.list({ status: 'active' })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRoutes((res as any).data || [])
    } catch (err) {
      console.error('Failed to load routes:', err)
    }
  }

  const loadCoordinators = async () => {
    try {
      const res = await coordinatorsApi.list('active')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setCoordinators((res as any).data || [])
    } catch (err) {
      console.error('Failed to load coordinators:', err)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await tourGroupsApi.create({
        ...formData,
        status: 'planned',
      })
      setShowModal(false)
      setFormData({
        group_code: '',
        route_id: 0,
        coordinator_id: 0,
        start_date: '',
        driver_name: '',
        driver_phone: '',
        guide_name: '',
        guide_phone: '',
        people_count: 0,
        remark: '',
      })
      loadGroups()
    } catch (err) {
      toast('保存失败', 'error')
    }
  }

  const handleDelete = async (id: number) => {
    if (!await confirm({ message: '确定删除该团？', danger: true })) return
    try {
      await tourGroupsApi.delete(id)
      loadGroups()
    } catch (err) {
      toast('删除失败', 'error')
    }
  }

  const applyGroupAIForm = (values: Record<string, unknown>) => {
    setFormData((prev) => ({
      ...prev,
      ...(typeof values.group_code === 'string' ? { group_code: values.group_code } : {}),
      ...(typeof values.route_id === 'number' ? { route_id: values.route_id } : {}),
      ...(typeof values.coordinator_id === 'number' ? { coordinator_id: values.coordinator_id } : {}),
      ...(typeof values.start_date === 'string' ? { start_date: values.start_date } : {}),
      ...(typeof values.driver_name === 'string' ? { driver_name: values.driver_name } : {}),
      ...(typeof values.driver_phone === 'string' ? { driver_phone: values.driver_phone } : {}),
      ...(typeof values.guide_name === 'string' ? { guide_name: values.guide_name } : {}),
      ...(typeof values.guide_phone === 'string' ? { guide_phone: values.guide_phone } : {}),
      ...(typeof values.people_count === 'number' ? { people_count: values.people_count } : {}),
      ...(typeof values.remark === 'string' ? { remark: values.remark } : {}),
    }))
  }

  const getStatusBadge = (status: string) => {
    const map: Record<string, string> = {
      planned: 'badge-ghost',
      confirmed: 'badge-primary',
      ongoing: 'badge-accent',
      completed: 'badge-success',
      cancelled: 'badge-error',
    }
    const label: Record<string, string> = {
      planned: '计划中',
      confirmed: '已确认',
      ongoing: '进行中',
      completed: '已完成',
      cancelled: '已取消',
    }
    return <span className={`badge whitespace-nowrap ${map[status] || 'badge-ghost'}`}>{label[status] || status}</span>
  }

  // 获取选中的路线信息
  const selectedRoute = routes.find(r => r.id === formData.route_id)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="text-2xl font-bold">旅行团</h1>
        <button
          className="btn btn-primary w-full sm:w-auto"
          onClick={() => {
            setFormData({
              group_code: '',
              route_id: 0,
              coordinator_id: 0,
              start_date: '',
              driver_name: '',
              driver_phone: '',
              guide_name: '',
              guide_phone: '',
              people_count: 0,
              remark: '',
            })
            setShowModal(true)
          }}
        >
          添加团
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table table-zebra">
            <thead>
              <tr>
                <th>团号</th>
                <th>路线</th>
                <th>计调</th>
                <th>出发日期</th>
                <th>人数</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td className="font-medium">{g.group_code}</td>
                  <td>{g.route?.name || '-'}</td>
                  <td>{g.coordinator?.name || '-'}</td>
                  <td>{g.start_date}</td>
                  <td>{g.people_count}</td>
                  <td>{getStatusBadge(g.status)}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/tour-groups/${g.id}`} className="btn btn-xs btn-ghost">
                        详情
                      </Link>
                      <button className="btn btn-xs btn-error btn-ghost" onClick={() => handleDelete(g.id)}>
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

      {showModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">添加旅行团</h3>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <AIFormAssist
                formType="tour_group_create"
                options={{
                  routes: routes.map((r) => ({ id: r.id, name: r.name })),
                  coordinators: coordinators.map((c) => ({ id: c.id, name: c.name })),
                }}
                onApply={applyGroupAIForm}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">团号 *</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.group_code}
                    onChange={(e) => setFormData({ ...formData, group_code: e.target.value })}
                    required
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">出发日期 *</span></label>
                  <input
                    type="date"
                    className="input input-bordered"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">路线 *</span></label>
                  <select
                    className="select select-bordered"
                    value={formData.route_id}
                    onChange={(e) => setFormData({ ...formData, route_id: parseInt(e.target.value) })}
                    required
                  >
                    <option value="">请选择路线</option>
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>{r.name} ({r.total_days}天)</option>
                    ))}
                  </select>
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">计调 *</span></label>
                  <select
                    className="select select-bordered"
                    value={formData.coordinator_id}
                    onChange={(e) => setFormData({ ...formData, coordinator_id: parseInt(e.target.value) })}
                    required
                  >
                    <option value="">请选择计调</option>
                    {coordinators.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 显示路线详情预览 */}
              {selectedRoute && (
                <div className="bg-base-200 p-3 rounded-lg text-sm">
                  <p className="font-medium">{selectedRoute.name}</p>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {selectedRoute.waypoints?.map((wp, i) => (
                      <span key={i} className="badge badge-sm badge-ghost">
                        {wp.city}({wp.nights}晚)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">司机</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.driver_name}
                    onChange={(e) => setFormData({ ...formData, driver_name: e.target.value })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">司机电话</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.driver_phone}
                    onChange={(e) => setFormData({ ...formData, driver_phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">导游</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.guide_name}
                    onChange={(e) => setFormData({ ...formData, guide_name: e.target.value })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">导游电话</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.guide_phone}
                    onChange={(e) => setFormData({ ...formData, guide_phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-control">
                <label className="label"><span className="label-text">人数</span></label>
                <input
                  type="number"
                  className="input input-bordered"
                  value={formData.people_count}
                  onChange={(e) => setFormData({ ...formData, people_count: parseInt(e.target.value) || 0 })}
                />
              </div>

              <div className="form-control">
                <label className="label"><span className="label-text">备注</span></label>
                <textarea
                  className="textarea textarea-bordered"
                  value={formData.remark}
                  onChange={(e) => setFormData({ ...formData, remark: e.target.value })}
                />
              </div>

              <div className="modal-action">
                <button type="button" className="btn" onClick={() => setShowModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">保存</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowModal(false)}></div>
        </div>
      )}
    </div>
  )
}
