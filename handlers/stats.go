package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"routelink/services"
)

type StatsHandler struct {
	service *services.StatsService
}

func NewStatsHandler(service *services.StatsService) *StatsHandler {
	return &StatsHandler{service: service}
}

func (h *StatsHandler) GetBookingStats(c *gin.Context) {
	view := c.DefaultQuery("view", "hotel")
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")
	if startDate == "" || endDate == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "start_date and end_date are required"})
		return
	}
	if _, err := time.Parse("2006-01-02", startDate); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid start_date format, use YYYY-MM-DD"})
		return
	}
	if _, err := time.Parse("2006-01-02", endDate); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid end_date format, use YYYY-MM-DD"})
		return
	}
	if startDate > endDate {
		c.JSON(http.StatusBadRequest, gin.H{"error": "start_date must be <= end_date"})
		return
	}

	rows, err := h.service.GetBookingStats(services.BookingStatsQuery{
		View:      services.BookingStatsView(view),
		StartDate: startDate,
		EndDate:   endDate,
	})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	total := struct {
		BookingCount int `json:"booking_count"`
		Rooms        int `json:"rooms"`
		RoomNights   int `json:"room_nights"`
		Amount       int `json:"amount"`
	}{}
	for _, r := range rows {
		total.BookingCount += r.BookingCount
		total.Rooms += r.Rooms
		total.RoomNights += r.RoomNights
		total.Amount += r.Amount
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  rows,
		"total": total,
	})
}
