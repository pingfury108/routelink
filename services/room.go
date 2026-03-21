package services

import (
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"routelink/internal/database"
	"routelink/internal/repository"
)

// RoomService 房间调度服务
type RoomService struct {
	hotelService *HotelService
}

type AvailableRoomType struct {
	ID    int    `json:"id"`
	Name  string `json:"name"`
	Price int    `json:"price"`
}

type AvailableHotel struct {
	ID        int                 `json:"id"`
	Name      string              `json:"name"`
	RoomTypes []AvailableRoomType `json:"room_types"`
}

type BookingPatch struct {
	HotelID       *int
	RoomTypeID    *int
	RoomCount     *int
	PricePerNight *int
	Remark        *string
}

func NewRoomService() *RoomService {
	return &RoomService{
		hotelService: NewHotelService(),
	}
}

// GetDailyNeeds 获取某天的房间需求
func (s *RoomService) GetDailyNeeds(date time.Time, cityFilter string) ([]*repository.DailyHotelNeed, error) {
	cityFilter = strings.TrimSpace(cityFilter)

	// 查询所有当天的房间需求
	datePrefix := date.Format("2006-01-02") + "%"
	var requirements []*repository.RoomRequirement
	err := database.Engine.Where("stay_date LIKE ?", datePrefix).Find(&requirements)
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
			city = strings.TrimSpace(req.Waypoint.City)
		}
		// 城市过滤
		if cityFilter != "" && !strings.Contains(strings.ToLower(city), strings.ToLower(cityFilter)) {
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
		err := database.Engine.Where("room_requirement_id = ?", req.ID).Find(&bookings)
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

// DayGroupInfo 某天某个团的简要信息
type DayGroupInfo struct {
	GroupCode string `json:"group_code"`
	RouteName string `json:"route_name"`
}

// GetCalendarGroups 获取某月每天的团队/路线摘要
func (s *RoomService) GetCalendarGroups(monthStr, city string) (map[string][]DayGroupInfo, error) {
	month, err := time.Parse("2006-01", monthStr)
	if err != nil {
		return nil, err
	}
	monthPrefix := month.Format("2006-01") + "%"

	type groupRow struct {
		StayDate  string `xorm:"stay_date"`
		GroupCode string `xorm:"group_code"`
		RouteName string `xorm:"route_name"`
	}

	query := `
		SELECT rr.stay_date, tg.group_code, r.name AS route_name
		FROM room_requirements rr
		JOIN tour_groups tg ON rr.tour_group_id = tg.id
		JOIN routes r ON tg.route_id = r.id
		JOIN waypoints wp ON rr.waypoint_id = wp.id
		WHERE rr.stay_date LIKE ?`
	args := []interface{}{monthPrefix}
	if city != "" {
		query += " AND wp.city = ?"
		args = append(args, city)
	}
	query += " GROUP BY rr.stay_date, tg.id ORDER BY rr.stay_date"

	var rows []groupRow
	if err := database.Engine.SQL(query, args...).Find(&rows); err != nil {
		return nil, err
	}

	result := make(map[string][]DayGroupInfo)
	for _, row := range rows {
		dateStr := row.StayDate
		if len(dateStr) > 10 {
			dateStr = dateStr[:10]
		}
		result[dateStr] = append(result[dateStr], DayGroupInfo{
			GroupCode: row.GroupCode,
			RouteName: row.RouteName,
		})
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
	daysInMonth := time.Date(month.Year(), month.Month()+1, 0, 0, 0, 0, 0, time.Local).Day()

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

// GetDailyGroupStatus 获取某天的团队房态明细（用于日历下钻）
func (s *RoomService) GetDailyGroupStatus(date time.Time, cityFilter string) ([]*repository.GroupRoomStatus, error) {
	cityFilter = strings.TrimSpace(cityFilter)
	dateStr := date.Format("2006-01-02")
	datePrefix := dateStr + "%"

	var requirements []*repository.RoomRequirement
	if err := database.Engine.Where("stay_date LIKE ?", datePrefix).Find(&requirements); err != nil {
		return nil, err
	}
	if len(requirements) == 0 {
		return []*repository.GroupRoomStatus{}, nil
	}

	waypointIDs := make([]int, 0, len(requirements))
	for _, req := range requirements {
		waypointIDs = append(waypointIDs, req.WaypointID)
	}
	var waypoints []*repository.Waypoint
	if err := database.Engine.In("id", waypointIDs).Find(&waypoints); err == nil {
		wpMap := make(map[int]*repository.Waypoint, len(waypoints))
		for _, wp := range waypoints {
			wpMap[wp.ID] = wp
		}
		for _, req := range requirements {
			req.Waypoint = wpMap[req.WaypointID]
		}
	}

	filteredReqs := make([]*repository.RoomRequirement, 0, len(requirements))
	groupIDSet := make(map[int]struct{})
	reqIDs := make([]int, 0, len(requirements))
	for _, req := range requirements {
		city := ""
		if req.Waypoint != nil {
			city = strings.TrimSpace(req.Waypoint.City)
		}
		if cityFilter != "" && !strings.Contains(strings.ToLower(city), strings.ToLower(cityFilter)) {
			continue
		}
		filteredReqs = append(filteredReqs, req)
		groupIDSet[req.TourGroupID] = struct{}{}
		reqIDs = append(reqIDs, req.ID)
	}
	if len(filteredReqs) == 0 {
		return []*repository.GroupRoomStatus{}, nil
	}

	groupIDs := make([]int, 0, len(groupIDSet))
	for id := range groupIDSet {
		groupIDs = append(groupIDs, id)
	}

	var groups []*repository.TourGroup
	if err := database.Engine.In("id", groupIDs).Find(&groups); err != nil {
		return nil, err
	}

	routeIDSet := make(map[int]struct{})
	coordinatorIDSet := make(map[int]struct{})
	for _, g := range groups {
		routeIDSet[g.RouteID] = struct{}{}
		coordinatorIDSet[g.CoordinatorID] = struct{}{}
	}

	routeIDs := make([]int, 0, len(routeIDSet))
	for id := range routeIDSet {
		routeIDs = append(routeIDs, id)
	}
	coordinatorIDs := make([]int, 0, len(coordinatorIDSet))
	for id := range coordinatorIDSet {
		coordinatorIDs = append(coordinatorIDs, id)
	}

	routeMap := make(map[int]*repository.Route)
	if len(routeIDs) > 0 {
		var routes []*repository.Route
		if err := database.Engine.In("id", routeIDs).Find(&routes); err == nil {
			for _, route := range routes {
				routeMap[route.ID] = route
			}
		}
	}

	coordinatorMap := make(map[int]*repository.Coordinator)
	if len(coordinatorIDs) > 0 {
		var coordinators []*repository.Coordinator
		if err := database.Engine.In("id", coordinatorIDs).Find(&coordinators); err == nil {
			for _, c := range coordinators {
				coordinatorMap[c.ID] = c
			}
		}
	}

	var bookings []*repository.RoomBooking
	if err := database.Engine.In("room_requirement_id", reqIDs).Find(&bookings); err != nil {
		return nil, err
	}

	hotelIDSet := make(map[int]struct{})
	roomTypeIDSet := make(map[int]struct{})
	for _, b := range bookings {
		hotelIDSet[b.HotelID] = struct{}{}
		roomTypeIDSet[b.RoomTypeID] = struct{}{}
	}

	hotelMap := make(map[int]*repository.Hotel)
	if len(hotelIDSet) > 0 {
		hotelIDs := make([]int, 0, len(hotelIDSet))
		for id := range hotelIDSet {
			hotelIDs = append(hotelIDs, id)
		}
		var hotels []*repository.Hotel
		if err := database.Engine.In("id", hotelIDs).Find(&hotels); err == nil {
			for _, hotel := range hotels {
				hotelMap[hotel.ID] = hotel
			}
		}
	}

	roomTypeMap := make(map[int]*repository.RoomType)
	if len(roomTypeIDSet) > 0 {
		roomTypeIDs := make([]int, 0, len(roomTypeIDSet))
		for id := range roomTypeIDSet {
			roomTypeIDs = append(roomTypeIDs, id)
		}
		var roomTypes []*repository.RoomType
		if err := database.Engine.In("id", roomTypeIDs).Find(&roomTypes); err == nil {
			for _, roomType := range roomTypes {
				roomTypeMap[roomType.ID] = roomType
			}
		}
	}

	bookingsByReq := make(map[int][]repository.RoomBooking)
	for _, b := range bookings {
		b.Hotel = hotelMap[b.HotelID]
		b.RoomType = roomTypeMap[b.RoomTypeID]
		bookingsByReq[b.RoomRequirementID] = append(bookingsByReq[b.RoomRequirementID], *b)
	}

	groupMap := make(map[int]*repository.GroupRoomStatus, len(groups))
	for _, group := range groups {
		group.Route = routeMap[group.RouteID]
		group.Coordinator = coordinatorMap[group.CoordinatorID]
		groupMap[group.ID] = &repository.GroupRoomStatus{
			TourGroup:    *group,
			Requirements: []repository.RoomRequirementWithBooking{},
		}
	}

	for _, req := range filteredReqs {
		bookings := bookingsByReq[req.ID]
		bookedRooms := 0
		for _, booking := range bookings {
			bookedRooms += booking.RoomCount
		}
		pendingRooms := req.RoomCount - bookedRooms
		if pendingRooms < 0 {
			pendingRooms = 0
		}

		groupStatus, ok := groupMap[req.TourGroupID]
		if !ok {
			continue
		}
		groupStatus.Requirements = append(groupStatus.Requirements, repository.RoomRequirementWithBooking{
			RoomRequirement: *req,
			Bookings:        bookings,
		})
		groupStatus.TotalRooms += req.RoomCount
		groupStatus.BookedRooms += bookedRooms
		groupStatus.PendingRooms += pendingRooms
	}

	result := make([]*repository.GroupRoomStatus, 0, len(groupMap))
	for _, item := range groupMap {
		if len(item.Requirements) == 0 {
			continue
		}
		sort.Slice(item.Requirements, func(i, j int) bool {
			return item.Requirements[i].StayDate.Time.Before(item.Requirements[j].StayDate.Time)
		})
		result = append(result, item)
	}

	sort.Slice(result, func(i, j int) bool {
		return result[i].StartDate.Time.Before(result[j].StartDate.Time)
	})

	return result, nil
}

// GetAvailableHotels 获取某天某城市可用酒店
func (s *RoomService) GetAvailableHotels(city string, date time.Time) ([]*AvailableHotel, error) {
	// 获取该城市所有酒店
	var hotels []*repository.Hotel
	err := database.Engine.Where("city = ?", city).Find(&hotels)
	if err != nil {
		return nil, err
	}
	if len(hotels) == 0 {
		return []*AvailableHotel{}, nil
	}

	hotelIDs := make([]int, 0, len(hotels))
	for _, h := range hotels {
		hotelIDs = append(hotelIDs, h.ID)
	}

	var roomTypes []*repository.RoomType
	if err := database.Engine.In("hotel_id", hotelIDs).Find(&roomTypes); err != nil {
		return nil, err
	}

	roomTypeMap := make(map[int][]AvailableRoomType)
	for _, rt := range roomTypes {
		roomTypeMap[rt.HotelID] = append(roomTypeMap[rt.HotelID], AvailableRoomType{
			ID:    rt.ID,
			Name:  rt.Name,
			Price: rt.BasePrice,
		})
	}

	result := make([]*AvailableHotel, 0, len(hotels))
	for _, h := range hotels {
		result = append(result, &AvailableHotel{
			ID:        h.ID,
			Name:      h.Name,
			RoomTypes: roomTypeMap[h.ID],
		})
	}

	return result, nil
}

// CreateBooking 创建房间预订
func (s *RoomService) CreateBooking(booking *repository.RoomBooking) error {
	// 获取房型基础价格
	rt := &repository.RoomType{}
	has, err := database.Engine.ID(booking.RoomTypeID).Get(rt)
	if err != nil {
		return err
	}
	if !has {
		return fmt.Errorf("room type not found")
	}

	// 使用基础价格，允许前端传入手工价覆盖
	finalPrice := rt.BasePrice
	if booking.PricePerNight > 0 {
		finalPrice = booking.PricePerNight
	}
	booking.PricePerNight = finalPrice

	nights := int(booking.CheckOutDate.Time.Sub(booking.CheckInDate.Time).Hours() / 24)
	if nights < 1 {
		nights = 1
	}
	booking.TotalPrice = finalPrice * booking.RoomCount * nights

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
func (s *RoomService) UpdateBooking(id int, patch BookingPatch) error {
	current := &repository.RoomBooking{}
	has, err := database.Engine.ID(id).Get(current)
	if err != nil {
		return err
	}
	if !has {
		return errors.New("booking not found")
	}

	nextHotelID := current.HotelID
	if patch.HotelID != nil {
		nextHotelID = *patch.HotelID
	}
	nextRoomTypeID := current.RoomTypeID
	if patch.RoomTypeID != nil {
		nextRoomTypeID = *patch.RoomTypeID
	}
	nextRoomCount := current.RoomCount
	if patch.RoomCount != nil {
		nextRoomCount = *patch.RoomCount
	}

	// 校验房型与酒店归属关系
	rt := &repository.RoomType{}
	rtHas, rtErr := database.Engine.ID(nextRoomTypeID).Get(rt)
	if rtErr != nil {
		return rtErr
	}
	if !rtHas {
		return errors.New("room type not found")
	}
	if rt.HotelID != nextHotelID {
		return fmt.Errorf("room type %d does not belong to hotel %d", nextRoomTypeID, nextHotelID)
	}

	update := &repository.RoomBooking{}
	cols := make([]string, 0, 8)
	if patch.HotelID != nil {
		update.HotelID = *patch.HotelID
		cols = append(cols, "hotel_id")
	}
	if patch.RoomTypeID != nil {
		update.RoomTypeID = *patch.RoomTypeID
		cols = append(cols, "room_type_id")
	}
	if patch.RoomCount != nil {
		update.RoomCount = *patch.RoomCount
		cols = append(cols, "room_count")
	}
	if patch.PricePerNight != nil {
		if *patch.PricePerNight <= 0 {
			return errors.New("price_per_night must be greater than 0")
		}
		update.PricePerNight = *patch.PricePerNight
		cols = append(cols, "price_per_night")
	}
	if patch.Remark != nil {
		update.Remark = *patch.Remark
		cols = append(cols, "remark")
	}

	// 房型变化时自动重算参考价；若前端传手工价则以手工价为准
	// 只要房型/房间数/单价变化，均重算总价
	if patch.RoomTypeID != nil || patch.RoomCount != nil || patch.PricePerNight != nil {
		finalPrice := current.PricePerNight
		if patch.PricePerNight != nil {
			finalPrice = *patch.PricePerNight
		} else if patch.RoomTypeID != nil {
			rt := &repository.RoomType{}
			has, rtErr := database.Engine.ID(nextRoomTypeID).Get(rt)
			if rtErr != nil {
				return rtErr
			}
			if !has {
				return fmt.Errorf("room type not found")
			}
			finalPrice = rt.BasePrice
			update.PricePerNight = finalPrice
			cols = append(cols, "price_per_night")
		}

		nights := int(current.CheckOutDate.Time.Sub(current.CheckInDate.Time).Hours() / 24)
		if nights < 1 {
			nights = 1
		}
		update.TotalPrice = finalPrice * nextRoomCount * nights
		cols = append(cols, "total_price")
	}

	if len(cols) == 0 {
		return nil
	}

	_, err = database.Engine.ID(id).Cols(cols...).Update(update)
	return err
}

// CancelBooking 取消预订（直接删除记录）
func (s *RoomService) CancelBooking(id int) error {
	_, err := database.Engine.ID(id).Delete(&repository.RoomBooking{})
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

// ListBookingsByDateRange 按入住日期范围查预订，并加载关联信息
func (s *RoomService) ListBookingsByDateRange(startDate, endDate string) ([]*repository.RoomBooking, error) {
	var bookings []*repository.RoomBooking
	err := database.Engine.
		Where("substr(check_in_date,1,10) <= ? AND substr(check_out_date,1,10) > ?", endDate, startDate).
		Asc("check_in_date").
		Find(&bookings)
	if err != nil {
		return nil, err
	}
	if len(bookings) == 0 {
		return bookings, nil
	}

	// 加载酒店、房型
	hotelIDs := make([]int, 0)
	roomTypeIDs := make([]int, 0)
	reqIDs := make([]int, 0)
	seen := map[string]map[int]bool{"h": {}, "rt": {}, "rr": {}}
	for _, b := range bookings {
		if !seen["h"][b.HotelID] {
			hotelIDs = append(hotelIDs, b.HotelID)
			seen["h"][b.HotelID] = true
		}
		if !seen["rt"][b.RoomTypeID] {
			roomTypeIDs = append(roomTypeIDs, b.RoomTypeID)
			seen["rt"][b.RoomTypeID] = true
		}
		if !seen["rr"][b.RoomRequirementID] {
			reqIDs = append(reqIDs, b.RoomRequirementID)
			seen["rr"][b.RoomRequirementID] = true
		}
	}

	hotelMap := map[int]*repository.Hotel{}
	if len(hotelIDs) > 0 {
		var hotels []*repository.Hotel
		if err := database.Engine.In("id", hotelIDs).Find(&hotels); err == nil {
			for _, h := range hotels {
				hotelMap[h.ID] = h
			}
		}
	}

	rtMap := map[int]*repository.RoomType{}
	if len(roomTypeIDs) > 0 {
		var rts []*repository.RoomType
		if err := database.Engine.In("id", roomTypeIDs).Find(&rts); err == nil {
			for _, rt := range rts {
				rtMap[rt.ID] = rt
			}
		}
	}

	// 加载 room_requirements → tour_groups
	groupCodeMap := map[int]string{} // req_id → group_code
	if len(reqIDs) > 0 {
		var reqs []*repository.RoomRequirement
		if err := database.Engine.In("id", reqIDs).Find(&reqs); err == nil {
			groupIDs := make([]int, 0)
			reqGroupMap := map[int]int{} // req_id → group_id
			for _, r := range reqs {
				reqGroupMap[r.ID] = r.TourGroupID
				groupIDs = append(groupIDs, r.TourGroupID)
			}
			var groups []*repository.TourGroup
			if err := database.Engine.In("id", groupIDs).Find(&groups); err == nil {
				gMap := map[int]string{}
				for _, g := range groups {
					gMap[g.ID] = g.GroupCode
				}
				for reqID, gID := range reqGroupMap {
					groupCodeMap[reqID] = gMap[gID]
				}
			}
		}
	}

	for _, b := range bookings {
		b.Hotel = hotelMap[b.HotelID]
		b.RoomType = rtMap[b.RoomTypeID]
		if code, ok := groupCodeMap[b.RoomRequirementID]; ok {
			b.RoomRequirement = &repository.RoomRequirement{}
			b.RoomRequirement.TourGroup = &repository.TourGroup{GroupCode: code}
		}
	}
	return bookings, nil
}
