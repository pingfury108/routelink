package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"routelink/internal/repository"
	"routelink/services"
)

// RouteHandler 路线处理器
type RouteHandler struct {
	service *services.RouteService
}

func NewRouteHandler(service *services.RouteService) *RouteHandler {
	return &RouteHandler{service: service}
}

// ListRoutes 获取路线列表
func (h *RouteHandler) ListRoutes(c *gin.Context) {
	status := c.Query("status") // 不传则查询所有状态
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

	routes, total, err := h.service.ListRoutes(status, page, pageSize)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":      routes,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// GetRoute 获取单个路线（包含途径点）
func (h *RouteHandler) GetRoute(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	route, err := h.service.GetRouteWithWaypoints(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "route not found"})
		return
	}
	c.JSON(http.StatusOK, route)
}

// CreateRoute 创建路线
func (h *RouteHandler) CreateRoute(c *gin.Context) {
	var req struct {
		Name        string                `json:"name" binding:"required"`
		Description string                `json:"description"`
		Status      string                `json:"status"`
		Waypoints   []repository.Waypoint `json:"waypoints" binding:"required,dive"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	route := &repository.Route{
		Name:        req.Name,
		Description: req.Description,
		Status:      req.Status,
	}
	if route.Status == "" {
		route.Status = "active"
	}

	if err := h.service.CreateRoute(route, req.Waypoints); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, route)
}

// UpdateRoute 更新路线
func (h *RouteHandler) UpdateRoute(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var route repository.Route
	if err := c.ShouldBindJSON(&route); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	route.ID = id

	if err := h.service.UpdateRoute(&route); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, route)
}

// DeleteRoute 删除路线
func (h *RouteHandler) DeleteRoute(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.service.DeleteRoute(id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

// UpdateWaypoints 更新途径点
func (h *RouteHandler) UpdateWaypoints(c *gin.Context) {
	routeID, _ := strconv.Atoi(c.Param("id"))
	var waypoints []repository.Waypoint
	if err := c.ShouldBindJSON(&waypoints); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.UpdateWaypoints(routeID, waypoints); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "waypoints updated"})
}
