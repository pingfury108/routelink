import { useState } from 'react'
import { Link } from 'react-router-dom'
import { tourGroupsApi, routesApi, coordinatorsApi, type TourGroup, type Route, type Coordinator } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { AIBatchModal } from '../components/AIBatchModal'

type BatchTourGroupItem = { group_code: string; route_name?: string; coordinator_name?: string; start_date?: string; people_count?: number; driver_name?: string; driver_phone?: string; guide_name?: string; guide_phone?: string; remark?: string }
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
  const [showAIBatchModal, setShowAIBatchModal] = useState(false)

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
      const res = await coordinatorsApi.list()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setCoordinators((res as any).data || [])
    } catch (err) {
      console.error('Failed to load coordinators:', err)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await tourGroupsApi.create(formData)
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

  // 获取选中的路线信息
  const selectedRoute = routes.find(r => r.id === formData.route_id)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="text-2xl font-bold">旅行团</h1>
        <div className="dropdown dropdown-end w-full sm:w-auto">
          <button tabIndex={0} className="btn btn-primary w-full sm:w-auto">
            添加团 <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>
          <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box shadow z-10 w-36 p-1 mt-1">
            <li><button onClick={() => { setFormData({ group_code: '', route_id: 0, coordinator_id: 0, start_date: '', driver_name: '', driver_phone: '', guide_name: '', guide_phone: '', people_count: 0, remark: '' }); setShowModal(true) }}>手动添加</button></li>
            <li><button onClick={() => setShowAIBatchModal(true)}>AI 批量添加</button></li>
          </ul>
        </div>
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

      {showAIBatchModal && (
        <AIBatchModal<BatchTourGroupItem>
          title="AI 批量添加旅行团"
          formType="tour_group_batch"
          placeholder={'例如：\nA团，华东5日，张三计调，3月25日出发，28人，导游李四138xxxx\nB团，云南7日，王五计调，4月1日出发，32人'}
          parseItems={(values) => (Array.isArray(values.tour_groups) ? values.tour_groups as BatchTourGroupItem[] : [])}
          renderPreviewItem={(item, onDelete) => (
            <div className="bg-base-200 rounded-lg p-3 flex justify-between items-start gap-2">
              <div className="space-y-1 flex-1 min-w-0">
                <div className="font-medium">{item.group_code} <span className="text-base-content/60 font-normal text-sm">{item.start_date ? `· ${item.start_date}` : ''}</span></div>
                <div className="text-xs text-base-content/70">{[item.route_name, item.coordinator_name, item.people_count ? `${item.people_count}人` : ''].filter(Boolean).join(' · ')}</div>
              </div>
              <button className="btn btn-xs btn-ghost btn-error shrink-0" onClick={onDelete}>删除</button>
            </div>
          )}
          onCreateOne={async (item) => {
            const routeId = routes.find((r) => r.name === item.route_name)?.id || 0
            const coordinatorId = coordinators.find((c) => c.name === item.coordinator_name)?.id || 0
            if (!routeId) throw new Error(`路线"${item.route_name}"未找到`)
            await tourGroupsApi.create({
              group_code: item.group_code,
              route_id: routeId,
              coordinator_id: coordinatorId,
              start_date: item.start_date || '',
              people_count: item.people_count || 0,
              driver_name: item.driver_name || '',
              driver_phone: item.driver_phone || '',
              guide_name: item.guide_name || '',
              guide_phone: item.guide_phone || '',
              remark: item.remark || '',
            })
          }}
          onDone={loadGroups}
          onClose={() => setShowAIBatchModal(false)}
        />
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
