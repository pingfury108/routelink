import { Fragment, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { tourGroupsApi, roomsApi, coordinatorsApi, type AvailableHotel, type TourGroup, type RoomRequirement, type Coordinator } from '../api'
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
  type RowBookingDraft = {
    hotel_id: number
    room_type_id: number
    room_count: number
    price_per_night: number
  }

  const [bookingDrafts, setBookingDrafts] = useState<Record<number, RowBookingDraft>>({})
  const [availableHotelsByReq, setAvailableHotelsByReq] = useState<Record<number, AvailableHotel[]>>({})
  const [savingBookingReqId, setSavingBookingReqId] = useState<number | null>(null)
  const [expandedReqIds, setExpandedReqIds] = useState<Record<number, boolean>>({})
  const [editingBookingId, setEditingBookingId] = useState<number | null>(null)
  const [editingBookingDraft, setEditingBookingDraft] = useState<{ room_count: number; price_per_night: number; remark: string }>({ room_count: 1, price_per_night: 0, remark: '' })
  const [reqDrafts, setReqDrafts] = useState<Record<number, { room_count: number; remark: string }>>({})
  const [loading, setLoading] = useState(true)
  const [showEditGroupModal, setShowEditGroupModal] = useState(false)
  const [showHotelNotice, setShowHotelNotice] = useState(false)
  const [noticeMode, setNoticeMode] = useState<'confirm' | 'change'>('confirm')
  const [selectedNoticeHotelId, setSelectedNoticeHotelId] = useState(0)
  const [hotelNoticeText, setHotelNoticeText] = useState('')
  const [groupForm, setGroupForm] = useState({
    group_code: '',
    start_date: '',
    coordinator_id: 0,
    driver_name: '',
    driver_phone: '',
    guide_name: '',
    guide_phone: '',
    people_count: 0,
    remark: '',
  })

  const roomSummaryBase = requirements.reduce((acc, req) => {
    const booked = (req.bookings || []).reduce((sum, b) => sum + b.room_count, 0)
    const need = Math.max(req.room_count || 0, booked)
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

  // 酒店加载后：仅一个可选酒店时自动选中，并优先选"标间"房型
  useEffect(() => {
    if (Object.keys(availableHotelsByReq).length === 0) return
    setBookingDrafts((prev) => {
      const next = { ...prev }
      let changed = false
      Object.entries(availableHotelsByReq).forEach(([reqIdStr, hotels]) => {
        const reqId = Number(reqIdStr)
        const draft = next[reqId]
        if (!draft || draft.hotel_id > 0) return
        if (hotels.length !== 1) return
        const hotel = hotels[0]
        const roomTypes = hotel.room_types || []
        const rt = roomTypes.find((r) => r.name.includes('标间')) || roomTypes[0]
        next[reqId] = {
          ...draft,
          hotel_id: hotel.id,
          room_type_id: rt?.id || 0,
          price_per_night: rt?.price || 0,
        }
        changed = true
      })
      return changed ? next : prev
    })
  }, [availableHotelsByReq])

  // 当团队人数和需求草稿都就绪后，对 room_count=0 的条目自动填入 ceil(人数/2)
  useEffect(() => {
    if (!group || group.people_count <= 0) return
    const suggested = Math.ceil(group.people_count / 2)
    setReqDrafts((prev) => {
      const next = { ...prev }
      let changed = false
      Object.entries(next).forEach(([k, v]) => {
        if (v.room_count === 0) {
          next[Number(k)] = { ...v, room_count: suggested }
          changed = true
        }
      })
      return changed ? next : prev
    })
  }, [group, requirements])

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
      const bookingInit: Record<number, RowBookingDraft> = {}
      list.forEach((item) => {
        bookingInit[item.id] = toDraft(item)
      })
      setBookingDrafts(bookingInit)
      const reqDraftInit: Record<number, { room_count: number; remark: string }> = {}
      list.forEach((item) => {
        reqDraftInit[item.id] = { room_count: item.room_count, remark: item.remark || '' }
      })
      setReqDrafts(reqDraftInit)
      await loadAvailableHotelsForRequirements(list)
    } catch (err) {
      console.error('Failed to load requirements:', err)
    } finally {
      setLoading(false)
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

  function toDraft(req: RoomRequirement): RowBookingDraft {
    return {
      hotel_id: 0,
      room_type_id: 0,
      room_count: req.room_count > 0 ? req.room_count : 1,
      price_per_night: 0,
    }
  }

  const getCheckOutDate = (req: RoomRequirement) => {
    return new Date(
      new Date(req.stay_date).getTime() + (req.waypoint?.nights || 1) * 24 * 60 * 60 * 1000
    ).toISOString().split('T')[0]
  }

  async function loadAvailableHotelsForRequirements(list: RoomRequirement[]) {
    const keyToHotels = new Map<string, AvailableHotel[]>()
    const reqToKey = new Map<number, string>()
    const keys = new Set<string>()
    list.forEach((req) => {
      const city = req.waypoint?.city || ''
      const key = `${req.stay_date}|${city}`
      reqToKey.set(req.id, key)
      keys.add(key)
    })

    await Promise.all(
      Array.from(keys).map(async (key) => {
        const [date, city] = key.split('|')
        try {
          const hotels = await roomsApi.getAvailableHotels(date, city)
          keyToHotels.set(key, hotels || [])
        } catch {
          keyToHotels.set(key, [])
        }
      })
    )

    const next: Record<number, AvailableHotel[]> = {}
    list.forEach((req) => {
      const key = reqToKey.get(req.id) || ''
      next[req.id] = keyToHotels.get(key) || []
    })
    setAvailableHotelsByReq(next)
  }

  const updateBookingDraft = (reqId: number, patch: Partial<RowBookingDraft>) => {
    setBookingDrafts((prev) => ({
      ...prev,
      [reqId]: {
        ...(prev[reqId] || {
          booking_id: 0,
          hotel_id: 0,
          room_type_id: 0,
          room_count: 1,
          price_per_night: 0,
        }),
        ...patch,
      },
    }))
  }

  const handleSaveBookingInline = async (req: RoomRequirement) => {
    const draft = bookingDrafts[req.id]
    if (!draft) return
    if (draft.hotel_id <= 0 || draft.room_type_id <= 0) {
      toast('请选择酒店和房型', 'error')
      return
    }
    if (draft.room_count <= 0) {
      toast('预订房间数需大于 0', 'error')
      return
    }
    if (draft.price_per_night <= 0) {
      toast('每晚价格需大于 0', 'error')
      return
    }

    setSavingBookingReqId(req.id)
    try {
      await roomsApi.createBooking({
        room_requirement_id: req.id,
        hotel_id: draft.hotel_id,
        room_type_id: draft.room_type_id,
        room_count: draft.room_count,
        price_per_night: draft.price_per_night,
        check_in_date: req.stay_date,
        check_out_date: getCheckOutDate(req),
      })
      await loadRequirements()
      updateBookingDraft(req.id, toDraft(req))
      toast('预订已保存', 'success')
    } catch (err) {
      toast('保存预订失败', 'error')
    } finally {
      setSavingBookingReqId(null)
    }
  }

  const handleCancelBookingInline = async (req: RoomRequirement, bookingId: number) => {
    if (!await confirm({ message: '确定取消这条预订？', danger: true })) return
    setSavingBookingReqId(req.id)
    try {
      await roomsApi.cancelBooking(bookingId)
      await loadRequirements()
      toast('预订已取消', 'success')
    } catch (err) {
      toast('取消预订失败', 'error')
    } finally {
      setSavingBookingReqId(null)
    }
  }

  const handleBlurReq = async (reqId: number) => {
    const draft = reqDrafts[reqId]
    if (!draft) return
    const original = requirements.find((r) => r.id === reqId)
    if (original && original.room_count === draft.room_count && (original.remark || '') === draft.remark) return
    try {
      await tourGroupsApi.updateRoomRequirement(reqId, { room_count: draft.room_count, remark: draft.remark })
      await loadRequirements()
    } catch {
      toast('更新需求失败', 'error')
    }
  }

  const handleSaveEditBooking = async (reqId: number, bookingId: number) => {
    setSavingBookingReqId(reqId)
    try {
      await roomsApi.updateBooking(bookingId, {
        room_count: editingBookingDraft.room_count,
        price_per_night: editingBookingDraft.price_per_night,
        remark: editingBookingDraft.remark,
      })
      setEditingBookingId(null)
      await loadRequirements()
      toast('预订已更新', 'success')
    } catch (err) {
      toast('更新预订失败', 'error')
    } finally {
      setSavingBookingReqId(null)
    }
  }

  const toggleExpandReq = (reqId: number) => {
    setExpandedReqIds((prev) => ({ ...prev, [reqId]: !prev[reqId] }))
  }

  const openEditGroupModal = () => {
    if (!group) return
    setGroupForm({
      group_code: group.group_code || '',
      start_date: group.start_date || '',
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
      if (groupForm.start_date && groupForm.start_date !== group.start_date) {
        await tourGroupsApi.reschedule(group.id, groupForm.start_date)
      }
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
      loadRequirements()
      toast('团队信息已更新', 'success')
    } catch (err) {
      toast('更新团队信息失败', 'error')
    }
  }

  const applyGroupEditAI = (values: Record<string, unknown>) => {
    setGroupForm((prev) => ({
      ...prev,
      ...(typeof values.group_code === 'string' ? { group_code: values.group_code } : {}),
      ...(typeof values.start_date === 'string' ? { start_date: values.start_date } : {}),
      ...(typeof values.coordinator_id === 'number' ? { coordinator_id: values.coordinator_id } : {}),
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
              <div className="flex flex-wrap gap-2 md:justify-end">
                <button
                  className="btn btn-sm btn-outline w-full sm:w-auto"
                  onClick={openEditGroupModal}
                >
                  编辑团队信息
                </button>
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
              <table className="table w-full">
                <colgroup>
                  <col /><col /><col className="w-14" /><col className="w-16" /><col />
                  <col /><col /><col className="w-16" /><col className="w-20" />
                  <col className="w-36" />
                </colgroup>
                <thead>
                  <tr>
                    <th>城市</th>
                    <th>入住日期</th>
                    <th>晚数</th>
                    <th>需求间数</th>
                    <th>备注</th>
                    <th>状态</th>
                    <th>酒店</th>
                    <th>房型</th>
                    <th>预订间数</th>
                    <th>价格/晚</th>
                    <th className="!text-center">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {requirements.map((req) => {
                    const rowHotels = availableHotelsByReq[req.id] || []
                    const draft = bookingDrafts[req.id] || toDraft(req)
                    const selectedHotel = rowHotels.find((h) => h.id === draft.hotel_id)
                    const rowRoomTypes = selectedHotel?.room_types || []
                    const activeBookings = req.bookings || []
                    const isExpanded = !!expandedReqIds[req.id]
                    return (
                      <Fragment key={req.id}>
                        <tr key={req.id}>
                          <td className="font-medium whitespace-nowrap">{req.waypoint?.city || '-'}</td>
                          <td className="whitespace-nowrap">{req.stay_date}</td>
                          <td>{req.waypoint?.nights || 1}晚</td>
                          <td>
                            <input
                              type="number"
                              className="input input-bordered input-sm w-14"
                              value={reqDrafts[req.id]?.room_count ?? req.room_count}
                              onChange={(e) => setReqDrafts((d) => ({ ...d, [req.id]: { ...d[req.id], room_count: parseInt(e.target.value) || 0 } }))}
                              onBlur={() => handleBlurReq(req.id)}
                              min={0}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="input input-bordered input-sm w-full"
                              value={reqDrafts[req.id]?.remark ?? req.remark ?? ''}
                              onChange={(e) => setReqDrafts((d) => ({ ...d, [req.id]: { ...d[req.id], remark: e.target.value } }))}
                              onBlur={() => handleBlurReq(req.id)}
                              placeholder="备注"
                            />
                          </td>
                          <td>{getStatusBadge(req.status)}</td>
                          <td className="border-l border-base-300">
                            <select
                              className="select select-bordered select-sm w-32"
                              value={draft.hotel_id}
                              onChange={(e) => {
                                const hotelId = Number(e.target.value) || 0
                                updateBookingDraft(req.id, {
                                  hotel_id: hotelId,
                                  room_type_id: 0,
                                  price_per_night: 0,
                                })
                              }}
                            >
                              <option value={0}>选择酒店</option>
                              {rowHotels.map((h) => (
                                <option key={h.id} value={h.id}>{h.name}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              className="select select-bordered select-sm w-32"
                              value={draft.room_type_id}
                              onChange={(e) => {
                                const roomTypeId = Number(e.target.value) || 0
                                const roomType = rowRoomTypes.find((rt) => rt.id === roomTypeId)
                                updateBookingDraft(req.id, {
                                  room_type_id: roomTypeId,
                                  price_per_night: roomType?.price || draft.price_per_night || 0,
                                })
                              }}
                              disabled={draft.hotel_id <= 0}
                            >
                              <option value={0}>选择房型</option>
                              {rowRoomTypes.map((rt) => (
                                <option key={rt.id} value={rt.id}>
                                  {rt.name} - ¥{(rt.price / 100).toFixed(2)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                          <input
                            type="number"
                            className="input input-bordered input-sm w-16"
                            value={draft.room_count}
                            onChange={(e) => updateBookingDraft(req.id, { room_count: parseInt(e.target.value) || 0 })}
                            min={1}
                          />
                          </td>
                          <td>
                          <input
                            type="number"
                            className="input input-bordered input-sm w-20"
                            value={draft.price_per_night}
                            onChange={(e) => updateBookingDraft(req.id, { price_per_night: parseInt(e.target.value) || 0 })}
                            min={0}
                          />
                        </td>
                        <td>
                          <div className="flex flex-col items-center gap-1 min-w-28">
                            <button
                              className="btn btn-xs btn-primary w-28 justify-center whitespace-nowrap"
                              onClick={() => handleSaveBookingInline(req)}
                              disabled={savingBookingReqId === req.id}
                            >
                              新增预订
                            </button>
                            <button
                              className="btn btn-xs btn-ghost w-28 justify-center whitespace-nowrap"
                              onClick={() => toggleExpandReq(req.id)}
                            >
                              {isExpanded ? '收起列表' : `查看列表（${activeBookings.length}）`}
                            </button>
                          </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`${req.id}-expanded`}>
                            <td colSpan={11} className="!p-0">
                              {activeBookings.length === 0 ? (
                                <div className="text-sm text-base-content/70 py-2 px-4">暂无预订记录</div>
                              ) : (
                                <div>
                                  <table className="table table-xs w-full [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 [&_th:last-child]:pr-4 [&_td:last-child]:pr-4">
                                    <colgroup>
                                      <col /><col /><col /><col />
                                      <col />
                                      <col className="w-36" />
                                    </colgroup>
                                    <thead>
                                      <tr>
                                        <th>酒店</th>
                                        <th>房型</th>
                                        <th>间数</th>
                                        <th>价格/晚</th>
                                        <th>备注</th>
                                        <th className="!text-center">操作</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {activeBookings.map((booking) => (
                                        <tr key={booking.id}>
                                          <td>{booking.hotel?.name || '-'}</td>
                                          <td>{booking.room_type?.name || '-'}</td>
                                          {editingBookingId === booking.id ? (
                                            <>
                                              <td>
                                                <input
                                                  type="number"
                                                  className="input input-bordered input-xs w-16"
                                                  value={editingBookingDraft.room_count}
                                                  onChange={(e) => setEditingBookingDraft((d) => ({ ...d, room_count: parseInt(e.target.value) || 1 }))}
                                                  min={1}
                                                />
                                              </td>
                                              <td>
                                                <input
                                                  type="number"
                                                  className="input input-bordered input-xs w-20"
                                                  value={editingBookingDraft.price_per_night}
                                                  onChange={(e) => setEditingBookingDraft((d) => ({ ...d, price_per_night: parseInt(e.target.value) || 0 }))}
                                                  min={0}
                                                />
                                              </td>
                                              <td>
                                                <input
                                                  type="text"
                                                  className="input input-bordered input-xs w-28"
                                                  value={editingBookingDraft.remark}
                                                  onChange={(e) => setEditingBookingDraft((d) => ({ ...d, remark: e.target.value }))}
                                                  placeholder="备注"
                                                />
                                              </td>
                                              <td>
                                                <div className="flex gap-1 justify-center">
                                                  <button
                                                    className="btn btn-xs btn-primary"
                                                    onClick={() => handleSaveEditBooking(req.id, booking.id)}
                                                    disabled={savingBookingReqId === req.id}
                                                  >
                                                    保存
                                                  </button>
                                                  <button
                                                    className="btn btn-xs btn-ghost"
                                                    onClick={() => setEditingBookingId(null)}
                                                  >
                                                    取消
                                                  </button>
                                                </div>
                                              </td>
                                            </>
                                          ) : (
                                            <>
                                              <td>{booking.room_count}</td>
                                              <td>¥{(booking.price_per_night / 100).toFixed(2)}</td>
                                              <td className="text-base-content/70">{booking.remark || '-'}</td>
                                              <td>
                                                <div className="flex gap-1 justify-center">
                                                  <button
                                                    className="btn btn-xs btn-ghost"
                                                    onClick={() => {
                                                      setEditingBookingId(booking.id)
                                                      setEditingBookingDraft({
                                                        room_count: booking.room_count,
                                                        price_per_night: booking.price_per_night,
                                                        remark: booking.remark || '',
                                                      })
                                                    }}
                                                    disabled={savingBookingReqId === req.id}
                                                  >
                                                    编辑
                                                  </button>
                                                  <button
                                                    className="btn btn-xs btn-error btn-ghost"
                                                    onClick={() => handleCancelBookingInline(req, booking.id)}
                                                    disabled={savingBookingReqId === req.id}
                                                  >
                                                    取消
                                                  </button>
                                                </div>
                                              </td>
                                            </>
                                          )}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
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
                  <label className="label"><span className="label-text">出发日期 *</span></label>
                  <input
                    type="date"
                    className="input input-bordered"
                    value={groupForm.start_date}
                    onChange={(e) => setGroupForm({ ...groupForm, start_date: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
