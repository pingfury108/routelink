import { useState } from 'react'
import { hotelsApi, aiApi, type Hotel, type RoomType } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/ConfirmDialog'
import { AIFormAssist } from '../components/AIFormAssist'

type BatchHotelItem = {
  name: string
  city: string
  address?: string
  room_types?: { name: string; base_price: number }[]
}

const defaultFormData = { name: '', city: '', address: '', contact_name: '', contact_phone: '' }
const defaultRtForm = { name: '', base_price: 0, capacity: 2, description: '' }

export function Hotels() {
  const { toast } = useToast()
  const { confirm } = useConfirm()
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingHotel, setEditingHotel] = useState<Hotel | null>(null)
  const [showDetail, setShowDetail] = useState<Hotel | null>(null)
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([])
  const [editingRoomType, setEditingRoomType] = useState<RoomType | null>(null)

  const [formData, setFormData] = useState({ ...defaultFormData })
  const [rtForm, setRtForm] = useState({ ...defaultRtForm })
  const [showRtForm, setShowRtForm] = useState(false)

  const [showBatchRtModal, setShowBatchRtModal] = useState(false)
  const [batchRtForm, setBatchRtForm] = useState({ ...defaultRtForm })
  const [selectedHotelIds, setSelectedHotelIds] = useState<Set<number>>(new Set())

  const [showAIBatchModal, setShowAIBatchModal] = useState(false)
  const [batchStep, setBatchStep] = useState<'input' | 'preview' | 'saving'>('input')
  const [batchText, setBatchText] = useState('')
  const [batchParsed, setBatchParsed] = useState<BatchHotelItem[]>([])
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 })
  const [batchParsing, setBatchParsing] = useState(false)

  useStrictSafeEffect(() => {
    loadHotels()
  }, [])

  const loadHotels = async () => {
    setLoading(true)
    try {
      const res = await hotelsApi.list({ page_size: 100 })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setHotels((res as any).data || [])
    } catch (err) {
      console.error('Failed to load hotels:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadRoomTypes = async (hotelId: number) => {
    try {
      const res = await hotelsApi.listRoomTypes(hotelId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRoomTypes((res as any).data || [])
    } catch (err) {
      console.error('Failed to load room types:', err)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingHotel) {
        await hotelsApi.update(editingHotel.id, formData)
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hotel = await hotelsApi.create(formData) as any
        if (hotel.id) {
          await hotelsApi.createRoomType(hotel.id, { name: '标间', base_price: 0, capacity: 2, description: '' })
        }
      }
      setShowModal(false)
      setEditingHotel(null)
      setFormData({ ...defaultFormData })
      loadHotels()
    } catch (err) {
      toast('保存失败', 'error')
    }
  }

  const handleEdit = (hotel: Hotel) => {
    setEditingHotel(hotel)
    setFormData({
      name: hotel.name,
      city: hotel.city,
      address: hotel.address || '',
      contact_name: hotel.contact_name || '',
      contact_phone: hotel.contact_phone || '',
    })
    setShowModal(true)
  }

  const handleDelete = async (id: number) => {
    if (!await confirm({ message: '确定删除该酒店？', danger: true })) return
    try {
      await hotelsApi.delete(id)
      loadHotels()
    } catch (err) {
      toast('删除失败', 'error')
    }
  }

  const openDetail = async (hotel: Hotel) => {
    setShowDetail(hotel)
    await loadRoomTypes(hotel.id)
    setShowRtForm(false)
    setEditingRoomType(null)
  }

  // 房型 CRUD
  const openAddRtForm = () => {
    setEditingRoomType(null)
    setRtForm({ ...defaultRtForm })
    setShowRtForm(true)
  }

  const openEditRtForm = (rt: RoomType) => {
    setEditingRoomType(rt)
    setRtForm({ name: rt.name, base_price: rt.base_price, capacity: rt.capacity, description: rt.description || '' })
    setShowRtForm(true)
  }

  const handleRtSubmit = async () => {
    if (!showDetail) return
    try {
      if (editingRoomType) {
        await hotelsApi.updateRoomType(editingRoomType.id, rtForm)
      } else {
        await hotelsApi.createRoomType(showDetail.id, rtForm)
      }
      setShowRtForm(false)
      setEditingRoomType(null)
      setRtForm({ ...defaultRtForm })
      await loadRoomTypes(showDetail.id)
    } catch (err) {
      toast('保存房型失败', 'error')
    }
  }

  const handleDeleteRt = async (rtId: number) => {
    if (!showDetail) return
    if (!await confirm({ message: '确定删除该房型？', danger: true })) return
    try {
      await hotelsApi.deleteRoomType(rtId)
      await loadRoomTypes(showDetail.id)
    } catch (err) {
      toast('删除失败', 'error')
    }
  }

  const closeModal = () => {
    setShowModal(false)
    setEditingHotel(null)
    setFormData({ ...defaultFormData })
  }

  const applyHotelAIForm = (values: Record<string, unknown>) => {
    setFormData((prev) => ({
      ...prev,
      ...(typeof values.name === 'string' ? { name: values.name } : {}),
      ...(typeof values.city === 'string' ? { city: values.city } : {}),
      ...(typeof values.address === 'string' ? { address: values.address } : {}),
      ...(typeof values.contact_name === 'string' ? { contact_name: values.contact_name } : {}),
      ...(typeof values.contact_phone === 'string' ? { contact_phone: values.contact_phone } : {}),
    }))
  }

  const applyRoomTypeAIForm = (values: Record<string, unknown>) => {
    setRtForm((prev) => ({
      ...prev,
      ...(typeof values.name === 'string' ? { name: values.name } : {}),
      ...(typeof values.base_price === 'number' ? { base_price: values.base_price } : {}),
      ...(typeof values.capacity === 'number' ? { capacity: values.capacity } : {}),
      ...(typeof values.description === 'string' ? { description: values.description } : {}),
    }))
  }

  const toggleHotelSelection = (hotelId: number) => {
    setSelectedHotelIds((prev) => {
      const next = new Set(prev)
      next.has(hotelId) ? next.delete(hotelId) : next.add(hotelId)
      return next
    })
  }

  const toggleAllHotels = () => {
    if (selectedHotelIds.size === hotels.length) {
      setSelectedHotelIds(new Set())
    } else {
      setSelectedHotelIds(new Set(hotels.map((h) => h.id)))
    }
  }

  const openAIBatchModal = () => {
    setBatchStep('input')
    setBatchText('')
    setBatchParsed([])
    setBatchProgress({ done: 0, total: 0 })
    setShowAIBatchModal(true)
  }

  const handleAIBatchParse = async () => {
    if (!batchText.trim()) { toast('请输入酒店信息', 'error'); return }
    setBatchParsing(true)
    try {
      const res = await aiApi.parseForm({ form_type: 'hotel_batch', text: batchText, context: { locale: 'zh-CN', timezone: 'Asia/Shanghai' } })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hotels = (res as any)?.values?.hotels
      if (!Array.isArray(hotels) || hotels.length === 0) {
        toast('未解析到酒店信息，请调整输入', 'error')
        return
      }
      setBatchParsed(hotels as BatchHotelItem[])
      setBatchStep('preview')
    } catch {
      toast('AI 解析失败', 'error')
    } finally {
      setBatchParsing(false)
    }
  }

  const handleAIBatchConfirm = async () => {
    setBatchStep('saving')
    setBatchProgress({ done: 0, total: batchParsed.length })
    let failed = 0
    for (let i = 0; i < batchParsed.length; i++) {
      const item = batchParsed[i]
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hotel = await hotelsApi.create({ name: item.name, city: item.city, address: item.address || '', contact_name: '', contact_phone: '' }) as any
        const validRts = (item.room_types || []).filter((rt) => rt.name && rt.name.trim() !== '')
        const rts = validRts.length > 0 ? validRts : [{ name: '标间', base_price: 0 }]
        for (const rt of rts) {
          await hotelsApi.createRoomType(hotel.id, { name: rt.name, base_price: rt.base_price, capacity: 2, description: '' })
        }
      } catch {
        failed++
      }
      setBatchProgress({ done: i + 1, total: batchParsed.length })
    }
    const success = batchParsed.length - failed
    if (failed === 0) toast(`成功添加 ${success} 家酒店`, 'success')
    else toast(`${success} 成功，${failed} 失败`, 'info')
    setShowAIBatchModal(false)
    loadHotels()
  }

  const handleBatchRtSubmit = async () => {
    if (!batchRtForm.name || selectedHotelIds.size === 0) return
    let failedCount = 0
    for (const hotelId of selectedHotelIds) {
      try {
        await hotelsApi.createRoomType(hotelId, batchRtForm)
      } catch {
        failedCount++
      }
    }
    const successCount = selectedHotelIds.size - failedCount
    if (failedCount === 0) {
      toast(`成功为 ${successCount} 家酒店添加房型`, 'success')
    } else {
      toast(`${successCount} 成功，${failedCount} 失败`, 'info')
    }
    setShowBatchRtModal(false)
    setBatchRtForm({ ...defaultRtForm })
    setSelectedHotelIds(new Set())
    if (showDetail) await loadRoomTypes(showDetail.id)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="text-2xl font-bold">酒店管理</h1>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            className="btn btn-outline btn-secondary w-full sm:w-auto"
            onClick={() => {
              setBatchRtForm({ ...defaultRtForm })
              setSelectedHotelIds(new Set())
              setShowBatchRtModal(true)
            }}
          >
            批量添加房型
          </button>
          <div className="dropdown dropdown-end w-full sm:w-auto">
            <button tabIndex={0} className="btn btn-primary w-full sm:w-auto">
              添加酒店 <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box shadow z-10 w-36 p-1 mt-1">
              <li>
                <button onClick={() => { setEditingHotel(null); setFormData({ ...defaultFormData }); setShowModal(true) }}>
                  手动添加
                </button>
              </li>
              <li>
                <button onClick={openAIBatchModal}>AI 批量添加</button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table table-zebra">
            <thead>
              <tr>
                <th>城市</th>
                <th>酒店名称</th>
                <th>地址</th>
                <th>联系人</th>
                <th>联系电话</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {hotels.map((hotel) => (
                <tr key={hotel.id}>
                  <td>{hotel.city}</td>
                  <td className="font-medium">{hotel.name}</td>
                  <td>{hotel.address || '-'}</td>
                  <td>{hotel.contact_name || '-'}</td>
                  <td>{hotel.contact_phone || '-'}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      <button className="btn btn-xs btn-ghost" onClick={() => openDetail(hotel)}>
                        详情
                      </button>
                      <button className="btn btn-xs btn-ghost btn-primary" onClick={() => handleEdit(hotel)}>
                        编辑
                      </button>
                      <button className="btn btn-xs btn-error btn-ghost" onClick={() => handleDelete(hotel.id)}>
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

      {/* 添加/编辑模态框 */}
      {showModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">{editingHotel ? '编辑酒店' : '添加酒店'}</h3>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <AIFormAssist
                formType={editingHotel ? 'hotel_update' : 'hotel_create'}
                onApply={applyHotelAIForm}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">酒店名称 *</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">城市 *</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="form-control">
                <label className="label"><span className="label-text">地址</span></label>
                <input
                  type="text"
                  className="input input-bordered"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">联系人</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.contact_name}
                    onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">联系电话</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={formData.contact_phone}
                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-action">
                <button type="button" className="btn" onClick={closeModal}>取消</button>
                <button type="submit" className="btn btn-primary">{editingHotel ? '更新' : '保存'}</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={closeModal}></div>
        </div>
      )}

      {/* 详情模态框 */}
      {showDetail && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-3xl">
            <h3 className="font-bold text-lg">{showDetail.name}</h3>
            <p className="text-sm text-base-content/70">{showDetail.city} · {showDetail.address}</p>

            <div className="divider">房型管理</div>

            <div className="space-y-4">
              {/* 房型列表 */}
              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>房型</th>
                      <th>基础价格</th>
                      <th>容纳人数</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roomTypes.map((rt) => (
                      <tr key={rt.id}>
                        <td>{rt.name}</td>
                        <td>¥{(rt.base_price / 100).toFixed(2)}</td>
                        <td>{rt.capacity}人</td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            <button className="btn btn-xs btn-ghost btn-primary" onClick={() => openEditRtForm(rt)}>
                              编辑
                            </button>
                            <button className="btn btn-xs btn-ghost btn-error" onClick={() => handleDeleteRt(rt.id)}>
                              删除
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 添加房型按钮 / 表单 */}
              {showRtForm ? (
                <div className="bg-base-200 p-4 rounded-lg space-y-3">
                  <h4 className="font-medium">{editingRoomType ? '编辑房型' : '添加房型'}</h4>
                  <AIFormAssist
                    formType="room_type_upsert"
                    onApply={applyRoomTypeAIForm}
                  />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="form-control">
                      <label className="label"><span className="label-text">房型名称 *</span></label>
                      <input
                        type="text"
                        className="input input-sm input-bordered"
                        value={rtForm.name}
                        onChange={(e) => setRtForm({ ...rtForm, name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-control">
                      <label className="label"><span className="label-text">基础价格(分)</span></label>
                      <input
                        type="number"
                        className="input input-sm input-bordered"
                        value={rtForm.base_price}
                        onChange={(e) => setRtForm({ ...rtForm, base_price: parseInt(e.target.value) || 0 })}
                      />
                    </div>
                    <div className="form-control">
                      <label className="label"><span className="label-text">容纳人数</span></label>
                      <input
                        type="number"
                        className="input input-sm input-bordered"
                        value={rtForm.capacity}
                        onChange={(e) => setRtForm({ ...rtForm, capacity: parseInt(e.target.value) || 1 })}
                        min={1}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button className="btn btn-sm" onClick={() => { setShowRtForm(false); setEditingRoomType(null) }}>取消</button>
                    <button className="btn btn-sm btn-primary" onClick={handleRtSubmit} disabled={!rtForm.name}>
                      {editingRoomType ? '更新' : '添加'}
                    </button>
                  </div>
                </div>
              ) : (
                <button className="btn btn-sm btn-outline btn-primary" onClick={openAddRtForm}>
                  添加房型
                </button>
              )}

            </div>

            <div className="modal-action">
              <button className="btn" onClick={() => setShowDetail(null)}>关闭</button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setShowDetail(null)}></div>
        </div>
      )}

      {/* AI 批量添加酒店弹窗 */}
      {showAIBatchModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">AI 批量添加酒店</h3>

            {batchStep === 'input' && (
              <div className="space-y-4 mt-4">
                <p className="text-sm text-base-content/70">粘贴酒店信息（支持任意格式，AI 自动解析名称、城市、地址、房型及价格）</p>
                <textarea
                  className="textarea textarea-bordered w-full h-40"
                  placeholder={'例如：\n云海大酒店，杭州西湖区XX路1号，标间298/晚，大床房398/晚\n山水宾馆，绍兴，标间198元'}
                  value={batchText}
                  onChange={(e) => setBatchText(e.target.value)}
                />
                <div className="modal-action">
                  <button className="btn" onClick={() => setShowAIBatchModal(false)}>取消</button>
                  <button className="btn btn-primary" onClick={handleAIBatchParse} disabled={batchParsing}>
                    {batchParsing ? <><span className="loading loading-spinner loading-sm"></span>解析中...</> : 'AI 解析'}
                  </button>
                </div>
              </div>
            )}

            {batchStep === 'preview' && (
              <div className="space-y-4 mt-4">
                <p className="text-sm text-base-content/70">共解析 {batchParsed.length} 家酒店，确认后批量创建</p>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {batchParsed.map((item, idx) => (
                    <div key={idx} className="bg-base-200 rounded-lg p-3 flex justify-between items-start gap-2">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="font-medium">{item.name} <span className="text-base-content/60 font-normal text-sm">· {item.city}</span></div>
                        {item.address && <div className="text-xs text-base-content/60">{item.address}</div>}
                        {item.room_types && item.room_types.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {item.room_types.map((rt, ri) => (
                              <span key={ri} className="badge badge-ghost badge-sm">{rt.name} ¥{(rt.base_price / 100).toFixed(0)}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        className="btn btn-xs btn-ghost btn-error shrink-0"
                        onClick={() => setBatchParsed((prev) => prev.filter((_, i) => i !== idx))}
                      >删除</button>
                    </div>
                  ))}
                </div>
                <div className="modal-action">
                  <button className="btn" onClick={() => setBatchStep('input')}>重新输入</button>
                  <button className="btn btn-primary" onClick={handleAIBatchConfirm} disabled={batchParsed.length === 0}>
                    确认批量添加（{batchParsed.length} 家）
                  </button>
                </div>
              </div>
            )}

            {batchStep === 'saving' && (
              <div className="flex flex-col items-center gap-4 py-8">
                <span className="loading loading-spinner loading-lg"></span>
                <p className="text-sm">正在添加... {batchProgress.done} / {batchProgress.total}</p>
                <progress className="progress progress-primary w-56" value={batchProgress.done} max={batchProgress.total}></progress>
              </div>
            )}
          </div>
          {batchStep !== 'saving' && <div className="modal-backdrop" onClick={() => setShowAIBatchModal(false)}></div>}
        </div>
      )}

      {/* 批量添加房型弹窗 */}
      {showBatchRtModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">批量添加房型</h3>

            <div className="bg-base-200 p-4 rounded-lg space-y-3 mt-4">
              <h4 className="font-medium text-sm">房型信息</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="form-control">
                  <label className="label"><span className="label-text">房型名称 *</span></label>
                  <input
                    type="text"
                    className="input input-sm input-bordered"
                    value={batchRtForm.name}
                    onChange={(e) => setBatchRtForm({ ...batchRtForm, name: e.target.value })}
                    placeholder="如：标准间"
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">基础价格(分)</span></label>
                  <input
                    type="number"
                    className="input input-sm input-bordered"
                    value={batchRtForm.base_price}
                    onChange={(e) => setBatchRtForm({ ...batchRtForm, base_price: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">容纳人数</span></label>
                  <input
                    type="number"
                    className="input input-sm input-bordered"
                    value={batchRtForm.capacity}
                    onChange={(e) => setBatchRtForm({ ...batchRtForm, capacity: parseInt(e.target.value) || 1 })}
                    min={1}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex justify-between items-center">
                <h4 className="font-medium text-sm">选择酒店</h4>
                <button className="btn btn-xs btn-ghost" onClick={toggleAllHotels}>
                  {selectedHotelIds.size === hotels.length ? '取消全选' : '全选'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto border rounded-lg p-3">
                {hotels.map((h) => (
                  <label key={h.id} className="flex items-center gap-2 cursor-pointer hover:bg-base-200 p-1 rounded">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-sm checkbox-primary"
                      checked={selectedHotelIds.has(h.id)}
                      onChange={() => toggleHotelSelection(h.id)}
                    />
                    <span className="text-sm">{h.city} · {h.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="modal-action">
              <button
                className="btn"
                onClick={() => setShowBatchRtModal(false)}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleBatchRtSubmit}
                disabled={!batchRtForm.name || selectedHotelIds.size === 0}
              >
                批量添加（{selectedHotelIds.size} 家）
              </button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setShowBatchRtModal(false)}></div>
        </div>
      )}
    </div>
  )
}
