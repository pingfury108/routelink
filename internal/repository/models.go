package repository

import (
	"time"
)

// ==================== 基础实体 ====================

// Hotel 酒店
type Hotel struct {
	ID           int       `xorm:"'id' pk autoincr" json:"id"`
	Name         string    `xorm:"'name' notnull" json:"name" binding:"required"`
	City         string    `xorm:"'city' notnull index" json:"city" binding:"required"` // 城市名
	Address      string    `xorm:"'address'" json:"address"`
	ContactName  string    `xorm:"'contact_name'" json:"contact_name"`
	ContactPhone string    `xorm:"'contact_phone'" json:"contact_phone"`
	Status       string    `xorm:"'status' default 'active'" json:"status"` // active, inactive
	CreatedAt    time.Time `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt    time.Time `xorm:"'updated_at' updated" json:"updated_at"`
}

func (Hotel) TableName() string {
	return "hotels"
}

// RoomType 酒店房间类型
type RoomType struct {
	ID          int       `xorm:"'id' pk autoincr" json:"id"`
	HotelID     int       `xorm:"'hotel_id' notnull index" json:"hotel_id"`
	Name        string    `xorm:"'name' notnull" json:"name" binding:"required"` // 如：标准间、大床房
	BasePrice   int       `xorm:"'base_price' default 0" json:"base_price"`      // 基础价格（分）
	Capacity    int       `xorm:"'capacity' default 2" json:"capacity"`          // 容纳人数
	Description string    `xorm:"'description'" json:"description"`
	CreatedAt   time.Time `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt   time.Time `xorm:"'updated_at' updated" json:"updated_at"`
}

func (RoomType) TableName() string {
	return "room_types"
}

// SeasonalPrice 季节性价格（按月份）
type SeasonalPrice struct {
	ID         int       `xorm:"'id' pk autoincr" json:"id"`
	RoomTypeID int       `xorm:"'room_type_id' notnull index" json:"room_type_id"`
	Month      int       `xorm:"'month' notnull" json:"month" binding:"required,min=1,max=12"` // 1-12月
	Price      int       `xorm:"'price' notnull" json:"price" binding:"required"`              // 实际价格（分）
	CreatedAt  time.Time `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt  time.Time `xorm:"'updated_at' updated" json:"updated_at"`
}

func (SeasonalPrice) TableName() string {
	return "seasonal_prices"
}

// ==================== 路线相关 ====================

// Route 旅游路线
type Route struct {
	ID          int         `xorm:"'id' pk autoincr" json:"id"`
	Name        string      `xorm:"'name' notnull" json:"name" binding:"required"` // 路线名称
	Description string      `xorm:"'description'" json:"description"`
	TotalDays   int         `xorm:"'total_days' default 0" json:"total_days"` // 总天数（自动计算）
	Status      string      `xorm:"'status' default 'active'" json:"status"`
	CreatedAt   time.Time   `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt   time.Time   `xorm:"'updated_at' updated" json:"updated_at"`
	Waypoints   []*Waypoint `xorm:"-" json:"waypoints,omitempty"` // 关联途径点（不存数据库）
}

func (Route) TableName() string {
	return "routes"
}

// Waypoint 途径点（路线上的城市停留点）
type Waypoint struct {
	ID          int    `xorm:"'id' pk autoincr" json:"id"`
	RouteID     int    `xorm:"'route_id' notnull index" json:"route_id"`
	City        string `xorm:"'city' notnull" json:"city" binding:"required"`       // 城市名
	DayNum      int    `xorm:"'day_num' notnull" json:"day_num" binding:"required"` // 第几天到达（从1开始）
	Nights      int    `xorm:"'nights' default 1" json:"nights"`                    // 停留几晚
	SortOrder   int    `xorm:"'sort_order' default 0" json:"sort_order"`            // 排序
	Description string `xorm:"'description'" json:"description"`
}

func (Waypoint) TableName() string {
	return "waypoints"
}

// ==================== 团队相关 ====================

// Coordinator 计调人员
type Coordinator struct {
	ID     int    `xorm:"'id' pk autoincr" json:"id"`
	Name   string `xorm:"'name' notnull" json:"name" binding:"required"`
	Phone  string `xorm:"'phone'" json:"phone"`
	Status string `xorm:"'status' default 'active'" json:"status"`
}

func (Coordinator) TableName() string {
	return "coordinators"
}

// TourGroup 旅行团/班次
type TourGroup struct {
	ID            int       `xorm:"'id' pk autoincr" json:"id"`
	GroupCode     string    `xorm:"'group_code' notnull unique" json:"group_code" binding:"required"` // 团号
	RouteID       int       `xorm:"'route_id' notnull index" json:"route_id" binding:"required"`
	CoordinatorID int       `xorm:"'coordinator_id' notnull index" json:"coordinator_id"`
	StartDate     Date      `xorm:"'start_date' notnull" json:"start_date" binding:"required"` // 出发日期
	EndDate       *Date     `xorm:"'end_date'" json:"end_date"`                                // 结束日期（自动计算）
	DriverName    string    `xorm:"'driver_name'" json:"driver_name"`
	DriverPhone   string    `xorm:"'driver_phone'" json:"driver_phone"`
	GuideName     string    `xorm:"'guide_name'" json:"guide_name"`
	GuidePhone    string    `xorm:"'guide_phone'" json:"guide_phone"`
	PeopleCount   int       `xorm:"'people_count' default 0" json:"people_count"` // 人数
	Status        string    `xorm:"'status' default 'planned'" json:"status"`     // planned, confirmed, ongoing, completed, cancelled
	Remark        string    `xorm:"'remark' text" json:"remark"`
	CreatedAt     time.Time `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt     time.Time `xorm:"'updated_at' updated" json:"updated_at"`

	// 关联（不存数据库）
	Route       *Route       `xorm:"-" json:"route,omitempty"`
	Coordinator *Coordinator `xorm:"-" json:"coordinator,omitempty"`
}

func (TourGroup) TableName() string {
	return "tour_groups"
}

// ==================== 核心：房间调度 ====================

// RoomRequirement 房间需求（基于路线自动生成的每晚需求）
type RoomRequirement struct {
	ID           int       `xorm:"'id' pk autoincr" json:"id"`
	TourGroupID  int       `xorm:"'tour_group_id' notnull index" json:"tour_group_id"`
	WaypointID   int       `xorm:"'waypoint_id' notnull index" json:"waypoint_id"` // 关联途径点
	StayDate     Date      `xorm:"'stay_date' notnull index" json:"stay_date"`     // 入住日期
	RoomTypeNeed string    `xorm:"'room_type_need'" json:"room_type_need"`         // 所需房型（如：标准间）
	RoomCount    int       `xorm:"'room_count' default 0" json:"room_count"`       // 需要房间数
	Status       string    `xorm:"'status' default 'pending'" json:"status"`       // pending, partial, booked
	Remark       string    `xorm:"'remark'" json:"remark"`
	CreatedAt    time.Time `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt    time.Time `xorm:"'updated_at' updated" json:"updated_at"`

	// 关联（不存数据库）
	TourGroup *TourGroup     `xorm:"-" json:"tour_group,omitempty"`
	Waypoint  *Waypoint      `xorm:"-" json:"waypoint,omitempty"` // 关联途径点，获取 city/nights
	Bookings  []*RoomBooking `xorm:"-" json:"bookings,omitempty"` // 关联预订记录
}

func (RoomRequirement) TableName() string {
	return "room_requirements"
}

// RoomBooking 房间预订（实际预订记录）
type RoomBooking struct {
	ID                int       `xorm:"'id' pk autoincr" json:"id"`
	RoomRequirementID int       `xorm:"'room_requirement_id' notnull index" json:"room_requirement_id"`
	HotelID           int       `xorm:"'hotel_id' notnull index" json:"hotel_id"`
	RoomTypeID        int       `xorm:"'room_type_id' notnull index" json:"room_type_id"`
	RoomCount         int       `xorm:"'room_count' notnull" json:"room_count" binding:"required"` // 预订房间数
	PricePerNight     int       `xorm:"'price_per_night' default 0" json:"price_per_night"`        // 实际预订价格（分）
	TotalPrice        int       `xorm:"'total_price' default 0" json:"total_price"`                // 总价
	CheckInDate       Date      `xorm:"'check_in_date' notnull" json:"check_in_date"`
	CheckOutDate      Date      `xorm:"'check_out_date' notnull" json:"check_out_date"`
	Status            string    `xorm:"'status' default 'confirmed'" json:"status"` // confirmed, cancelled, completed
	ConfirmationNo    string    `xorm:"'confirmation_no'" json:"confirmation_no"`   // 酒店确认号
	ContactPerson     string    `xorm:"'contact_person'" json:"contact_person"`
	ContactPhone      string    `xorm:"'contact_phone'" json:"contact_phone"`
	Remark            string    `xorm:"'remark'" json:"remark"`
	CreatedAt         time.Time `xorm:"'created_at' created" json:"created_at"`
	UpdatedAt         time.Time `xorm:"'updated_at' updated" json:"updated_at"`

	// 关联（不存数据库）
	RoomRequirement *RoomRequirement `xorm:"-" json:"room_requirement,omitempty"`
	Hotel           *Hotel           `xorm:"-" json:"hotel,omitempty"`
	RoomType        *RoomType        `xorm:"-" json:"room_type,omitempty"`
}

func (RoomBooking) TableName() string {
	return "room_bookings"
}

// ==================== 查询视图（用于前端展示）====================

// DailyHotelNeed 某天某城市的酒店需求汇总（用于日历视图）
type DailyHotelNeed struct {
	Date         string `json:"date"`
	City         string `json:"city"`
	TotalGroups  int    `json:"total_groups"`
	TotalRooms   int    `json:"total_rooms"`
	BookedRooms  int    `json:"booked_rooms"`
	PendingRooms int    `json:"pending_rooms"`
}

// GroupRoomStatus 某个团的房间状态
type GroupRoomStatus struct {
	TourGroup
	Requirements []RoomRequirementWithBooking `json:"requirements"`
	TotalRooms   int                          `json:"total_rooms"`
	BookedRooms  int                          `json:"booked_rooms"`
	PendingRooms int                          `json:"pending_rooms"`
}

type RoomRequirementWithBooking struct {
	RoomRequirement
	Bookings []RoomBooking `json:"bookings"`
}
