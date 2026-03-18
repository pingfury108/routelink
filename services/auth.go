package services

import (
	"crypto/subtle"
)

// AuthService 认证服务
type AuthService struct {
	adminKey string
}

// NewAuthService 创建认证服务
func NewAuthService(adminKey string) *AuthService {
	return &AuthService{adminKey: adminKey}
}

// ValidateAdminKey 验证管理员密钥
func (s *AuthService) ValidateAdminKey(key string) bool {
	return subtle.ConstantTimeCompare([]byte(key), []byte(s.adminKey)) == 1
}
