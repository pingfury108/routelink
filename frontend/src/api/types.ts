// 酒店
export interface Hotel {
  id: number
  name: string
  city: string
  address?: string
  contact_name?: string
  contact_phone?: string
  created_at: string
  updated_at: string
}

export interface RoomType {
  id: number
  hotel_id: number
  name: string
  base_price: number
  capacity: number
  description?: string
}

export interface AvailableRoomType {
  id: number
  name: string
  price: number
}

export interface AvailableHotel {
  id: number
  name: string
  room_types: AvailableRoomType[]
}

// 路线
export interface Route {
  id: number
  name: string
  description?: string
  total_days: number
  created_at: string
  updated_at: string
  waypoints?: Waypoint[]
}

export interface Waypoint {
  id?: number
  route_id?: number
  city: string
  day_num: number
  nights: number
  sort_order: number
  description?: string
}

// 计调
export interface Coordinator {
  id: number
  name: string
  phone?: string
}

// 旅行团
export interface TourGroup {
  id: number
  group_code: string
  route_id: number
  coordinator_id: number
  start_date: string  // YYYY-MM-DD
  end_date?: string   // YYYY-MM-DD
  driver_name?: string
  driver_phone?: string
  guide_name?: string
  guide_phone?: string
  people_count: number
  remark?: string
  route?: Route
  coordinator?: Coordinator
}

// 房间需求
export interface RoomRequirement {
  id: number
  tour_group_id: number
  waypoint_id: number
  stay_date: string
  room_type_need?: string
  room_count: number
  status: 'pending' | 'partial' | 'booked'
  remark?: string
  waypoint?: Waypoint  // 关联途径点获取 city/nights
  bookings?: RoomBooking[]
}

// 房间预订
export interface RoomBooking {
  id: number
  room_requirement_id: number
  hotel_id: number
  room_type_id: number
  room_count: number
  price_per_night: number
  total_price: number
  check_in_date: string
  check_out_date: string
  remark?: string
  hotel?: Hotel
  room_type?: RoomType
  room_requirement?: { tour_group?: { group_code: string } }
}

// 统计
export interface DayGroupInfo {
  group_code: string
  route_name: string
}

export interface DailyHotelNeed {
  date: string
  city: string
  total_groups: number
  total_rooms: number
  booked_rooms: number
  pending_rooms: number
}

export interface DailyGroupRoomStatus {
  id: number
  group_code: string
  route_id: number
  coordinator_id: number
  start_date: string
  end_date?: string
  people_count: number
  remark?: string
  route?: Route
  coordinator?: Coordinator
  total_rooms: number
  booked_rooms: number
  pending_rooms: number
  requirements: Array<{
    id: number
    stay_date: string
    room_count: number
    status: RoomRequirement['status']
    waypoint?: Waypoint
    bookings: RoomBooking[]
  }>
}

export type BookingStatsView = 'hotel' | 'group' | 'route'

export interface BookingStatsRow {
  dimension_id: number
  dimension_name: string
  booking_count: number
  rooms: number
  room_nights: number
  amount: number
}

export interface BookingStatsTotal {
  booking_count: number
  rooms: number
  room_nights: number
  amount: number
}

export interface FormAssistOption {
  id: number
  name: string
}

export interface FormAssistContext {
  locale?: string
  timezone?: string
  options?: Record<string, FormAssistOption[]>
  extra?: Record<string, unknown>
}

export interface FormAssistParseRequest {
  form_type: string
  text: string
  context?: FormAssistContext
}

export interface FormAssistParseResponse {
  values: Record<string, unknown>
  missing_fields: string[]
  confidence: number
  warnings: string[]
}
