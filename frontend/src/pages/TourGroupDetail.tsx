import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { tourGroupsApi, roomsApi, type TourGroup, type RoomRequirement } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'

export function TourGroupDetail() {
  const { toast } = useToast()
  const { id } = useParams<{ id: string }>()
  const groupId = parseInt(id || '0')

  const [group, setGroup] = useState<TourGroup | null>(null)
  const [requirements, setRequirements] = useState<RoomRequirement[]>([])
  const [loading, setLoading] = useState(true)
  const [showBookingModal, setShowBookingModal] = useState(false)
  const [selectedReq, setSelectedReq] = useState<RoomRequirement | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [availableHotels, setAvailableHotels] = useState<any[]>([])

  const [bookingForm, setBookingForm] = useState({
    hotel_id: 0,
    room_type_id: 0,
    room_count: 1,
    price_per_night: 0,
    confirmation_no: '',
    contact_person: '',
    contact_phone: '',
    remark: '',
  })

  useStrictSafeEffect(() => {
    if (groupId) {
      loadGroup()
      loadRequirements()
    }
  }, [groupId])

  const loadGroup = async () => {
    try {
      const res = await tourGroupsApi.get(groupId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setGroup((res as any).data || res)
    } catch (err) {
      console.error('Failed to load group:', err)
    }
  }

  const loadRequirements = async () => {
    setLoading(true)
    try {
      const res = await tourGroupsApi.getRoomRequirements(groupId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRequirements((res as any).data || [])
    } catch (err) {
      console.error('Failed to load requirements:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateRequirement = async (reqId: number, updates: Partial<RoomRequirement>) => {
    try {
      await tourGroupsApi.updateRoomRequirement(reqId, updates)
      loadRequirements()
    } catch (err) {
      toast('更新失败', 'error')
    }
  }

  const openBookingModal = async (req: RoomRequirement) => {
    setSelectedReq(req)
    setBookingForm({
      hotel_id: 0,
      room_type_id: 0,
      room_count: req.room_count || 1,
      price_per_night: 0,
      confirmation_no: '',
      contact_person: '',
      contact_phone: '',
      remark: '',
    })

    // 加载可用酒店
    try {
      const res = await roomsApi.getAvailableHotels(req.stay_date, req.waypoint?.city || '')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setAvailableHotels((res as any).data || [])
    } catch (err) {
      console.error('Failed to load hotels:', err)
    }

    setShowBookingModal(true)
  }

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedReq) return

    try {
      await roomsApi.createBooking({
        room_requirement_id: selectedReq.id,
        hotel_id: bookingForm.hotel_id,
        room_type_id: bookingForm.room_type_id,
        room_count: bookingForm.room_count,
        price_per_night: bookingForm.price_per_night,
        check_in_date: selectedReq.stay_date,
        check_out_date: new Date(new Date(selectedReq.stay_date).getTime() + (selectedReq.waypoint?.nights || 1) * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        confirmation_no: bookingForm.confirmation_no,
        contact_person: bookingForm.contact_person,
        contact_phone: bookingForm.contact_phone,
        remark: bookingForm.remark,
        status: 'confirmed',
      })
      setShowBookingModal(false)
      loadRequirements()
    } catch (err) {
      toast('预订失败', 'error')
    }
  }

  const getStatusBadge = (status: string) => {
    const map: Record<string, string> = {
      pending: 'badge-warning',
      partial: 'badge-info',
      booked: 'badge-success',
    }
    const label: Record<string, string> = {
      pending: '待预订',
      partial: '部分预订',
      booked: '已预订',
    }
    return <span className={`badge ${map[status] || 'badge-ghost'}`}>{label[status] || status}</span>
  }

  if (!group) return <div>Loading...</div>

  return (
    <div className="space-y-6">
      {/* 团信息 */}
      <div className="card bg-base-200">
        <div className="card-body">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold">{group.group_code}</h1>
              <p className="text-base-content/70">{group.route?.name}</p>
            </div>
            <span className="badge badge-primary">{group.status}</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
            <div>
              <p className="text-sm text-base-content/70">计调</p>
              <p className="font-medium">{group.coordinator?.name || '-'}</p>
            </div>
            <div>
              <p className="text-sm text-base-content/70">出发日期</p>
              <p className="font-medium">{group.start_date}</p>
            </div>
            <div>
              <p className="text-sm text-base-content/70">司机</p>
              <p className="font-medium">{group.driver_name || '-'}</p>
            </div>
            <div>
              <p className="text-sm text-base-content/70">导游</p>
              <p className="font-medium">{group.guide_name || '-'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 房间需求 */}
      <div>
        <h2 className="text-xl font-bold mb-4">房间需求与预订</h2>

        {loading ? (
          <div className="flex justify-center"><span className="loading loading-spinner"></span></div>
        ) : (
          <div className="space-y-6">
            {/* 房间需求表格 */}
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>城市</th>
                    <th>入住日期</th>
                    <th>晚数</th>
                    <th>房型需求</th>
                    <th>房间数</th>
                    <th>状态</th>
                    <th>备注</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {requirements.map((req) => (
                    <tr key={req.id}>
                      <td className="font-medium">{req.waypoint?.city || '-'}</td>
                      <td>{req.stay_date}</td>
                      <td>{req.waypoint?.nights || 1}晚</td>
                      <td>
                        <input
                          type="text"
                          className="input input-bordered input-sm w-full"
                          value={req.room_type_need || ''}
                          onChange={(e) => {
                            setRequirements(requirements.map(r => r.id === req.id ? { ...r, room_type_need: e.target.value } : r))
                          }}
                          onBlur={() => handleUpdateRequirement(req.id, { room_type_need: req.room_type_need })}
                          placeholder="如：标准间"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input input-bordered input-sm w-20"
                          value={req.room_count}
                          onChange={(e) => {
                            const count = parseInt(e.target.value) || 0
                            setRequirements(requirements.map(r => r.id === req.id ? { ...r, room_count: count } : r))
                          }}
                          onBlur={() => handleUpdateRequirement(req.id, { room_count: req.room_count })}
                        />
                      </td>
                      <td>{getStatusBadge(req.status)}</td>
                      <td>
                        <input
                          type="text"
                          className="input input-bordered input-sm w-full"
                          value={req.remark || ''}
                          onChange={(e) => {
                            setRequirements(requirements.map(r => r.id === req.id ? { ...r, remark: e.target.value } : r))
                          }}
                          onBlur={() => handleUpdateRequirement(req.id, { remark: req.remark })}
                          placeholder="备注"
                        />
                      </td>
                      <td>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => openBookingModal(req)}
                        >
                          预订
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 预订记录 */}
            <div className="divider">已预订记录</div>
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>城市</th>
                    <th>酒店</th>
                    <th>房型</th>
                    <th>房间数</th>
                    <th>价格</th>
                    <th>确认号</th>
                    <th>联系人</th>
                  </tr>
                </thead>
                <tbody>
                  {requirements.flatMap(req =>
                    (req.bookings || []).map((booking, idx) => (
                      <tr key={`${req.id}-${idx}`}>
                        <td>{req.waypoint?.city || '-'}</td>
                        <td>{booking.hotel?.name || '-'}</td>
                        <td>{booking.room_type?.name || '-'}</td>
                        <td>{booking.room_count}间</td>
                        <td>¥{(booking.price_per_night / 100).toFixed(2)}/晚</td>
                        <td>{booking.confirmation_no || '-'}</td>
                        <td>{booking.contact_person || '-'} {booking.contact_phone}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 预订模态框 */}
      {showBookingModal && selectedReq && (
        <div className="modal modal-open">
          <div className="modal-box max-w-2xl">
            <h3 className="font-bold text-lg">
              预订房间 - {selectedReq.waypoint?.city || '-'} · {selectedReq.stay_date}
            </h3>
            <form onSubmit={handleCreateBooking} className="space-y-4 mt-4">
              <div className="form-control">
                <label className="label"><span className="label-text">选择酒店</span></label>
                <select
                  className="select select-bordered"
                  value={bookingForm.hotel_id}
                  onChange={(e) => {
                    const hotelId = parseInt(e.target.value)
                    setBookingForm({ ...bookingForm, hotel_id: hotelId, room_type_id: 0 })
                  }}
                  required
                >
                  <option value="">请选择</option>
                  {availableHotels.map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
              </div>

              {bookingForm.hotel_id > 0 && (
                <div className="form-control">
                  <label className="label"><span className="label-text">房型</span></label>
                  <select
                    className="select select-bordered"
                    value={bookingForm.room_type_id}
                    onChange={(e) => {
                      const rtId = parseInt(e.target.value)
                      const hotel = availableHotels.find(h => h.id === bookingForm.hotel_id)
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const rt = hotel?.room_types.find((r: any) => r.id === rtId)
                      setBookingForm({
                        ...bookingForm,
                        room_type_id: rtId,
                        price_per_night: rt?.price || 0,
                      })
                    }}
                    required
                  >
                    <option value="">请选择</option>
                    {availableHotels
                      .find(h => h.id === bookingForm.hotel_id)
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      ?.room_types.map((rt: any) => (
                        <option key={rt.id} value={rt.id}>
                          {rt.name} - ¥{(rt.price / 100).toFixed(2)}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">房间数</span></label>
                  <input
                    type="number"
                    className="input input-bordered"
                    value={bookingForm.room_count}
                    onChange={(e) => setBookingForm({ ...bookingForm, room_count: parseInt(e.target.value) || 1 })}
                    min={1}
                    required
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">每晚价格(分)</span></label>
                  <input
                    type="number"
                    className="input input-bordered"
                    value={bookingForm.price_per_night}
                    onChange={(e) => setBookingForm({ ...bookingForm, price_per_night: parseInt(e.target.value) || 0 })}
                    required
                  />
                </div>
              </div>

              <div className="form-control">
                <label className="label"><span className="label-text">确认号</span></label>
                <input
                  type="text"
                  className="input input-bordered"
                  value={bookingForm.confirmation_no}
                  onChange={(e) => setBookingForm({ ...bookingForm, confirmation_no: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">联系人</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={bookingForm.contact_person}
                    onChange={(e) => setBookingForm({ ...bookingForm, contact_person: e.target.value })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">联系电话</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={bookingForm.contact_phone}
                    onChange={(e) => setBookingForm({ ...bookingForm, contact_phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-control">
                <label className="label"><span className="label-text">备注</span></label>
                <textarea
                  className="textarea textarea-bordered"
                  value={bookingForm.remark}
                  onChange={(e) => setBookingForm({ ...bookingForm, remark: e.target.value })}
                />
              </div>

              <div className="modal-action">
                <button type="button" className="btn" onClick={() => setShowBookingModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">确认预订</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowBookingModal(false)}></div>
        </div>
      )}
    </div>
  )
}
