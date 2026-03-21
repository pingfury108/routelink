package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"routelink/internal/repository"
	"routelink/services"
)

// TourGroupHandler 旅行团处理器
type TourGroupHandler struct {
	service *services.TourGroupService
}

func NewTourGroupHandler(service *services.TourGroupService) *TourGroupHandler {
	return &TourGroupHandler{service: service}
}

// ListTourGroups 获取旅行团列表
func (h *TourGroupHandler) ListTourGroups(c *gin.Context) {
	routeID, _ := strconv.Atoi(c.Query("route_id"))
	coordinatorID, _ := strconv.Atoi(c.Query("coordinator_id"))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

	groups, total, err := h.service.ListTourGroups(routeID, coordinatorID, page, pageSize)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":      groups,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// GetTourGroup 获取单个旅行团（含房间需求）
func (h *TourGroupHandler) GetTourGroup(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	group, err := h.service.GetTourGroupWithRequirements(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "tour group not found"})
		return
	}
	c.JSON(http.StatusOK, group)
}

// CreateTourGroup 创建旅行团
func (h *TourGroupHandler) CreateTourGroup(c *gin.Context) {
	var group repository.TourGroup
	if err := c.ShouldBindJSON(&group); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.CreateTourGroup(&group); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, group)
}

// UpdateTourGroup 更新旅行团
func (h *TourGroupHandler) UpdateTourGroup(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var patch struct {
		GroupCode     string `json:"group_code"`
		CoordinatorID int    `json:"coordinator_id"`
		DriverName    string `json:"driver_name"`
		DriverPhone   string `json:"driver_phone"`
		GuideName     string `json:"guide_name"`
		GuidePhone    string `json:"guide_phone"`
		PeopleCount   int    `json:"people_count"`
		Remark        string `json:"remark"`
	}
	if err := c.ShouldBindJSON(&patch); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	group := repository.TourGroup{
		ID:            id,
		GroupCode:     patch.GroupCode,
		CoordinatorID: patch.CoordinatorID,
		DriverName:    patch.DriverName,
		DriverPhone:   patch.DriverPhone,
		GuideName:     patch.GuideName,
		GuidePhone:    patch.GuidePhone,
		PeopleCount:   patch.PeopleCount,
		Remark:        patch.Remark,
	}

	if err := h.service.UpdateTourGroup(&group); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, group)
}

// RescheduleTourGroup 修改出发日期并联动更新需求和预订日期
func (h *TourGroupHandler) RescheduleTourGroup(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct {
		StartDate string `json:"start_date" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.service.RescheduleStartDate(id, req.StartDate); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "rescheduled"})
}

// DeleteTourGroup 删除旅行团
func (h *TourGroupHandler) DeleteTourGroup(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.service.DeleteTourGroup(id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

// GetRoomRequirements 获取团的房间需求
func (h *TourGroupHandler) GetRoomRequirements(c *gin.Context) {
	groupID, _ := strconv.Atoi(c.Param("id"))
	requirements, err := h.service.GetRoomRequirements(groupID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": requirements})
}

// UpdateRoomRequirement 更新房间需求
func (h *TourGroupHandler) UpdateRoomRequirement(c *gin.Context) {
	reqID, _ := strconv.Atoi(c.Param("reqId"))
	var req struct {
		RoomTypeNeed *string `json:"room_type_need"`
		RoomCount    *int    `json:"room_count"`
		Remark       *string `json:"remark"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.UpdateRoomRequirement(reqID, req.RoomTypeNeed, req.RoomCount, req.Remark); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}
