package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"routelink/services"
)

// AuthHandler 认证处理器
type AuthHandler struct {
	service *services.AuthService
}

// NewAuthHandler 创建认证处理器
func NewAuthHandler(service *services.AuthService) *AuthHandler {
	return &AuthHandler{service: service}
}

// ValidateRequest 验证请求
type ValidateRequest struct {
	Key string `json:"key" binding:"required"`
}

// Validate 验证管理员密钥
func (h *AuthHandler) Validate(c *gin.Context) {
	var req ValidateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if h.service.ValidateAdminKey(req.Key) {
		c.JSON(http.StatusOK, gin.H{"valid": true})
	} else {
		c.JSON(http.StatusUnauthorized, gin.H{"valid": false})
	}
}
