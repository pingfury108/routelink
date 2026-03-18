package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"routelink/internal/repository"
	"routelink/services"
)

// CoordinatorHandler 计调处理器
type CoordinatorHandler struct {
	service *services.CoordinatorService
}

func NewCoordinatorHandler(service *services.CoordinatorService) *CoordinatorHandler {
	return &CoordinatorHandler{service: service}
}

// ListCoordinators 获取计调列表
func (h *CoordinatorHandler) ListCoordinators(c *gin.Context) {
	status := c.DefaultQuery("status", "active")
	coordinators, err := h.service.ListCoordinators(status)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": coordinators})
}

// CreateCoordinator 创建计调
func (h *CoordinatorHandler) CreateCoordinator(c *gin.Context) {
	var coordinator repository.Coordinator
	if err := c.ShouldBindJSON(&coordinator); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.CreateCoordinator(&coordinator); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, coordinator)
}

// UpdateCoordinator 更新计调
func (h *CoordinatorHandler) UpdateCoordinator(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var coordinator repository.Coordinator
	if err := c.ShouldBindJSON(&coordinator); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	coordinator.ID = id

	if err := h.service.UpdateCoordinator(&coordinator); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, coordinator)
}

// DeleteCoordinator 删除计调
func (h *CoordinatorHandler) DeleteCoordinator(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.service.DeleteCoordinator(id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}
