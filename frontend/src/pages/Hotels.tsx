import { useState } from 'react'
import { hotelsApi, type Hotel, type RoomType, type SeasonalPrice } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/ConfirmDialog'
import { AIFormAssist } from '../components/AIFormAssist'

const defaultFormData = { name: '', city: '', address: '', contact_name: '', contact_phone: '', status: 'active' }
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
  const [seasonalPrices, setSeasonalPrices] = useState<SeasonalPrice[]>([])
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<number | null>(null)
  const [editingRoomType, setEditingRoomType] = useState<RoomType | null>(null)

  const [formData, setFormData] = useState({ ...defaultFormData })
  const [rtForm, setRtForm] = useState({ ...defaultRtForm })
  const [showRtForm, setShowRtForm] = useState(false)

  const [priceForm, setPriceForm] = useState({ month: 1, price: 0 })

  const [showBatchRtModal, setShowBatchRtModal] = useState(false)
  const [batchRtForm, setBatchRtForm] = useState({ ...defaultRtForm })
  const [selectedHotelIds, setSelectedHotelIds] = useState<Set<number>>(new Set())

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

  const loadSeasonalPrices = async (roomTypeId: number) => {
    try {
      const res = await hotelsApi.getSeasonalPrices(roomTypeId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setSeasonalPrices((res as any).data || [])
    } catch (err) {
      console.error('Failed to load prices:', err)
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
      status: hotel.status,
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
    setSelectedRoomTypeId(null)
    setSeasonalPrices([])
    setShowRtForm(false)
    setEditingRoomType(null)
  }

  const selectRoomType = async (roomTypeId: number) => {
    setSelectedRoomTypeId(roomTypeId)
    await loadSeasonalPrices(roomTypeId)
  }

  const handleSetPrice = async () => {
    if (!selectedRoomTypeId) return
    try {
      await hotelsApi.setSeasonalPrice(selectedRoomTypeId, priceForm.month, priceForm.price)
      await loadSeasonalPrices(selectedRoomTypeId)
    } catch (err) {
      toast('设置失败', 'error')
    }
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
    if (!await confirm({ message: '删除房型将同时删除其季节价格，确定？', danger: true })) return
    try {
      await hotelsApi.deleteRoomType(rtId)
      if (selectedRoomTypeId === rtId) {
        setSelectedRoomTypeId(null)
        setSeasonalPrices([])
      }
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
      ...(typeof values.status === 'string' ? { status: values.status } : {}),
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

  const applySeasonalPriceAIForm = (values: Record<string, unknown>) => {
    setPriceForm((prev) => ({
      ...prev,
      ...(typeof values.month === 'number' ? { month: values.month } : {}),
      ...(typeof values.price === 'number' ? { price: values.price } : {}),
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
          <button
            className="btn btn-primary w-full sm:w-auto"
            onClick={() => {
              setEditingHotel(null)
              setFormData({ ...defaultFormData })
              setShowModal(true)
            }}
          >
            添加酒店
          </button>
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
                <th>状态</th>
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
                    <span className={`badge whitespace-nowrap ${hotel.status === 'active' ? 'badge-success' : 'badge-ghost'}`}>
                      {hotel.status === 'active' ? '正常' : '停用'}
                    </span>
                  </td>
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
              {editingHotel && (
                <div className="form-control">
                  <label className="label"><span className="label-text">状态</span></label>
                  <select
                    className="select select-bordered"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="active">启用</option>
                    <option value="inactive">停用</option>
                  </select>
                </div>
              )}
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
                      <tr
                        key={rt.id}
                        className={selectedRoomTypeId === rt.id ? 'bg-primary/10' : ''}
                      >
                        <td>{rt.name}</td>
                        <td>¥{(rt.base_price / 100).toFixed(2)}</td>
                        <td>{rt.capacity}人</td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            <button className="btn btn-xs btn-ghost" onClick={() => selectRoomType(rt.id)}>
                              价格
                            </button>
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

              {/* 季节价格设置 */}
              {selectedRoomTypeId && (
                <div className="bg-base-200 p-4 rounded-lg">
                  <h4 className="font-medium mb-2">
                    季节价格 - {roomTypes.find(r => r.id === selectedRoomTypeId)?.name}
                  </h4>
                  <AIFormAssist
                    formType="seasonal_price_set"
                    onApply={applySeasonalPriceAIForm}
                  />
                  <div className="flex flex-col sm:flex-row gap-2 mb-4">
                    <select
                      className="select select-sm select-bordered"
                      value={priceForm.month}
                      onChange={(e) => setPriceForm({ ...priceForm, month: parseInt(e.target.value) })}
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i + 1} value={i + 1}>{i + 1}月</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      className="input input-sm input-bordered"
                      placeholder="价格(分)"
                      value={priceForm.price}
                      onChange={(e) => setPriceForm({ ...priceForm, price: parseInt(e.target.value) || 0 })}
                    />
                    <button className="btn btn-sm btn-primary" onClick={handleSetPrice}>
                      设置
                    </button>
                  </div>

                  {/* 已设置的价格 */}
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                    {seasonalPrices.map((sp) => (
                      <div key={sp.month} className="badge badge-outline">
                        {sp.month}月: ¥{(sp.price / 100).toFixed(0)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-action">
              <button className="btn" onClick={() => setShowDetail(null)}>关闭</button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setShowDetail(null)}></div>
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
