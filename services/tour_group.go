package services

import (
	"fmt"
	"routelink/internal/database"
	"routelink/internal/repository"
	"time"
	"xorm.io/xorm"
)

// TourGroupService 旅行团服务
type TourGroupService struct {
	hotelService *HotelService
}

func NewTourGroupService() *TourGroupService {
	return &TourGroupService{
		hotelService: NewHotelService(),
	}
}

// ListTourGroups 获取旅行团列表
func (s *TourGroupService) ListTourGroups(routeID, coordinatorID, page, pageSize int) ([]*repository.TourGroup, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	buildQuery := func() *xorm.Session {
		s := database.Engine.NewSession()
		if routeID > 0 {
			s = s.Where("route_id = ?", routeID)
		}
		if coordinatorID > 0 {
			s = s.And("coordinator_id = ?", coordinatorID)
		}
		return s
	}

	countSession := buildQuery()
	defer countSession.Close()
	total, err := countSession.Count(&repository.TourGroup{})
	if err != nil {
		return nil, 0, err
	}

	findSession := buildQuery()
	defer findSession.Close()
	var groups []*repository.TourGroup
	err = findSession.Desc("start_date").Limit(pageSize, (page-1)*pageSize).Find(&groups)
	if err != nil {
		return nil, 0, err
	}

	// 批量加载关联的路线和计调
	if len(groups) > 0 {
		routeIDs := make([]int, 0, len(groups))
		coordinatorIDs := make([]int, 0, len(groups))
		for _, g := range groups {
			routeIDs = append(routeIDs, g.RouteID)
			coordinatorIDs = append(coordinatorIDs, g.CoordinatorID)
		}

		// 加载路线
		var routes []*repository.Route
		err = database.Engine.In("id", routeIDs).Find(&routes)
		if err == nil {
			routeMap := make(map[int]*repository.Route)
			for _, r := range routes {
				routeMap[r.ID] = r
			}
			for _, g := range groups {
				g.Route = routeMap[g.RouteID]
			}
		}

		// 加载计调
		var coordinators []*repository.Coordinator
		err = database.Engine.In("id", coordinatorIDs).Find(&coordinators)
		if err == nil {
			coordinatorMap := make(map[int]*repository.Coordinator)
			for _, c := range coordinators {
				coordinatorMap[c.ID] = c
			}
			for _, g := range groups {
				g.Coordinator = coordinatorMap[g.CoordinatorID]
			}
		}
	}

	return groups, total, nil
}

// GetTourGroup 获取单个旅行团
func (s *TourGroupService) GetTourGroup(id int) (*repository.TourGroup, error) {
	group := &repository.TourGroup{}
	has, err := database.Engine.ID(id).Get(group)
	if err != nil || !has {
		return nil, err
	}
	return group, nil
}

// GetTourGroupWithRequirements 获取旅行团及房间需求
func (s *TourGroupService) GetTourGroupWithRequirements(id int) (*repository.TourGroup, error) {
	group, err := s.GetTourGroup(id)
	if err != nil {
		return nil, err
	}

	// 获取路线信息
	route := &repository.Route{}
	has, err := database.Engine.ID(group.RouteID).Get(route)
	if err == nil && has {
		group.Route = route
	}

	// 获取计调信息
	coordinator := &repository.Coordinator{}
	has, err = database.Engine.ID(group.CoordinatorID).Get(coordinator)
	if err == nil && has {
		group.Coordinator = coordinator
	}

	return group, nil
}

// CreateTourGroup 创建旅行团（自动生成房间需求）
func (s *TourGroupService) CreateTourGroup(group *repository.TourGroup) error {
	session := database.Engine.NewSession()
	defer session.Close()

	if err := session.Begin(); err != nil {
		return err
	}

	// 计算结束日期
	if !group.StartDate.IsZero() {
		route := &repository.Route{}
		has, err := session.ID(group.RouteID).Get(route)
		if err != nil {
			session.Rollback()
			return err
		}
		if has {
			endDate := repository.Date{Time: group.StartDate.AddDate(0, 0, route.TotalDays)}
			group.EndDate = &endDate
		}
	}

	// 插入旅行团
	if _, err := session.Insert(group); err != nil {
		session.Rollback()
		return err
	}

	// 自动生成房间需求
	if err := s.generateRoomRequirements(session, group); err != nil {
		session.Rollback()
		return err
	}

	return session.Commit()
}

// generateRoomRequirements 根据路线生成房间需求
func (s *TourGroupService) generateRoomRequirements(session *xorm.Session, group *repository.TourGroup) error {
	if group.StartDate.IsZero() {
		return nil
	}

	// 获取路线的途径点
	var waypoints []*repository.Waypoint
	err := session.Where("route_id = ?", group.RouteID).Asc("sort_order").Find(&waypoints)
	if err != nil {
		return err
	}

	// 为每个途径点生成房间需求（只存关联ID，不复制数据）
	for _, wp := range waypoints {
		// 计算入住日期
		checkInDate := repository.Date{Time: group.StartDate.AddDate(0, 0, wp.DayNum-1)}

		req := &repository.RoomRequirement{
			TourGroupID: group.ID,
			WaypointID:  wp.ID,
			StayDate:    checkInDate,
			RoomCount:   (group.PeopleCount + 1) / 2, // ceil(人数/2)，标间2人/间
			Status:      "pending",
		}

		if _, err := session.Insert(req); err != nil {
			return err
		}
	}

	return nil
}

// UpdateTourGroup 更新旅行团（只更新基本信息字段，不触碰 route_id/start_date）
func (s *TourGroupService) UpdateTourGroup(group *repository.TourGroup) error {
	_, err := database.Engine.ID(group.ID).
		Cols("group_code", "coordinator_id", "driver_name", "driver_phone", "guide_name", "guide_phone", "people_count", "remark").
		Update(group)
	return err
}

// RescheduleStartDate 修改出发日期并联动更新所有房间需求日期和预订日期
func (s *TourGroupService) RescheduleStartDate(groupID int, newDateStr string) error {
	newDate, err := time.Parse("2006-01-02", newDateStr)
	if err != nil {
		return fmt.Errorf("invalid date: %w", err)
	}

	session := database.Engine.NewSession()
	defer session.Close()
	if err := session.Begin(); err != nil {
		return err
	}

	var group repository.TourGroup
	if ok, err := session.ID(groupID).Get(&group); err != nil || !ok {
		session.Rollback()
		return fmt.Errorf("group not found")
	}

	delta := int(newDate.Sub(group.StartDate.Time).Hours() / 24)
	if delta == 0 {
		return nil
	}

	// 更新出发日期
	group.StartDate = repository.Date{Time: newDate}
	if _, err := session.ID(groupID).Cols("start_date").Update(&group); err != nil {
		session.Rollback()
		return err
	}

	// 加载该团所有房间需求
	var reqs []*repository.RoomRequirement
	if err := session.Where("tour_group_id = ?", groupID).Find(&reqs); err != nil {
		session.Rollback()
		return err
	}

	reqIDs := make([]int, 0, len(reqs))
	for _, req := range reqs {
		req.StayDate = repository.Date{Time: req.StayDate.AddDate(0, 0, delta)}
		if _, err := session.ID(req.ID).Cols("stay_date").Update(req); err != nil {
			session.Rollback()
			return err
		}
		reqIDs = append(reqIDs, req.ID)
	}

	// 联动更新预订的入住/离店日期
	if len(reqIDs) > 0 {
		var bookings []*repository.RoomBooking
		if err := session.In("room_requirement_id", reqIDs).Find(&bookings); err != nil {
			session.Rollback()
			return err
		}
		for _, b := range bookings {
			b.CheckInDate = repository.Date{Time: b.CheckInDate.AddDate(0, 0, delta)}
			b.CheckOutDate = repository.Date{Time: b.CheckOutDate.AddDate(0, 0, delta)}
			if _, err := session.ID(b.ID).Cols("check_in_date", "check_out_date").Update(b); err != nil {
				session.Rollback()
				return err
			}
		}
	}

	return session.Commit()
}

// DeleteTourGroup 删除旅行团
func (s *TourGroupService) DeleteTourGroup(id int) error {
	session := database.Engine.NewSession()
	defer session.Close()

	if err := session.Begin(); err != nil {
		return err
	}

	// 删除房间预订
	var bookings []*repository.RoomBooking
	err := session.Where("room_requirement_id IN (SELECT id FROM room_requirements WHERE tour_group_id = ?)", id).Find(&bookings)
	if err != nil {
		session.Rollback()
		return err
	}
	for _, b := range bookings {
		if _, err := session.ID(b.ID).Delete(&repository.RoomBooking{}); err != nil {
			session.Rollback()
			return err
		}
	}

	// 删除房间需求
	if _, err := session.Where("tour_group_id = ?", id).Delete(&repository.RoomRequirement{}); err != nil {
		session.Rollback()
		return err
	}

	// 删除旅行团
	if _, err := session.ID(id).Delete(&repository.TourGroup{}); err != nil {
		session.Rollback()
		return err
	}

	return session.Commit()
}

// GetRoomRequirements 获取房间需求列表（关联 waypoints 获取城市/晚数）
func (s *TourGroupService) GetRoomRequirements(groupID int) ([]*repository.RoomRequirement, error) {
	var requirements []*repository.RoomRequirement
	err := database.Engine.Where("tour_group_id = ?", groupID).Asc("stay_date").Find(&requirements)
	if err != nil {
		return nil, err
	}

	// 批量加载 waypoints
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

	// 加载关联的预订信息并计算需求状态
	allBookings := make([]*repository.RoomBooking, 0)
	hotelIDSet := make(map[int]struct{})
	roomTypeIDSet := make(map[int]struct{})
	for _, req := range requirements {
		var bookings []*repository.RoomBooking
		err := database.Engine.Where("room_requirement_id = ?", req.ID).Find(&bookings)
		if err == nil && len(bookings) > 0 {
			// 统计已预订数量
			bookedCount := 0
			for _, b := range bookings {
				bookedCount += b.RoomCount
			}
			// 更新状态
			if bookedCount >= req.RoomCount && req.RoomCount > 0 {
				req.Status = "booked"
			} else if bookedCount > 0 {
				req.Status = "partial"
			}
		}
		req.Bookings = bookings
		for _, b := range bookings {
			allBookings = append(allBookings, b)
			hotelIDSet[b.HotelID] = struct{}{}
			roomTypeIDSet[b.RoomTypeID] = struct{}{}
		}
	}

	// 为预订记录补充酒店/房型展示信息，避免前端列表出现空值
	if len(allBookings) > 0 {
		hotelIDs := make([]int, 0, len(hotelIDSet))
		for id := range hotelIDSet {
			hotelIDs = append(hotelIDs, id)
		}
		roomTypeIDs := make([]int, 0, len(roomTypeIDSet))
		for id := range roomTypeIDSet {
			roomTypeIDs = append(roomTypeIDs, id)
		}

		hotelMap := make(map[int]*repository.Hotel)
		if len(hotelIDs) > 0 {
			var hotels []*repository.Hotel
			if err := database.Engine.In("id", hotelIDs).Find(&hotels); err == nil {
				for _, h := range hotels {
					hotelMap[h.ID] = h
				}
			}
		}

		roomTypeMap := make(map[int]*repository.RoomType)
		if len(roomTypeIDs) > 0 {
			var roomTypes []*repository.RoomType
			if err := database.Engine.In("id", roomTypeIDs).Find(&roomTypes); err == nil {
				for _, rt := range roomTypes {
					roomTypeMap[rt.ID] = rt
				}
			}
		}

		for _, b := range allBookings {
			b.Hotel = hotelMap[b.HotelID]
			b.RoomType = roomTypeMap[b.RoomTypeID]
		}
	}

	return requirements, nil
}

// UpdateRoomRequirement 更新房间需求
func (s *TourGroupService) UpdateRoomRequirement(reqID int, roomTypeNeed *string, roomCount *int, remark *string) error {
	req := &repository.RoomRequirement{}
	cols := make([]string, 0, 3)
	if roomTypeNeed != nil {
		req.RoomTypeNeed = *roomTypeNeed
		cols = append(cols, "room_type_need")
	}
	if roomCount != nil {
		req.RoomCount = *roomCount
		cols = append(cols, "room_count")
	}
	if remark != nil {
		req.Remark = *remark
		cols = append(cols, "remark")
	}
	if len(cols) == 0 {
		return nil
	}

	_, err := database.Engine.ID(reqID).Cols(cols...).Update(req)
	return err
}
