package services

import (
	"routelink/internal/database"
	"routelink/internal/repository"
	"xorm.io/xorm"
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

	buildQuery := func() *xorm.Session {
		s := database.Engine.NewSession()
		if status != "" {
			s = s.Where("status = ?", status)
		}
		return s
	}

	countSession := buildQuery()
	defer countSession.Close()
	total, err := countSession.Count(&repository.Route{})
	if err != nil {
		return nil, 0, err
	}

	findSession := buildQuery()
	defer findSession.Close()
	var routes []*repository.Route
	err = findSession.Limit(pageSize, (page-1)*pageSize).Find(&routes)
	if err != nil {
		return nil, 0, err
	}

	// 批量查询途径点
	if len(routes) > 0 {
		routeIDs := make([]int, 0, len(routes))
		for _, r := range routes {
			routeIDs = append(routeIDs, r.ID)
		}

		session := database.Engine.NewSession()
		defer session.Close()

		var waypoints []*repository.Waypoint
		err = session.In("route_id", routeIDs).Asc("sort_order").Find(&waypoints)
		if err != nil {
			return routes, total, nil // waypoints 查询失败不影响主数据返回
		}

		// 按 route_id 分组 waypoints
		wpMap := make(map[int][]*repository.Waypoint)
		for _, wp := range waypoints {
			wpMap[wp.RouteID] = append(wpMap[wp.RouteID], wp)
		}

		// 关联到各 route
		for _, r := range routes {
			r.Waypoints = wpMap[r.ID]
			// 如果是 nil，初始化为空数组避免 JSON omit
			if r.Waypoints == nil {
				r.Waypoints = []*repository.Waypoint{}
			}
		}
	}

	return routes, total, nil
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
	route.Waypoints = waypoints
	if route.Waypoints == nil {
		route.Waypoints = []*repository.Waypoint{}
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
	_, err := database.Engine.ID(route.ID).Cols("name", "description", "status").Update(route)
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
