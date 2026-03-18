package services

import (
	"routelink/internal/database"
	"routelink/internal/repository"
)

// CoordinatorService 计调服务
type CoordinatorService struct{}

func NewCoordinatorService() *CoordinatorService {
	return &CoordinatorService{}
}

// ListCoordinators 获取计调列表
func (s *CoordinatorService) ListCoordinators(status string) ([]*repository.Coordinator, error) {
	var coordinators []*repository.Coordinator
	session := database.Engine.NewSession()
	defer session.Close()

	if status != "" {
		session = session.Where("status = ?", status)
	}

	err := session.Find(&coordinators)
	return coordinators, err
}

// CreateCoordinator 创建计调
func (s *CoordinatorService) CreateCoordinator(c *repository.Coordinator) error {
	_, err := database.Engine.Insert(c)
	return err
}

// UpdateCoordinator 更新计调
func (s *CoordinatorService) UpdateCoordinator(c *repository.Coordinator) error {
	_, err := database.Engine.ID(c.ID).Update(c)
	return err
}

// DeleteCoordinator 删除计调
func (s *CoordinatorService) DeleteCoordinator(id int) error {
	_, err := database.Engine.ID(id).Delete(&repository.Coordinator{})
	return err
}
