package handlers

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"routelink/internal/repository"
	"routelink/services"
)

// RoomHandler 房间调度处理器
type RoomHandler struct {
	service *services.RoomService
}

func NewRoomHandler(service *services.RoomService) *RoomHandler {
	return &RoomHandler{service: service}
}

// GetDailyNeeds 获取某天的房间需求（按城市汇总）
func (h *RoomHandler) GetDailyNeeds(c *gin.Context) {
	dateStr := c.Query("date")
	city := c.Query("city")

	date, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid date format, use YYYY-MM-DD"})
		return
	}

	needs, err := h.service.GetDailyNeeds(date, city)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": needs})
}

// GetDailyGroupStatus 获取某天的团队房态明细（用于日历下钻）
func (h *RoomHandler) GetDailyGroupStatus(c *gin.Context) {
	dateStr := c.Query("date")
	city := c.Query("city")

	date, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid date format, use YYYY-MM-DD"})
		return
	}

	statuses, err := h.service.GetDailyGroupStatus(date, city)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": statuses})
}

// GetCalendarView 获取日历视图（某月份）
func (h *RoomHandler) GetCalendarView(c *gin.Context) {
	monthStr := c.Query("month") // YYYY-MM
	city := c.Query("city")

	if monthStr == "" {
		monthStr = time.Now().Format("2006-01")
	}

	view, err := h.service.GetCalendarView(monthStr, city)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": view})
}

// GetCalendarGroups 获取某月每天的团队/路线摘要
func (h *RoomHandler) GetCalendarGroups(c *gin.Context) {
	monthStr := c.Query("month")
	city := c.Query("city")
	if monthStr == "" {
		monthStr = time.Now().Format("2006-01")
	}

	groups, err := h.service.GetCalendarGroups(monthStr, city)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": groups})
}

// GetAvailableHotels 获取某天某城市可用酒店
func (h *RoomHandler) GetAvailableHotels(c *gin.Context) {
	dateStr := c.Query("date")
	city := c.Query("city")

	date, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid date format"})
		return
	}

	hotels, err := h.service.GetAvailableHotels(city, date)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": hotels})
}

// CreateBooking 创建房间预订
func (h *RoomHandler) CreateBooking(c *gin.Context) {
	var booking repository.RoomBooking
	if err := c.ShouldBindJSON(&booking); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.CreateBooking(&booking); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, booking)
}

// GetBooking 获取预订详情
func (h *RoomHandler) GetBooking(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	booking, err := h.service.GetBooking(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "booking not found"})
		return
	}
	c.JSON(http.StatusOK, booking)
}

// UpdateBooking 更新预订
func (h *RoomHandler) UpdateBooking(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct {
		HotelID       *int    `json:"hotel_id"`
		RoomTypeID    *int    `json:"room_type_id"`
		RoomCount     *int    `json:"room_count"`
		PricePerNight *int    `json:"price_per_night"`
		Remark        *string `json:"remark"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.UpdateBooking(id, services.BookingPatch{
		HotelID:       req.HotelID,
		RoomTypeID:    req.RoomTypeID,
		RoomCount:     req.RoomCount,
		PricePerNight: req.PricePerNight,
		Remark:        req.Remark,
	}); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "updated"})
}

// CancelBooking 取消预订
func (h *RoomHandler) CancelBooking(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if err := h.service.CancelBooking(id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "cancelled"})
}

// ListBookingsByDateRange 按日期范围获取预订列表（含关联信息）
func (h *RoomHandler) ListBookingsByDateRange(c *gin.Context) {
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	if startDate == "" || endDate == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "start_date and end_date are required"})
		return
	}
	bookings, err := h.service.ListBookingsByDateRange(startDate, endDate)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": bookings})
}

// ListBookings 获取预订列表
func (h *RoomHandler) ListBookings(c *gin.Context) {
	hotelID, _ := strconv.Atoi(c.Query("hotel_id"))
	groupID, _ := strconv.Atoi(c.Query("group_id"))
	dateStr := c.Query("date")

	var date *time.Time
	if dateStr != "" {
		d, _ := time.Parse("2006-01-02", dateStr)
		date = &d
	}

	bookings, err := h.service.ListBookings(hotelID, groupID, date)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": bookings})
}
