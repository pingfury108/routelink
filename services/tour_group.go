package services

import (
	"routelink/internal/database"
	"routelink/internal/repository"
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
func (s *TourGroupService) ListTourGroups(status string, routeID, coordinatorID, page, pageSize int) ([]*repository.TourGroup, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	session := database.Engine.NewSession()
	defer session.Close()

	if status != "" {
		session = session.Where("status = ?", status)
	}
	if routeID > 0 {
		session = session.And("route_id = ?", routeID)
	}
	if coordinatorID > 0 {
		session = session.And("coordinator_id = ?", coordinatorID)
	}

	total, err := session.Count(&repository.TourGroup{})
	if err != nil {
		return nil, 0, err
	}

	var groups []*repository.TourGroup
	err = session.Desc("start_date").Limit(pageSize, (page-1)*pageSize).Find(&groups)
	return groups, total, err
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

	// 为每个途径点生成房间需求
	for _, wp := range waypoints {
		// 计算入住日期
		checkInDate := repository.Date{Time: group.StartDate.AddDate(0, 0, wp.DayNum-1)}

		req := &repository.RoomRequirement{
			TourGroupID: group.ID,
			WaypointID:  wp.ID,
			City:        wp.City,
			StayDate:    checkInDate,
			Nights:      wp.Nights,
			RoomCount:   0, // 默认0，需要计调填写
			Status:      "pending",
		}

		if _, err := session.Insert(req); err != nil {
			return err
		}
	}

	return nil
}

// UpdateTourGroup 更新旅行团
func (s *TourGroupService) UpdateTourGroup(group *repository.TourGroup) error {
	_, err := database.Engine.ID(group.ID).Update(group)
	return err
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

// GetRoomRequirements 获取房间需求列表
func (s *TourGroupService) GetRoomRequirements(groupID int) ([]*repository.RoomRequirement, error) {
	var requirements []*repository.RoomRequirement
	err := database.Engine.Where("tour_group_id = ?", groupID).Asc("stay_date").Find(&requirements)

	// 加载关联的预订信息
	for _, req := range requirements {
		var bookings []*repository.RoomBooking
		err := database.Engine.Where("room_requirement_id = ?", req.ID).Find(&bookings)
		if err == nil && len(bookings) > 0 {
			// 统计已预订数量
			bookedCount := 0
			for _, b := range bookings {
				if b.Status != "cancelled" {
					bookedCount += b.RoomCount
				}
			}
			// 更新状态
			if bookedCount >= req.RoomCount && req.RoomCount > 0 {
				req.Status = "booked"
			} else if bookedCount > 0 {
				req.Status = "partial"
			}
		}

		// 加载途径点信息
		waypoint := &repository.Waypoint{}
		has, _ := database.Engine.ID(req.WaypointID).Get(waypoint)
		if has {
			req.Waypoint = waypoint
		}
	}

	return requirements, err
}

// UpdateRoomRequirement 更新房间需求
func (s *TourGroupService) UpdateRoomRequirement(reqID int, roomTypeNeed string, roomCount int, remark string) error {
	req := &repository.RoomRequirement{
		RoomTypeNeed: roomTypeNeed,
		RoomCount:    roomCount,
		Remark:       remark,
	}
	_, err := database.Engine.ID(reqID).Cols("room_type_need", "room_count", "remark").Update(req)
	return err
}
