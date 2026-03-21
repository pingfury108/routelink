import * as XLSX from 'xlsx'
import { hotelsApi, routesApi, coordinatorsApi, tourGroupsApi, roomsApi } from '../api'

export type ExportSheet = 'hotels' | 'room_types' | 'coordinators' | 'routes' | 'waypoints' | 'tour_groups' | 'bookings'

export const SHEET_LABELS: Record<ExportSheet, string> = {
  hotels: '酒店',
  room_types: '房型',
  coordinators: '计调',
  routes: '路线',
  waypoints: '途径点',
  tour_groups: '旅行团',
  bookings: '预订记录',
}

export async function exportToExcel(sheets: ExportSheet[]) {
  const wb = XLSX.utils.book_new()

  // 并行拉取基础数据
  const [hotelsRes, coordinatorsRes, routesRes, tourGroupsRes] = await Promise.all([
    sheets.some(s => s === 'hotels' || s === 'room_types')
      ? hotelsApi.list({ page_size: 1000 })
      : Promise.resolve(null),
    sheets.includes('coordinators')
      ? coordinatorsApi.list()
      : Promise.resolve(null),
    sheets.some(s => s === 'routes' || s === 'waypoints')
      ? routesApi.list({ page_size: 1000 })
      : Promise.resolve(null),
    sheets.includes('tour_groups')
      ? tourGroupsApi.list({ page_size: 1000 })
      : Promise.resolve(null),
  ])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hotels = (hotelsRes as any)?.data || []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const coordinators = (coordinatorsRes as any)?.data || []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const routes = (routesRes as any)?.data || []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tourGroups = (tourGroupsRes as any)?.data || []

  if (sheets.includes('hotels')) {
    const rows = hotels.map((h: { id: number; name: string; city: string; address?: string; contact_name?: string; contact_phone?: string }) => ({
      ID: h.id,
      名称: h.name,
      城市: h.city,
      地址: h.address || '',
      联系人: h.contact_name || '',
      联系电话: h.contact_phone || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.hotels)
  }

  if (sheets.includes('room_types')) {
    const allRoomTypes: object[] = []
    for (const hotel of hotels) {
      const res = await hotelsApi.listRoomTypes(hotel.id)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rts = (res as any)?.data || []
      for (const rt of rts) {
        allRoomTypes.push({
          酒店: hotel.name,
          房型: rt.name,
          底价: (rt.base_price / 100).toFixed(2),
          容纳人数: rt.capacity,
          描述: rt.description || '',
        })
      }
    }
    const ws = XLSX.utils.json_to_sheet(allRoomTypes)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.room_types)
  }

  if (sheets.includes('coordinators')) {
    const rows = coordinators.map((c: { id: number; name: string; phone?: string }) => ({
      ID: c.id,
      姓名: c.name,
      电话: c.phone || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.coordinators)
  }

  if (sheets.includes('routes')) {
    const rows = routes.map((r: { id: number; name: string; description?: string; total_days: number }) => ({
      ID: r.id,
      名称: r.name,
      描述: r.description || '',
      总天数: r.total_days,
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.routes)
  }

  if (sheets.includes('waypoints')) {
    const rows: object[] = []
    for (const r of routes) {
      for (const wp of r.waypoints || []) {
        rows.push({
          路线: r.name,
          城市: wp.city,
          第几天: wp.day_num,
          住晚数: wp.nights,
          顺序: wp.sort_order,
        })
      }
    }
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.waypoints)
  }

  if (sheets.includes('tour_groups')) {
    const rows = tourGroups.map((g: {
      id: number; group_code: string; start_date: string; end_date?: string;
      people_count: number; driver_name?: string; driver_phone?: string;
      guide_name?: string; guide_phone?: string; remark?: string;
      route?: { name: string }; coordinator?: { name: string }
    }) => ({
      ID: g.id,
      团号: g.group_code,
      路线: g.route?.name || '',
      计调: g.coordinator?.name || '',
      出发日期: g.start_date,
      结束日期: g.end_date || '',
      人数: g.people_count,
      司机: g.driver_name || '',
      司机电话: g.driver_phone || '',
      导游: g.guide_name || '',
      导游电话: g.guide_phone || '',
      备注: g.remark || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.tour_groups)
  }

  if (sheets.includes('bookings')) {
    const bookings = await roomsApi.listBookingsByDateRange('2000-01-01', '2099-12-31')
    const rows = bookings.map((b: {
      id: number; check_in_date: string; check_out_date: string;
      room_count: number; price_per_night: number; total_price: number; remark?: string;
      hotel?: { name: string }; room_type?: { name: string };
      room_requirement?: { tour_group?: { group_code: string } }
    }) => ({
      ID: b.id,
      团号: b.room_requirement?.tour_group?.group_code || '',
      酒店: b.hotel?.name || '',
      房型: b.room_type?.name || '',
      入住日期: b.check_in_date,
      离店日期: b.check_out_date,
      间数: b.room_count,
      每晚价格: (b.price_per_night / 100).toFixed(2),
      合计: (b.total_price / 100).toFixed(2),
      备注: b.remark || '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, SHEET_LABELS.bookings)
  }

  const date = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `routelink_export_${date}.xlsx`)
}
