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
	status := c.Query("status")
	routeID, _ := strconv.Atoi(c.Query("route_id"))
	coordinatorID, _ := strconv.Atoi(c.Query("coordinator_id"))
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

	groups, total, err := h.service.ListTourGroups(status, routeID, coordinatorID, page, pageSize)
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
	var group repository.TourGroup
	if err := c.ShouldBindJSON(&group); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	group.ID = id

	if err := h.service.UpdateTourGroup(&group); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, group)
}

// UpdateTourGroupStatus 更新旅行团状态
func (h *TourGroupHandler) UpdateTourGroupStatus(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct {
		Status string `json:"status" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.UpdateTourGroupStatus(id, req.Status); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "status updated"})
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
