package services

import (
	"routelink/internal/database"
	"routelink/internal/repository"

	"xorm.io/xorm"
)

// HotelService 酒店服务
type HotelService struct{}

func NewHotelService() *HotelService {
	return &HotelService{}
}

// ListHotels 获取酒店列表
func (s *HotelService) ListHotels(city, status string, page, pageSize int) ([]*repository.Hotel, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	buildQuery := func() *xorm.Session {
		s := database.Engine.NewSession()
		if city != "" {
			s = s.Where("city = ?", city)
		}
		if status != "" {
			s = s.And("status = ?", status)
		}
		return s
	}

	countSession := buildQuery()
	defer countSession.Close()
	total, err := countSession.Count(&repository.Hotel{})
	if err != nil {
		return nil, 0, err
	}

	findSession := buildQuery()
	defer findSession.Close()
	var hotels []*repository.Hotel
	err = findSession.Limit(pageSize, (page-1)*pageSize).Find(&hotels)
	return hotels, total, err
}

// GetHotel 获取单个酒店
func (s *HotelService) GetHotel(id int) (*repository.Hotel, error) {
	hotel := &repository.Hotel{}
	has, err := database.Engine.ID(id).Get(hotel)
	if err != nil || !has {
		return nil, err
	}
	return hotel, nil
}

// CreateHotel 创建酒店
func (s *HotelService) CreateHotel(hotel *repository.Hotel) error {
	_, err := database.Engine.Insert(hotel)
	return err
}

// UpdateHotel 更新酒店
func (s *HotelService) UpdateHotel(hotel *repository.Hotel) error {
	_, err := database.Engine.ID(hotel.ID).Cols("name", "city", "address", "contact_name", "contact_phone", "status").Update(hotel)
	return err
}

// DeleteHotel 删除酒店
func (s *HotelService) DeleteHotel(id int) error {
	_, err := database.Engine.ID(id).Delete(&repository.Hotel{})
	return err
}

// GetRoomTypesByHotel 获取酒店的房型
func (s *HotelService) GetRoomTypesByHotel(hotelID int) ([]*repository.RoomType, error) {
	var roomTypes []*repository.RoomType
	err := database.Engine.Where("hotel_id = ?", hotelID).Find(&roomTypes)
	return roomTypes, err
}

// CreateRoomType 创建房型
func (s *HotelService) CreateRoomType(rt *repository.RoomType) error {
	_, err := database.Engine.Insert(rt)
	return err
}

// UpdateRoomType 更新房型
func (s *HotelService) UpdateRoomType(rt *repository.RoomType) error {
	_, err := database.Engine.ID(rt.ID).Cols("name", "base_price", "capacity", "description").Update(rt)
	return err
}

// DeleteRoomType 删除房型（同时删除关联的季节价格）
func (s *HotelService) DeleteRoomType(id int) error {
	_, _ = database.Engine.Where("room_type_id = ?", id).Delete(&repository.SeasonalPrice{})
	_, err := database.Engine.ID(id).Delete(&repository.RoomType{})
	return err
}

// GetSeasonalPrices 获取房型季节价格
func (s *HotelService) GetSeasonalPrices(roomTypeID int) ([]*repository.SeasonalPrice, error) {
	var prices []*repository.SeasonalPrice
	err := database.Engine.Where("room_type_id = ?", roomTypeID).Asc("month").Find(&prices)
	return prices, err
}

// SetSeasonalPrice 设置季节价格
func (s *HotelService) SetSeasonalPrice(roomTypeID, month, price int) error {
	// 检查是否已存在
	sp := &repository.SeasonalPrice{}
	has, err := database.Engine.Where("room_type_id = ? AND month = ?", roomTypeID, month).Get(sp)
	if err != nil {
		return err
	}

	if has {
		sp.Price = price
		_, err = database.Engine.ID(sp.ID).Update(sp)
	} else {
		sp = &repository.SeasonalPrice{
			RoomTypeID: roomTypeID,
			Month:      month,
			Price:      price,
		}
		_, err = database.Engine.Insert(sp)
	}
	return err
}

// GetRoomTypePrice 获取房型某月价格
func (s *HotelService) GetRoomTypePrice(roomTypeID int, month int) (int, error) {
	// 先查季节价格
	sp := &repository.SeasonalPrice{}
	has, err := database.Engine.Where("room_type_id = ? AND month = ?", roomTypeID, month).Get(sp)
	if err != nil {
		return 0, err
	}
	if has {
		return sp.Price, nil
	}

	// 没有则返回基础价格
	rt := &repository.RoomType{}
	has, err = database.Engine.ID(roomTypeID).Get(rt)
	if err != nil || !has {
		return 0, err
	}
	return rt.BasePrice, nil
}
