package services

import (
	"time"

	"routelink/internal/database"
	"routelink/internal/repository"
)

// RoomService 房间调度服务
type RoomService struct {
	hotelService *HotelService
}

func NewRoomService() *RoomService {
	return &RoomService{
		hotelService: NewHotelService(),
	}
}

// GetDailyNeeds 获取某天的房间需求
func (s *RoomService) GetDailyNeeds(date time.Time, cityFilter string) ([]*repository.DailyHotelNeed, error) {
	// 查询所有当天的房间需求
	var requirements []*repository.RoomRequirement
	err := database.Engine.Where("stay_date = ?", date.Format("2006-01-02")).Find(&requirements)
	if err != nil {
		return nil, err
	}

	// 加载关联的 waypoints 获取城市名
	if len(requirements) > 0 {
		waypointIDs := make([]int, 0, len(requirements))
		for _, req := range requirements {
			waypointIDs = append(waypointIDs, req.WaypointID)
		}
		var waypoints []*repository.Waypoint
		err = database.Engine.In("id", waypointIDs).Find(&waypoints)
		if err == nil {
			wpMap := make(map[int]*repository.Waypoint)
			for _, wp := range waypoints {
				wpMap[wp.ID] = wp
			}
			for _, req := range requirements {
				req.Waypoint = wpMap[req.WaypointID]
			}
		}
	}

	// 按城市分组统计
	cityMap := make(map[string]*repository.DailyHotelNeed)
	for _, req := range requirements {
		city := ""
		if req.Waypoint != nil {
			city = req.Waypoint.City
		}
		// 城市过滤
		if cityFilter != "" && city != cityFilter {
			continue
		}

		if _, ok := cityMap[city]; !ok {
			cityMap[city] = &repository.DailyHotelNeed{
				Date: date.Format("2006-01-02"),
				City: city,
			}
		}

		need := cityMap[city]
		need.TotalGroups++
		need.TotalRooms += req.RoomCount

		// 查询已预订数量
		var bookings []*repository.RoomBooking
		err := database.Engine.Where("room_requirement_id = ? AND status != 'cancelled'", req.ID).Find(&bookings)
		if err == nil {
			bookedCount := 0
			for _, b := range bookings {
				bookedCount += b.RoomCount
			}
			need.BookedRooms += bookedCount
			need.PendingRooms += req.RoomCount - bookedCount
		}
	}

	// 转换为切片
	result := make([]*repository.DailyHotelNeed, 0, len(cityMap))
	for _, v := range cityMap {
		result = append(result, v)
	}
	return result, nil
}

// GetCalendarView 获取日历视图
func (s *RoomService) GetCalendarView(monthStr, city string) (map[string][]*repository.DailyHotelNeed, error) {
	// 解析月份
	month, err := time.Parse("2006-01", monthStr)
	if err != nil {
		return nil, err
	}

	// 获取该月所有天的需求
	result := make(map[string][]*repository.DailyHotelNeed)
	daysInMonth := 30
	if month.Month() == 1 || month.Month() == 3 || month.Month() == 5 ||
		month.Month() == 7 || month.Month() == 8 || month.Month() == 10 || month.Month() == 12 {
		daysInMonth = 31
	} else if month.Month() == 2 {
		daysInMonth = 28
	}

	for day := 1; day <= daysInMonth; day++ {
		date := time.Date(month.Year(), month.Month(), day, 0, 0, 0, 0, time.Local)
		needs, err := s.GetDailyNeeds(date, city)
		if err != nil {
			continue
		}
		if len(needs) > 0 {
			dateStr := date.Format("2006-01-02")
			result[dateStr] = needs
		}
	}

	return result, nil
}

// GetAvailableHotels 获取某天某城市可用酒店
func (s *RoomService) GetAvailableHotels(city string, date time.Time) ([]*repository.Hotel, error) {
	// 获取该城市所有酒店
	var hotels []*repository.Hotel
	err := database.Engine.Where("city = ? AND status = ?", city, "active").Find(&hotels)
	return hotels, err
}

// CreateBooking 创建房间预订
func (s *RoomService) CreateBooking(booking *repository.RoomBooking) error {
	// 计算价格
	month := int(booking.CheckInDate.Month())
	price, err := s.hotelService.GetRoomTypePrice(booking.RoomTypeID, month)
	if err != nil {
		return err
	}

	booking.PricePerNight = price
	nights := int(booking.CheckOutDate.Time.Sub(booking.CheckInDate.Time).Hours() / 24)
	if nights < 1 {
		nights = 1
	}
	booking.TotalPrice = price * booking.RoomCount * nights

	_, err = database.Engine.Insert(booking)
	return err
}

// GetBooking 获取预订详情
func (s *RoomService) GetBooking(id int) (*repository.RoomBooking, error) {
	booking := &repository.RoomBooking{}
	has, err := database.Engine.ID(id).Get(booking)
	if err != nil || !has {
		return nil, err
	}

	// 加载关联信息
	req := &repository.RoomRequirement{}
	has, _ = database.Engine.ID(booking.RoomRequirementID).Get(req)
	if has {
		booking.RoomRequirement = req
	}

	hotel := &repository.Hotel{}
	has, _ = database.Engine.ID(booking.HotelID).Get(hotel)
	if has {
		booking.Hotel = hotel
	}

	rt := &repository.RoomType{}
	has, _ = database.Engine.ID(booking.RoomTypeID).Get(rt)
	if has {
		booking.RoomType = rt
	}

	return booking, nil
}

// UpdateBooking 更新预订
func (s *RoomService) UpdateBooking(booking *repository.RoomBooking) error {
	_, err := database.Engine.ID(booking.ID).Update(booking)
	return err
}

// CancelBooking 取消预订
func (s *RoomService) CancelBooking(id int) error {
	_, err := database.Engine.ID(id).Cols("status").Update(&repository.RoomBooking{Status: "cancelled"})
	return err
}

// ListBookings 获取预订列表
func (s *RoomService) ListBookings(hotelID, groupID int, date *time.Time) ([]*repository.RoomBooking, error) {
	session := database.Engine.NewSession()
	defer session.Close()

	if hotelID > 0 {
		session = session.Where("hotel_id = ?", hotelID)
	}
	if date != nil {
		dateStr := date.Format("2006-01-02")
		session = session.And("check_in_date <= ? AND check_out_date >= ?", dateStr, dateStr)
	}

	// 如果按团查询，需要关联 room_requirements
	if groupID > 0 {
		var reqs []*repository.RoomRequirement
		err := database.Engine.Where("tour_group_id = ?", groupID).Find(&reqs)
		if err != nil {
			return nil, err
		}
		reqIDs := make([]int, len(reqs))
		for i, r := range reqs {
			reqIDs[i] = r.ID
		}
		session = session.In("room_requirement_id", reqIDs)
	}

	var bookings []*repository.RoomBooking
	err := session.Desc("created_at").Find(&bookings)
	return bookings, err
}
