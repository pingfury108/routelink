import { useState } from 'react'
import { routesApi, type Route, type Waypoint } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/ConfirmDialog'
import { AIBatchModal } from '../components/AIBatchModal'

type BatchRouteItem = { name: string; description?: string; waypoints?: { city: string; day_num: number; nights: number; sort_order: number }[] }
import { AIFormAssist } from '../components/AIFormAssist'

export function RoutesPage() {
  const { toast } = useToast()
  const { confirm } = useConfirm()
  const [routes, setRoutes] = useState<Route[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showAIBatchModal, setShowAIBatchModal] = useState(false)
  const [showDetail, setShowDetail] = useState<Route | null>(null)
  const [editingRoute, setEditingRoute] = useState<Route | null>(null)

  const getDefaultFormData = () => ({
    name: '',
    description: '',
    waypoints: [{ city: '', day_num: 1, nights: 1, sort_order: 0 }] as Waypoint[],
  })
  const [formData, setFormData] = useState(getDefaultFormData)

  useStrictSafeEffect(() => {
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

  const normalizeWaypoints = (waypoints: Waypoint[]): Waypoint[] =>
    waypoints.map((wp, index) => ({
      ...wp,
      sort_order: index,
    }))

  const closeEditModal = () => {
    setShowModal(false)
    setEditingRoute(null)
    setFormData(getDefaultFormData())
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const normalizedWaypoints = normalizeWaypoints(formData.waypoints)
    try {
      if (editingRoute) {
        // 更新现有路线
        await routesApi.update(editingRoute.id, {
          name: formData.name,
          description: formData.description,
        })
        await routesApi.updateWaypoints(editingRoute.id, normalizedWaypoints)
      } else {
        // 创建新路线
        await routesApi.create({
          name: formData.name,
          description: formData.description,
          waypoints: normalizedWaypoints,
        })
      }
      closeEditModal()
      loadRoutes()
    } catch (err) {
      toast(editingRoute ? '更新失败' : '保存失败', 'error')
    }
  }

  const openEditModal = async (route: Route) => {
    try {
      const latestRoute = await routesApi.get(route.id)
      if (!latestRoute) throw new Error('empty route')
      setEditingRoute(latestRoute)
      setFormData({
        name: latestRoute.name,
        description: latestRoute.description || '',
        waypoints: latestRoute.waypoints?.length
          ? latestRoute.waypoints.map((wp, i) => ({
              city: wp.city,
              day_num: wp.day_num,
              nights: wp.nights,
              sort_order: wp.sort_order ?? i,
            }))
          : [{ city: '', day_num: 1, nights: 1, sort_order: 0 }],
      })
      setShowModal(true)
    } catch (err) {
      toast('加载路线详情失败', 'error')
    }
  }

  const openDetailModal = async (route: Route) => {
    try {
      const latestRoute = await routesApi.get(route.id)
      if (!latestRoute) throw new Error('empty route')
      setShowDetail(latestRoute)
    } catch (err) {
      toast('加载路线详情失败', 'error')
    }
  }

  const handleCreate = () => {
    setEditingRoute(null)
    setFormData({
      ...getDefaultFormData(),
    })
    setShowModal(true)
  }

  const handleDelete = async (id: number) => {
    if (!await confirm({ message: '确定删除该路线？', danger: true })) return
    try {
      await routesApi.delete(id)
      loadRoutes()
    } catch (err) {
      toast('删除失败', 'error')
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

  const applyRouteAIForm = (values: Record<string, unknown>) => {
    setFormData((prev) => {
      const next = {
        ...prev,
        ...(typeof values.name === 'string' ? { name: values.name } : {}),
        ...(typeof values.description === 'string' ? { description: values.description } : {}),
      }

      if (Array.isArray(values.waypoints)) {
        const parsed = values.waypoints
          .map((item, idx) => {
            if (!item || typeof item !== 'object') return null
            const wp = item as Record<string, unknown>
            const city = typeof wp.city === 'string' ? wp.city.trim() : ''
            const dayNum = typeof wp.day_num === 'number' ? Math.trunc(wp.day_num) : Number(wp.day_num || 0)
            const nights = typeof wp.nights === 'number' ? Math.trunc(wp.nights) : Number(wp.nights || 0)
            if (!city || !dayNum || !nights) return null
            return {
              city,
              day_num: dayNum,
              nights,
              sort_order: typeof wp.sort_order === 'number' ? Math.trunc(wp.sort_order) : idx,
            } as Waypoint
          })
          .filter((v): v is Waypoint => !!v)
        if (parsed.length > 0) {
          return { ...next, waypoints: parsed }
        }
      }
      return next
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="text-2xl font-bold">旅游路线</h1>
        <div className="dropdown dropdown-end w-full sm:w-auto">
          <button tabIndex={0} className="btn btn-primary w-full sm:w-auto">
            添加路线 <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>
          <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box shadow z-10 w-36 p-1 mt-1">
            <li><button onClick={handleCreate}>手动添加</button></li>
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
                <th>路线名称</th>
                <th>描述</th>
                <th>天数</th>
                <th>途径城市</th>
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
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn btn-xs btn-ghost"
                        onClick={() => openDetailModal(route)}
                      >
                        详情
                      </button>
                      <button
                        className="btn btn-xs btn-ghost btn-primary"
                        onClick={() => openEditModal(route)}
                      >
                        编辑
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

      {showAIBatchModal && (
        <AIBatchModal<BatchRouteItem>
          title="AI 批量添加路线"
          formType="route_batch"
          placeholder={'例如：\n华东5日，上海1晚→苏州1晚→杭州2晚\n云南7日，昆明1晚→丽江2晚→大理2晚→西双版纳1晚'}
          parseItems={(values) => (Array.isArray(values.routes) ? values.routes as BatchRouteItem[] : [])}
          renderPreviewItem={(item, onDelete) => (
            <div className="bg-base-200 rounded-lg p-3 flex justify-between items-start gap-2">
              <div className="space-y-1 flex-1 min-w-0">
                <div className="font-medium">{item.name}</div>
                {item.description && <div className="text-xs text-base-content/60">{item.description}</div>}
                {item.waypoints && item.waypoints.length > 0 && (
                  <div className="text-xs text-base-content/70">{item.waypoints.map((w) => `${w.city}(${w.nights}晚)`).join(' → ')}</div>
                )}
              </div>
              <button className="btn btn-xs btn-ghost btn-error shrink-0" onClick={onDelete}>删除</button>
            </div>
          )}
          onCreateOne={async (item) => {
            await routesApi.create({
              name: item.name,
              description: item.description || '',
              waypoints: (item.waypoints || []) as Waypoint[],
            })
          }}
          onDone={loadRoutes}
          onClose={() => setShowAIBatchModal(false)}
        />
      )}

      {/* 创建/编辑模态框 */}
      {showModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">{editingRoute ? '编辑路线' : '添加路线'}</h3>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <AIFormAssist
                formType="route_upsert"
                onApply={applyRouteAIForm}
              />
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
                <button type="button" className="btn" onClick={closeEditModal}>取消</button>
                <button type="submit" className="btn btn-primary">{editingRoute ? '更新' : '保存'}</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={closeEditModal}></div>
        </div>
      )}

      {/* 详情模态框 */}
      {showDetail && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">{showDetail.name}</h3>
            <p className="text-sm text-base-content/70 mt-2">{showDetail.description || '-'}</p>
            <div className="mt-3 flex gap-2 flex-wrap">
              <span className="badge badge-ghost whitespace-nowrap">总天数 {showDetail.total_days} 天</span>
              <span className="badge badge-ghost whitespace-nowrap">途径点 {showDetail.waypoints?.length || 0} 个</span>
            </div>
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
                  {showDetail.waypoints?.length ? (
                    showDetail.waypoints.map((wp, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td className="font-medium">{wp.city}</td>
                        <td>第{wp.day_num}天</td>
                        <td>{wp.nights}晚</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="text-center text-base-content/60">暂无途径点</td>
                    </tr>
                  )}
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
