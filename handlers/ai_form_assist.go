package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"routelink/services"
)

// AIFormAssistHandler AI 表单辅助处理器
type AIFormAssistHandler struct {
	service *services.AIFormAssistService
}

func NewAIFormAssistHandler(service *services.AIFormAssistService) *AIFormAssistHandler {
	return &AIFormAssistHandler{service: service}
}

// Parse 解析自然语言为表单字段
func (h *AIFormAssistHandler) Parse(c *gin.Context) {
	var req services.FormAssistParseRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	resp, err := h.service.Parse(req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": resp})
}
