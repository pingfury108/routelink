package services

import (
	"fmt"

	"routelink/internal/database"
)

type BookingStatsView string

const (
	BookingStatsViewHotel BookingStatsView = "hotel"
	BookingStatsViewGroup BookingStatsView = "group"
	BookingStatsViewRoute BookingStatsView = "route"
)

type BookingStatsQuery struct {
	View      BookingStatsView
	StartDate string
	EndDate   string
}

type BookingStatsRow struct {
	DimensionID   int    `json:"dimension_id" xorm:"'dimension_id'"`
	DimensionName string `json:"dimension_name" xorm:"'dimension_name'"`
	BookingCount  int    `json:"booking_count" xorm:"'booking_count'"`
	Rooms         int    `json:"rooms" xorm:"'rooms'"`
	RoomNights    int    `json:"room_nights" xorm:"'room_nights'"`
	Amount        int    `json:"amount" xorm:"'amount'"`
}

type StatsService struct{}

func NewStatsService() *StatsService {
	return &StatsService{}
}

func (s *StatsService) GetBookingStats(q BookingStatsQuery) ([]BookingStatsRow, error) {
	if q.View != BookingStatsViewHotel && q.View != BookingStatsViewGroup && q.View != BookingStatsViewRoute {
		return nil, fmt.Errorf("invalid view: %s", q.View)
	}

	// 过滤日期范围，排除已取消的订房和已取消的团
	baseCTE := `
WITH filtered_bookings AS (
	SELECT
		rb.hotel_id,
		rb.room_count,
		rb.price_per_night,
		rr.tour_group_id,
		CAST(MAX(0, julianday(MIN(substr(rb.check_out_date,1,10), date(?, '+1 day'))) - julianday(MAX(substr(rb.check_in_date,1,10), ?))) AS INTEGER) AS overlap_nights
	FROM room_bookings rb
	JOIN room_requirements rr ON rr.id = rb.room_requirement_id
	JOIN tour_groups tg ON tg.id = rr.tour_group_id
	WHERE substr(rb.check_in_date,1,10) <= ?
		AND substr(rb.check_out_date,1,10) > ?
		AND rb.status != 'cancelled'
		AND tg.status != 'cancelled'
)
`
	args := []interface{}{q.EndDate, q.StartDate, q.EndDate, q.StartDate}

	var query string
	switch q.View {
	case BookingStatsViewHotel:
		query = baseCTE + `
SELECT
	fb.hotel_id AS dimension_id,
	COALESCE(h.name, '酒店#' || fb.hotel_id) AS dimension_name,
	COUNT(*) AS booking_count,
	COALESCE(SUM(fb.room_count), 0) AS rooms,
	COALESCE(SUM(fb.room_count * fb.overlap_nights), 0) AS room_nights,
	COALESCE(SUM(fb.room_count * fb.overlap_nights * fb.price_per_night), 0) AS amount
FROM filtered_bookings fb
LEFT JOIN hotels h ON h.id = fb.hotel_id
WHERE fb.overlap_nights > 0
GROUP BY fb.hotel_id, h.name
ORDER BY room_nights DESC, rooms DESC, booking_count DESC`

	case BookingStatsViewGroup:
		query = baseCTE + `
SELECT
	fb.tour_group_id AS dimension_id,
	COALESCE(tg.group_code, '团#' || fb.tour_group_id) AS dimension_name,
	COUNT(*) AS booking_count,
	COALESCE(SUM(fb.room_count), 0) AS rooms,
	COALESCE(SUM(fb.room_count * fb.overlap_nights), 0) AS room_nights,
	COALESCE(SUM(fb.room_count * fb.overlap_nights * fb.price_per_night), 0) AS amount
FROM filtered_bookings fb
JOIN tour_groups tg ON tg.id = fb.tour_group_id
WHERE fb.overlap_nights > 0
GROUP BY fb.tour_group_id, tg.group_code
ORDER BY room_nights DESC, rooms DESC, booking_count DESC`

	case BookingStatsViewRoute:
		query = baseCTE + `
SELECT
	r.id AS dimension_id,
	COALESCE(r.name, '路线#' || r.id) AS dimension_name,
	COUNT(*) AS booking_count,
	COALESCE(SUM(fb.room_count), 0) AS rooms,
	COALESCE(SUM(fb.room_count * fb.overlap_nights), 0) AS room_nights,
	COALESCE(SUM(fb.room_count * fb.overlap_nights * fb.price_per_night), 0) AS amount
FROM filtered_bookings fb
JOIN tour_groups tg ON tg.id = fb.tour_group_id
JOIN routes r ON r.id = tg.route_id
WHERE fb.overlap_nights > 0
GROUP BY r.id, r.name
ORDER BY room_nights DESC, rooms DESC, booking_count DESC`
	}

	rows := make([]BookingStatsRow, 0)
	if err := database.Engine.SQL(query, args...).Find(&rows); err != nil {
		return nil, err
	}
	return rows, nil
}
