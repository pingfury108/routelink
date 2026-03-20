import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { tourGroupsApi, roomsApi, coordinatorsApi, type AvailableHotel, type RoomBooking, type TourGroup, type RoomRequirement, type Coordinator } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/ConfirmDialog'
import { AIFormAssist } from '../components/AIFormAssist'

export function TourGroupDetail() {
  const { toast } = useToast()
  const { confirm } = useConfirm()
  const { id } = useParams<{ id: string }>()
  const groupId = parseInt(id || '0')

  const [group, setGroup] = useState<TourGroup | null>(null)
  const [coordinators, setCoordinators] = useState<Coordinator[]>([])
  const [requirements, setRequirements] = useState<RoomRequirement[]>([])
  const [requirementSnapshot, setRequirementSnapshot] = useState<Record<number, {
    room_type_need: string
    room_count: number
    remark: string
  }>>({})
  const [loading, setLoading] = useState(true)
  const [showBookingModal, setShowBookingModal] = useState(false)
  const [showEditBookingModal, setShowEditBookingModal] = useState(false)
  const [showEditGroupModal, setShowEditGroupModal] = useState(false)
  const [showHotelNotice, setShowHotelNotice] = useState(false)
  const [noticeMode, setNoticeMode] = useState<'confirm' | 'change'>('confirm')
  const [selectedNoticeHotelId, setSelectedNoticeHotelId] = useState(0)
  const [hotelNoticeText, setHotelNoticeText] = useState('')
  const [selectedReq, setSelectedReq] = useState<RoomRequirement | null>(null)
  const [editingReq, setEditingReq] = useState<RoomRequirement | null>(null)
  const [editingBooking, setEditingBooking] = useState<RoomBooking | null>(null)
  const [availableHotels, setAvailableHotels] = useState<AvailableHotel[]>([])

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
  const [groupForm, setGroupForm] = useState({
    group_code: '',
    coordinator_id: 0,
    driver_name: '',
    driver_phone: '',
    guide_name: '',
    guide_phone: '',
    people_count: 0,
    remark: '',
  })

  const roomSummaryBase = requirements.reduce((acc, req) => {
    const need = req.room_count || 0
    const booked = (req.bookings || []).reduce((sum, b) => {
      if (b.status === 'cancelled') return sum
      return sum + b.room_count
    }, 0)
    acc.need += need
    acc.booked += booked
    return acc
  }, { need: 0, booked: 0 })
  const roomSummary = {
    ...roomSummaryBase,
    pending: Math.max(0, roomSummaryBase.need - roomSummaryBase.booked),
  }

  useStrictSafeEffect(() => {
    if (groupId) {
      loadGroup()
      loadRequirements()
      loadCoordinators()
    }
  }, [groupId])

  const loadGroup = async () => {
    try {
      const res = await tourGroupsApi.get(groupId)
      setGroup(res)
    } catch (err) {
      console.error('Failed to load group:', err)
    }
  }

  const loadRequirements = async () => {
    setLoading(true)
    try {
      const res = await tourGroupsApi.getRoomRequirements(groupId)
      const list = res || []
      setRequirements(list)
      const snapshot: Record<number, { room_type_need: string; room_count: number; remark: string }> = {}
      list.forEach((item) => {
        snapshot[item.id] = {
          room_type_need: item.room_type_need || '',
          room_count: item.room_count || 0,
          remark: item.remark || '',
        }
      })
      setRequirementSnapshot(snapshot)
    } catch (err) {
      console.error('Failed to load requirements:', err)
    } finally {
      setLoading(false)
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

  const calcRequirementStatus = (req: RoomRequirement): RoomRequirement['status'] => {
    const bookedCount = (req.bookings || []).reduce((sum, booking) => {
      if (booking.status === 'cancelled') return sum
      return sum + booking.room_count
    }, 0)
    if (req.room_count > 0 && bookedCount >= req.room_count) return 'booked'
    if (bookedCount > 0) return 'partial'
    return 'pending'
  }

  const handleUpdateRequirement = async (reqId: number, updates: Partial<RoomRequirement>) => {
    const snapshot = requirementSnapshot[reqId]
    if (!snapshot) return

    const hasRoomTypeNeed = Object.prototype.hasOwnProperty.call(updates, 'room_type_need')
    const hasRoomCount = Object.prototype.hasOwnProperty.call(updates, 'room_count')
    const hasRemark = Object.prototype.hasOwnProperty.call(updates, 'remark')

    const nextRoomTypeNeed = updates.room_type_need || ''
    const nextRoomCount = updates.room_count || 0
    const nextRemark = updates.remark || ''

    const noChanges =
      (!hasRoomTypeNeed || nextRoomTypeNeed === snapshot.room_type_need) &&
      (!hasRoomCount || nextRoomCount === snapshot.room_count) &&
      (!hasRemark || nextRemark === snapshot.remark)

    if (noChanges) return

    try {
      await tourGroupsApi.updateRoomRequirement(reqId, updates)
      setRequirementSnapshot((prev) => ({
        ...prev,
        [reqId]: {
          room_type_need: hasRoomTypeNeed ? nextRoomTypeNeed : snapshot.room_type_need,
          room_count: hasRoomCount ? nextRoomCount : snapshot.room_count,
          remark: hasRemark ? nextRemark : snapshot.remark,
        },
      }))
      if (hasRoomCount) {
        setRequirements((prev) =>
          prev.map((item) => {
            if (item.id !== reqId) return item
            const updated = { ...item, room_count: nextRoomCount }
            return { ...updated, status: calcRequirementStatus(updated) }
          })
        )
      }
    } catch (err) {
      toast('更新失败', 'error')
      setRequirements((prev) =>
        prev.map((item) => {
          if (item.id !== reqId) return item
          return {
            ...item,
            room_type_need: snapshot.room_type_need,
            room_count: snapshot.room_count,
            remark: snapshot.remark,
            status: calcRequirementStatus({
              ...item,
              room_count: snapshot.room_count,
            }),
          }
        })
      )
    }
  }

  const openBookingModal = async (req: RoomRequirement) => {
    if ((req.room_count || 0) <= 0) {
      toast('请先填写房间需求数量', 'error')
      return
    }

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
      setAvailableHotels(res || [])
    } catch (err) {
      console.error('Failed to load hotels:', err)
    }

    setShowBookingModal(true)
  }

  const openEditBookingModal = async (req: RoomRequirement, booking: RoomBooking) => {
    if (booking.status === 'cancelled') {
      toast('已取消预订不可编辑', 'error')
      return
    }

    setEditingReq(req)
    setEditingBooking(booking)
    setBookingForm({
      hotel_id: booking.hotel_id,
      room_type_id: booking.room_type_id,
      room_count: booking.room_count,
      price_per_night: booking.price_per_night,
      confirmation_no: booking.confirmation_no || '',
      contact_person: booking.contact_person || '',
      contact_phone: booking.contact_phone || '',
      remark: booking.remark || '',
    })

    try {
      const res = await roomsApi.getAvailableHotels(req.stay_date, req.waypoint?.city || '')
      setAvailableHotels(res || [])
    } catch (err) {
      console.error('Failed to load hotels:', err)
    }

    setShowEditBookingModal(true)
  }

  const closeCreateBookingModal = () => {
    setShowBookingModal(false)
    setSelectedReq(null)
    setAvailableHotels([])
  }

  const closeEditBookingModal = () => {
    setShowEditBookingModal(false)
    setEditingReq(null)
    setEditingBooking(null)
    setAvailableHotels([])
  }

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedReq) return
    if (bookingForm.hotel_id <= 0 || bookingForm.room_type_id <= 0) {
      toast('请选择酒店和房型', 'error')
      return
    }
    if (bookingForm.room_count <= 0) {
      toast('房间数需大于 0', 'error')
      return
    }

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
      closeCreateBookingModal()
      loadRequirements()
    } catch (err) {
      toast('预订失败', 'error')
    }
  }

  const handleUpdateBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingBooking) return
    if (bookingForm.hotel_id <= 0 || bookingForm.room_type_id <= 0) {
      toast('请选择酒店和房型', 'error')
      return
    }
    if (bookingForm.room_count <= 0) {
      toast('房间数需大于 0', 'error')
      return
    }

    try {
      await roomsApi.updateBooking(editingBooking.id, {
        hotel_id: bookingForm.hotel_id,
        room_type_id: bookingForm.room_type_id,
        room_count: bookingForm.room_count,
        price_per_night: bookingForm.price_per_night,
        confirmation_no: bookingForm.confirmation_no,
        contact_person: bookingForm.contact_person,
        contact_phone: bookingForm.contact_phone,
        remark: bookingForm.remark,
      })
      closeEditBookingModal()
      loadRequirements()
    } catch (err) {
      toast('更新预订失败', 'error')
    }
  }

  const handleCancelBooking = async (bookingId: number) => {
    if (!await confirm({ message: '确定取消该预订？', danger: true })) return
    try {
      await roomsApi.cancelBooking(bookingId)
      loadRequirements()
    } catch (err) {
      toast('取消预订失败', 'error')
    }
  }

  const handleUpdateGroupStatus = async (status: TourGroup['status']) => {
    if (!group) return
    try {
      await tourGroupsApi.updateStatus(group.id, status)
      setGroup({ ...group, status })
      toast('状态已更新', 'success')
    } catch (err) {
      toast('状态更新失败', 'error')
    }
  }

  const openEditGroupModal = () => {
    if (!group) return
    setGroupForm({
      group_code: group.group_code || '',
      coordinator_id: group.coordinator_id || 0,
      driver_name: group.driver_name || '',
      driver_phone: group.driver_phone || '',
      guide_name: group.guide_name || '',
      guide_phone: group.guide_phone || '',
      people_count: group.people_count || 0,
      remark: group.remark || '',
    })
    setShowEditGroupModal(true)
  }

  const handleUpdateGroupInfo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!group) return
    try {
      await tourGroupsApi.update(group.id, {
        group_code: groupForm.group_code,
        coordinator_id: groupForm.coordinator_id,
        driver_name: groupForm.driver_name,
        driver_phone: groupForm.driver_phone,
        guide_name: groupForm.guide_name,
        guide_phone: groupForm.guide_phone,
        people_count: groupForm.people_count,
        remark: groupForm.remark,
      })
      setShowEditGroupModal(false)
      loadGroup()
      toast('团队信息已更新', 'success')
    } catch (err) {
      toast('更新团队信息失败', 'error')
    }
  }

  const applyGroupEditAI = (values: Record<string, unknown>) => {
    setGroupForm((prev) => ({
      ...prev,
      ...(typeof values.group_code === 'string' ? { group_code: values.group_code } : {}),
      ...(typeof values.coordinator_id === 'number' ? { coordinator_id: values.coordinator_id } : {}),
      ...(typeof values.driver_name === 'string' ? { driver_name: values.driver_name } : {}),
      ...(typeof values.driver_phone === 'string' ? { driver_phone: values.driver_phone } : {}),
      ...(typeof values.guide_name === 'string' ? { guide_name: values.guide_name } : {}),
      ...(typeof values.guide_phone === 'string' ? { guide_phone: values.guide_phone } : {}),
      ...(typeof values.people_count === 'number' ? { people_count: values.people_count } : {}),
      ...(typeof values.remark === 'string' ? { remark: values.remark } : {}),
    }))
  }

  const applyRequirementAI = (reqId: number, values: Record<string, unknown>) => {
    const patch: { room_type_need?: string; room_count?: number; remark?: string } = {}
    if (typeof values.room_type_need === 'string') patch.room_type_need = values.room_type_need
    if (typeof values.room_count === 'number') patch.room_count = values.room_count
    if (typeof values.remark === 'string') patch.remark = values.remark
    if (Object.keys(patch).length === 0) return

    setRequirements((prev) => prev.map((r) => (r.id === reqId ? { ...r, ...patch } : r)))
    handleUpdateRequirement(reqId, patch)
  }

  const applyBookingAI = (values: Record<string, unknown>) => {
    setBookingForm((prev) => ({
      ...prev,
      ...(typeof values.hotel_id === 'number' ? { hotel_id: values.hotel_id } : {}),
      ...(typeof values.room_type_id === 'number' ? { room_type_id: values.room_type_id } : {}),
      ...(typeof values.room_count === 'number' ? { room_count: values.room_count } : {}),
      ...(typeof values.price_per_night === 'number' ? { price_per_night: values.price_per_night } : {}),
      ...(typeof values.confirmation_no === 'string' ? { confirmation_no: values.confirmation_no } : {}),
      ...(typeof values.contact_person === 'string' ? { contact_person: values.contact_person } : {}),
      ...(typeof values.contact_phone === 'string' ? { contact_phone: values.contact_phone } : {}),
      ...(typeof values.remark === 'string' ? { remark: values.remark } : {}),
    }))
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
    return <span className={`badge whitespace-nowrap ${map[status] || 'badge-ghost'}`}>{label[status] || status}</span>
  }

  const getGroupStatusBadge = (status: string) => {
    const map: Record<string, string> = {
      planned: 'badge-ghost',
      confirmed: 'badge-primary',
      ongoing: 'badge-info',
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

  const getGroupStatusLabel = (status: TourGroup['status']) => {
    const label: Record<TourGroup['status'], string> = {
      planned: '计划中',
      confirmed: '已确认',
      ongoing: '进行中',
      completed: '已完成',
      cancelled: '已取消',
    }
    return label[status]
  }

  const formatDateCN = (date: string) => {
    const parts = date.split('-')
    if (parts.length !== 3) return date
    const month = Number(parts[1])
    const day = Number(parts[2])
    if (!month || !day) return date
    return `${month}月${day}日`
  }

  const buildHotelNoticeTexts = (targetHotelId?: number) => {
    type BookingLine = {
      date: string
      city: string
      roomText: string
    }
    type HotelBlock = {
      name: string
      lines: BookingLine[]
    }

    const hotelMap = new Map<number, HotelBlock>()
    requirements.forEach((req) => {
      (req.bookings || []).forEach((booking) => {
        if (booking.status === 'cancelled') return
        const hotelId = booking.hotel_id
        const hotelName = booking.hotel?.name || `酒店#${hotelId}`
        const roomTypeName = booking.room_type?.name || '房型待补充'
        const roomText = `${booking.room_count}${roomTypeName}`
        if (!hotelMap.has(hotelId)) {
          hotelMap.set(hotelId, {
            name: hotelName,
            lines: [],
          })
        }
        hotelMap.get(hotelId)!.lines.push({
          date: req.stay_date,
          city: req.waypoint?.city || '-',
          roomText,
        })
      })
    })

    if (hotelMap.size === 0) {
      return {
        confirmText: `暂无可发送的预订记录\n\n请先完成酒店预订后再生成通知模板。`,
        changeText: `暂无可发送的预订记录\n\n请先完成酒店预订后再生成变更模板。`,
      }
    }

    const guideInfo = `${group?.guide_name || '待补充'} ${group?.guide_phone || ''}`.trim()
    const confirmBlocks: string[] = []
    const changeBlocks: string[] = []

    hotelMap.forEach((hotel, hotelId) => {
      if (targetHotelId && targetHotelId > 0 && hotelId !== targetHotelId) return
      const lineMap = new Map<string, string[]>()
      hotel.lines.forEach((line) => {
        const key = `${line.date}|${line.city}`
        if (!lineMap.has(key)) lineMap.set(key, [])
        lineMap.get(key)!.push(line.roomText)
      })

      const detailLines = Array.from(lineMap.entries()).map(([key, rooms]) => {
        const [date, city] = key.split('|')
        return `${formatDateCN(date)}（${city}）, 用房: ${rooms.join(' + ')}`
      })

      confirmBlocks.push([
        `${hotel.name}:`,
        ...detailLines.map((line) => `\t${line}`),
        `团号：${group?.group_code || '待补充'}`,
        `导游：${guideInfo || '待补充'}`,
        `麻烦收到确认回复,谢谢`,
        `【待补充】付款方式、房价口径、司陪减免规则`,
      ].join('\n'))

      changeBlocks.push([
        `${hotel.name}:`,
        `团号：${group?.group_code || '待补充'}`,
        `导游：${guideInfo || '待补充'}`,
        `原订：`,
        `\t（待补充）`,
        `现麻烦变更为:`,
        ...detailLines.map((line) => `\t${line}`),
        `确认变更回复，谢谢`,
      ].join('\n'))
    })

    return {
      confirmText: confirmBlocks.join('\n\n'),
      changeText: changeBlocks.join('\n\n'),
    }
  }

  const bookedHotels = Array.from(
    requirements.flatMap((req) => (req.bookings || [])
      .filter((b) => b.status !== 'cancelled')
      .map((b) => ({ id: b.hotel_id, name: b.hotel?.name || `酒店#${b.hotel_id}` })))
      .reduce((map, item) => map.set(item.id, item), new Map<number, { id: number; name: string }>())
      .values()
  )

  const effectiveHotelId = selectedNoticeHotelId || bookedHotels[0]?.id || 0

  const generateHotelNotice = (mode: 'confirm' | 'change') => {
    const { confirmText, changeText } = buildHotelNoticeTexts(effectiveHotelId)
    const nextText = mode === 'confirm' ? confirmText : changeText
    setNoticeMode(mode)
    setShowHotelNotice(true)
    // 先清空旧内容，再填入新模板，避免残留
    setHotelNoticeText('')
    requestAnimationFrame(() => {
      setHotelNoticeText(nextText)
    })
  }

  if (!group) return <div>Loading...</div>

  return (
    <div className="space-y-6">
      {/* 团信息 */}
      <div className="card bg-base-200">
        <div className="card-body">
          <div className="flex flex-col gap-3 md:flex-row md:justify-between md:items-start">
            <div>
              <h1 className="text-2xl font-bold">{group.group_code}</h1>
              <p className="text-base-content/70">{group.route?.name}</p>
            </div>
            <div className="space-y-2 md:text-right">
              {getGroupStatusBadge(group.status)}
              <div className="flex flex-wrap gap-2 md:justify-end">
                <button
                  className="btn btn-sm btn-outline w-full sm:w-auto"
                  onClick={openEditGroupModal}
                >
                  编辑团队信息
                </button>
                <select
                  className="select select-bordered select-sm w-full sm:w-auto sm:min-w-36"
                  value={group.status}
                  onChange={(e) => handleUpdateGroupStatus(e.target.value as TourGroup['status'])}
                >
                  <option value="planned">{getGroupStatusLabel('planned')}</option>
                  <option value="confirmed">{getGroupStatusLabel('confirmed')}</option>
                  <option value="ongoing">{getGroupStatusLabel('ongoing')}</option>
                  <option value="completed">{getGroupStatusLabel('completed')}</option>
                  <option value="cancelled">{getGroupStatusLabel('cancelled')}</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mt-4">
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">总需求房间</div>
          <div className="stat-value text-primary">{roomSummary.need}</div>
        </div>
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">已预订房间</div>
          <div className="stat-value text-success">{roomSummary.booked}</div>
        </div>
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">待预订房间</div>
          <div className="stat-value text-warning">{roomSummary.pending}</div>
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
                        <div className="flex flex-wrap gap-2">
                          <button
                            className="btn btn-sm btn-primary"
                            onClick={() => openBookingModal(req)}
                          >
                            预订
                          </button>
                          <AIFormAssist
                            formType="room_requirement_update"
                            onApply={(values) => applyRequirementAI(req.id, values)}
                          />
                        </div>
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
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {requirements.flatMap(req =>
                    (req.bookings || []).map((booking) => (
                      <tr key={booking.id}>
                        <td>{req.waypoint?.city || '-'}</td>
                        <td>{booking.hotel?.name || '-'}</td>
                        <td>{booking.room_type?.name || '-'}</td>
                        <td>{booking.room_count}间</td>
                        <td>¥{(booking.price_per_night / 100).toFixed(2)}/晚</td>
                        <td>{booking.confirmation_no || '-'}</td>
                        <td>{booking.contact_person || '-'}{booking.contact_phone ? ` ${booking.contact_phone}` : ''}</td>
                        <td>
                          <div className="flex gap-2">
                            <button
                              className="btn btn-xs btn-ghost btn-primary"
                              onClick={() => openEditBookingModal(req, booking)}
                              disabled={booking.status === 'cancelled'}
                            >
                              编辑
                            </button>
                            <button
                              className="btn btn-xs btn-error btn-ghost"
                              onClick={() => handleCancelBooking(booking.id)}
                              disabled={booking.status === 'cancelled'}
                            >
                              取消
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

          <div className="divider">酒店通知模板</div>
          <div className="flex gap-2 flex-wrap items-end">
            <div className="form-control w-full sm:w-auto sm:min-w-60">
              <label className="label"><span className="label-text">选择酒店</span></label>
              <select
                className="select select-bordered select-sm"
                value={effectiveHotelId}
                onChange={(e) => setSelectedNoticeHotelId(Number(e.target.value) || 0)}
              >
                {bookedHotels.length === 0 ? (
                  <option value={0}>暂无已预订酒店</option>
                ) : (
                  bookedHotels.map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))
                )}
              </select>
            </div>
            <button
              className="btn btn-sm btn-outline"
              onClick={() => generateHotelNotice('confirm')}
              disabled={bookedHotels.length === 0}
            >
              确认文本
            </button>
            <button
              className="btn btn-sm btn-outline"
              onClick={() => generateHotelNotice('change')}
              disabled={bookedHotels.length === 0}
            >
              变更文本
            </button>
          </div>
          {showHotelNotice && (
            <div className="form-control mt-4">
              <label className="label">
                <span className="label-text font-medium">
                  {noticeMode === 'confirm' ? '确认信息' : '变更请求'}（当前酒店）
                </span>
              </label>
              <textarea
                className="textarea textarea-bordered h-72 font-mono text-xs"
                value={hotelNoticeText}
                onChange={(e) => setHotelNoticeText(e.target.value)}
              />
            </div>
          )}
          </div>
        )}
      </div>

      {/* 预订模态框 */}
      {showBookingModal && selectedReq && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">
              预订房间 - {selectedReq.waypoint?.city || '-'} · {selectedReq.stay_date}
            </h3>
            <form onSubmit={handleCreateBooking} className="space-y-4 mt-4">
              <AIFormAssist
                formType="room_booking_upsert"
                options={{
                  hotels: availableHotels.map((h) => ({ id: h.id, name: h.name })),
                  room_types: availableHotels.flatMap((h) => (h.room_types ?? []).map((rt) => ({ id: rt.id, name: rt.name }))),
                }}
                onApply={applyBookingAI}
              />
              <div className="form-control">
                <label className="label"><span className="label-text">选择酒店</span></label>
                <select
                  className="select select-bordered"
                  value={bookingForm.hotel_id}
                  onChange={(e) => {
                    const hotelId = Number(e.target.value) || 0
                    setBookingForm({ ...bookingForm, hotel_id: hotelId, room_type_id: 0, price_per_night: 0 })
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
                      const rtId = Number(e.target.value) || 0
                      const hotel = availableHotels.find(h => h.id === bookingForm.hotel_id)
                      const rt = hotel?.room_types?.find((r) => r.id === rtId)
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
                      ?.room_types?.map((rt) => (
                        <option key={rt.id} value={rt.id}>
                          {rt.name} - ¥{(rt.price / 100).toFixed(2)}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  <label className="label"><span className="label-text">每晚价格（参考可改）</span></label>
                  <input
                    type="number"
                    className="input input-bordered"
                    value={bookingForm.price_per_night}
                    onChange={(e) => setBookingForm({ ...bookingForm, price_per_night: parseInt(e.target.value) || 0 })}
                    min={0}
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                <button type="button" className="btn" onClick={closeCreateBookingModal}>取消</button>
                <button type="submit" className="btn btn-primary">确认预订</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={closeCreateBookingModal}></div>
        </div>
      )}

      {/* 编辑预订模态框 */}
      {showEditBookingModal && editingReq && editingBooking && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">
              编辑预订 - {editingReq.waypoint?.city || '-'} · {editingReq.stay_date}
            </h3>
            <form onSubmit={handleUpdateBooking} className="space-y-4 mt-4">
              <AIFormAssist
                formType="room_booking_upsert"
                options={{
                  hotels: availableHotels.map((h) => ({ id: h.id, name: h.name })),
                  room_types: availableHotels.flatMap((h) => (h.room_types ?? []).map((rt) => ({ id: rt.id, name: rt.name }))),
                }}
                onApply={applyBookingAI}
              />
              <div className="form-control">
                <label className="label"><span className="label-text">选择酒店</span></label>
                <select
                  className="select select-bordered"
                  value={bookingForm.hotel_id}
                  onChange={(e) => {
                    const hotelId = Number(e.target.value) || 0
                    setBookingForm({ ...bookingForm, hotel_id: hotelId, room_type_id: 0, price_per_night: 0 })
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
                      const rtId = Number(e.target.value) || 0
                      const hotel = availableHotels.find(h => h.id === bookingForm.hotel_id)
                      const rt = hotel?.room_types?.find((r) => r.id === rtId)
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
                      ?.room_types?.map((rt) => (
                        <option key={rt.id} value={rt.id}>
                          {rt.name} - ¥{(rt.price / 100).toFixed(2)}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  <label className="label"><span className="label-text">每晚价格（参考可改）</span></label>
                  <input
                    type="number"
                    className="input input-bordered"
                    value={bookingForm.price_per_night}
                    onChange={(e) => setBookingForm({ ...bookingForm, price_per_night: parseInt(e.target.value) || 0 })}
                    min={0}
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                <button type="button" className="btn" onClick={closeEditBookingModal}>取消</button>
                <button type="submit" className="btn btn-primary">保存</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={closeEditBookingModal}></div>
        </div>
      )}

      {showEditGroupModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">编辑团队信息</h3>
            <form onSubmit={handleUpdateGroupInfo} className="space-y-4 mt-4">
              <AIFormAssist
                formType="tour_group_update"
                options={{
                  coordinators: coordinators.map((c) => ({ id: c.id, name: c.name })),
                }}
                onApply={applyGroupEditAI}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">团号 *</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={groupForm.group_code}
                    onChange={(e) => setGroupForm({ ...groupForm, group_code: e.target.value })}
                    required
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">计调</span></label>
                  <select
                    className="select select-bordered"
                    value={groupForm.coordinator_id}
                    onChange={(e) => setGroupForm({ ...groupForm, coordinator_id: Number(e.target.value) || 0 })}
                  >
                    <option value={0}>请选择计调</option>
                    {coordinators.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">司机</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={groupForm.driver_name}
                    onChange={(e) => setGroupForm({ ...groupForm, driver_name: e.target.value })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">司机电话</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={groupForm.driver_phone}
                    onChange={(e) => setGroupForm({ ...groupForm, driver_phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-control">
                  <label className="label"><span className="label-text">导游</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={groupForm.guide_name}
                    onChange={(e) => setGroupForm({ ...groupForm, guide_name: e.target.value })}
                  />
                </div>
                <div className="form-control">
                  <label className="label"><span className="label-text">导游电话</span></label>
                  <input
                    type="text"
                    className="input input-bordered"
                    value={groupForm.guide_phone}
                    onChange={(e) => setGroupForm({ ...groupForm, guide_phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-control">
                <label className="label"><span className="label-text">人数</span></label>
                <input
                  type="number"
                  className="input input-bordered"
                  value={groupForm.people_count}
                  onChange={(e) => setGroupForm({ ...groupForm, people_count: Number(e.target.value) || 0 })}
                  min={0}
                />
              </div>

              <div className="form-control">
                <label className="label"><span className="label-text">备注</span></label>
                <textarea
                  className="textarea textarea-bordered"
                  value={groupForm.remark}
                  onChange={(e) => setGroupForm({ ...groupForm, remark: e.target.value })}
                />
              </div>

              <div className="modal-action">
                <button type="button" className="btn" onClick={() => setShowEditGroupModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">保存</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowEditGroupModal(false)}></div>
        </div>
      )}
    </div>
  )
}
