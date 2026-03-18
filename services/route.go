package services

import (
	"routelink/internal/database"
	"routelink/internal/repository"
)

// RouteService 路线服务
type RouteService struct{}

func NewRouteService() *RouteService {
	return &RouteService{}
}

// ListRoutes 获取路线列表
func (s *RouteService) ListRoutes(status string, page, pageSize int) ([]*repository.Route, int64, error) {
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

	total, err := session.Count(&repository.Route{})
	if err != nil {
		return nil, 0, err
	}

	var routes []*repository.Route
	err = session.Limit(pageSize, (page-1)*pageSize).Find(&routes)
	return routes, total, err
}

// GetRoute 获取单个路线
func (s *RouteService) GetRoute(id int) (*repository.Route, error) {
	route := &repository.Route{}
	has, err := database.Engine.ID(id).Get(route)
	if err != nil || !has {
		return nil, err
	}
	return route, nil
}

// GetRouteWithWaypoints 获取路线及途径点
func (s *RouteService) GetRouteWithWaypoints(id int) (*repository.Route, error) {
	route, err := s.GetRoute(id)
	if err != nil {
		return nil, err
	}

	var waypoints []*repository.Waypoint
	err = database.Engine.Where("route_id = ?", id).Asc("sort_order").Find(&waypoints)
	if err != nil {
		return nil, err
	}

	// 计算总天数
	totalDays := 0
	for _, wp := range waypoints {
		if wp.DayNum+wp.Nights > totalDays {
			totalDays = wp.DayNum + wp.Nights
		}
	}
	route.TotalDays = totalDays

	return route, nil
}

// CreateRoute 创建路线（含途径点）
func (s *RouteService) CreateRoute(route *repository.Route, waypoints []repository.Waypoint) error {
	session := database.Engine.NewSession()
	defer session.Close()

	if err := session.Begin(); err != nil {
		return err
	}

	// 插入路线
	if _, err := session.Insert(route); err != nil {
		session.Rollback()
		return err
	}

	// 插入途径点
	for i := range waypoints {
		waypoints[i].RouteID = route.ID
		if _, err := session.Insert(&waypoints[i]); err != nil {
			session.Rollback()
			return err
		}
	}

	// 更新总天数
	totalDays := 0
	for _, wp := range waypoints {
		if wp.DayNum+wp.Nights > totalDays {
			totalDays = wp.DayNum + wp.Nights
		}
	}
	route.TotalDays = totalDays
	session.ID(route.ID).Cols("total_days").Update(route)

	return session.Commit()
}

// UpdateRoute 更新路线
func (s *RouteService) UpdateRoute(route *repository.Route) error {
	_, err := database.Engine.ID(route.ID).Update(route)
	return err
}

// DeleteRoute 删除路线
func (s *RouteService) DeleteRoute(id int) error {
	session := database.Engine.NewSession()
	defer session.Close()

	if err := session.Begin(); err != nil {
		return err
	}

	// 删除途径点
	if _, err := session.Where("route_id = ?", id).Delete(&repository.Waypoint{}); err != nil {
		session.Rollback()
		return err
	}

	// 删除路线
	if _, err := session.ID(id).Delete(&repository.Route{}); err != nil {
		session.Rollback()
		return err
	}

	return session.Commit()
}

// UpdateWaypoints 更新途径点
func (s *RouteService) UpdateWaypoints(routeID int, waypoints []repository.Waypoint) error {
	session := database.Engine.NewSession()
	defer session.Close()

	if err := session.Begin(); err != nil {
		return err
	}

	// 删除旧途径点
	if _, err := session.Where("route_id = ?", routeID).Delete(&repository.Waypoint{}); err != nil {
		session.Rollback()
		return err
	}

	// 插入新途径点
	for i := range waypoints {
		waypoints[i].RouteID = routeID
		if _, err := session.Insert(&waypoints[i]); err != nil {
			session.Rollback()
			return err
		}
	}

	// 更新总天数
	totalDays := 0
	for _, wp := range waypoints {
		if wp.DayNum+wp.Nights > totalDays {
			totalDays = wp.DayNum + wp.Nights
		}
	}
	session.ID(routeID).Cols("total_days").Update(&repository.Route{TotalDays: totalDays})

	return session.Commit()
}
