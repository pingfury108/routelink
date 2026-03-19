package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"routelink/internal/repository"
	"routelink/services"
)

// HotelHandler 酒店处理器
type HotelHandler struct {
	service *services.HotelService
}

func NewHotelHandler(service *services.HotelService) *HotelHandler {
	return &HotelHandler{service: service}
}

// ListHotels 获取酒店列表
func (h *HotelHandler) ListHotels(c *gin.Context) {
	city := c.Query("city")
	status := c.Query("status")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

	hotels, total, err := h.service.ListHotels(city, status, page, pageSize)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":      hotels,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// GetHotel 获取单个酒店
func (h *HotelHandler) GetHotel(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	hotel, err := h.service.GetHotel(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "hotel not found"})
		return
	}
	c.JSON(http.StatusOK, hotel)
}

// CreateHotel 创建酒店
func (h *HotelHandler) CreateHotel(c *gin.Context) {
	var hotel repository.Hotel
	if err := c.ShouldBindJSON(&hotel); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.CreateHotel(&hotel); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, hotel)
}

// UpdateHotel 更新酒店
func (h *HotelHandler) UpdateHotel(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var hotel repository.Hotel
	if err := c.ShouldBindJSON(&hotel); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	hotel.ID = id

	if err := h.service.UpdateHotel(&hotel); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, hotel)
}

// DeleteHotel 删除酒店
func (h *HotelHandler) DeleteHotel(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.service.DeleteHotel(id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

// ListRoomTypes 获取酒店房型列表
func (h *HotelHandler) ListRoomTypes(c *gin.Context) {
	hotelID, _ := strconv.Atoi(c.Param("id"))
	roomTypes, err := h.service.GetRoomTypesByHotel(hotelID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": roomTypes})
}

// CreateRoomType 创建房型
func (h *HotelHandler) CreateRoomType(c *gin.Context) {
	hotelID, _ := strconv.Atoi(c.Param("id"))
	var rt repository.RoomType
	if err := c.ShouldBindJSON(&rt); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	rt.HotelID = hotelID

	if err := h.service.CreateRoomType(&rt); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, rt)
}

// UpdateRoomType 更新房型
func (h *HotelHandler) UpdateRoomType(c *gin.Context) {
	roomTypeID, _ := strconv.Atoi(c.Param("roomTypeId"))
	var rt repository.RoomType
	if err := c.ShouldBindJSON(&rt); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	rt.ID = roomTypeID

	if err := h.service.UpdateRoomType(&rt); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, rt)
}

// DeleteRoomType 删除房型
func (h *HotelHandler) DeleteRoomType(c *gin.Context) {
	roomTypeID, _ := strconv.Atoi(c.Param("roomTypeId"))
	if err := h.service.DeleteRoomType(roomTypeID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "deleted"})
}

// GetSeasonalPrices 获取房型季节性价格
func (h *HotelHandler) GetSeasonalPrices(c *gin.Context) {
	roomTypeID, _ := strconv.Atoi(c.Param("roomTypeId"))
	prices, err := h.service.GetSeasonalPrices(roomTypeID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": prices})
}

// SetSeasonalPrice 设置季节性价格
func (h *HotelHandler) SetSeasonalPrice(c *gin.Context) {
	roomTypeID, _ := strconv.Atoi(c.Param("roomTypeId"))
	var req struct {
		Month int `json:"month" binding:"required,min=1,max=12"`
		Price int `json:"price" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.SetSeasonalPrice(roomTypeID, req.Month, req.Price); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "price set"})
}
