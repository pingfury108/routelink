package services

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

type FormAssistOption struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

type FormAssistContext struct {
	Locale   string                        `json:"locale"`
	Timezone string                        `json:"timezone"`
	Options  map[string][]FormAssistOption `json:"options"`
	Extra    map[string]interface{}        `json:"extra"`
}

type FormAssistParseRequest struct {
	FormType string            `json:"form_type" binding:"required"`
	Text     string            `json:"text" binding:"required"`
	Context  FormAssistContext `json:"context"`
}

type FormAssistParseResponse struct {
	Values        map[string]interface{} `json:"values"`
	MissingFields []string               `json:"missing_fields"`
	Confidence    float64                `json:"confidence"`
	Warnings      []string               `json:"warnings"`
}

type formSpec struct {
	AllowedFields []string
	Required      []string
	Instructions  string
}

type llmClient interface {
	ExtractJSON(ctx context.Context, systemPrompt, userPrompt string) (string, error)
}

type AIFormAssistService struct {
	client llmClient
	specs  map[string]formSpec
	cfg    AIFormAssistConfig
}

type AIFormAssistConfig struct {
	BaseURL string
	Model   string
	HasKey  bool
}

func NewAIFormAssistServiceFromEnv() *AIFormAssistService {
	baseURL := getenvFirst("AI_BASE_URL", "DEEPSEEK_BASE_URL", "https://api.deepseek.com")
	apiKey := getenvFirst("AI_API_KEY", "DEEPSEEK_API_KEY", "")
	model := getenvFirst("AI_MODEL", "DEEPSEEK_MODEL", "deepseek-chat")

	client := &openAICompatClient{
		httpClient: &http.Client{Timeout: 25 * time.Second},
		baseURL:    strings.TrimRight(baseURL, "/"),
		apiKey:     apiKey,
		model:      model,
	}

	return &AIFormAssistService{
		client: client,
		cfg: AIFormAssistConfig{
			BaseURL: strings.TrimRight(baseURL, "/"),
			Model:   model,
			HasKey:  strings.TrimSpace(apiKey) != "",
		},
		specs: map[string]formSpec{
			"tour_group_create": {
				AllowedFields: []string{
					"group_code", "route_id", "route_name", "coordinator_id", "coordinator_name",
					"start_date", "driver_name", "driver_phone", "guide_name", "guide_phone",
					"people_count", "status", "remark",
				},
				Required:     []string{"group_code", "route_id", "coordinator_id", "start_date"},
				Instructions: "提取旅行团创建信息。日期统一输出 YYYY-MM-DD；人数为整数；状态限定 planned/confirmed/ongoing/completed/cancelled。",
			},
			"tour_group_update": {
				AllowedFields: []string{
					"group_code", "route_id", "route_name", "coordinator_id", "coordinator_name",
					"start_date", "driver_name", "driver_phone", "guide_name", "guide_phone",
					"people_count", "status", "remark",
				},
				Required:     []string{"group_code"},
				Instructions: "提取旅行团编辑信息。日期统一输出 YYYY-MM-DD；人数为整数；状态限定 planned/confirmed/ongoing/completed/cancelled。",
			},
			"hotel_batch": {
				AllowedFields: []string{"hotels"},
				Required:      []string{"hotels"},
				Instructions:  `提取批量酒店信息，输出格式：{"hotels":[{"name":"必填","city":"必填","address":"可选","room_types":[{"name":"房型名","base_price":分}]}]}。base_price 单位为分（元×100，如298元=29800），没有房型时 room_types 输出空数组。`,
			},
			"hotel_create": {
				AllowedFields: []string{"name", "city", "address", "contact_name", "contact_phone"},
				Required:      []string{"name", "city"},
				Instructions:  "提取酒店创建信息。",
			},
			"hotel_update": {
				AllowedFields: []string{"name", "city", "address", "contact_name", "contact_phone"},
				Required:      []string{"name"},
				Instructions:  "提取酒店编辑信息。",
			},
			"room_type_upsert": {
				AllowedFields: []string{"name", "base_price", "capacity", "description"},
				Required:      []string{"name"},
				Instructions:  "提取房型信息。base_price 为分，capacity 为整数。",
			},
			"seasonal_price_set": {
				AllowedFields: []string{"month", "price"},
				Required:      []string{"month", "price"},
				Instructions:  "提取季节价格设置，month 为 1-12，price 为分。",
			},
			"coordinator_upsert": {
				AllowedFields: []string{"name", "phone", "status"},
				Required:      []string{"name"},
				Instructions:  "提取计调信息。状态限定 active/inactive。",
			},
			"route_upsert": {
				AllowedFields: []string{"name", "description", "status", "waypoints"},
				Required:      []string{"name"},
				Instructions:  "提取路线信息。状态限定 active/inactive。waypoints 为数组，每项字段 city/day_num/nights/sort_order。",
			},
			"room_requirement_update": {
				AllowedFields: []string{"room_type_need", "room_count", "remark"},
				Required:      []string{},
				Instructions:  "提取房间需求更新信息。room_count 为整数。",
			},
			"room_booking_upsert": {
				AllowedFields: []string{
					"hotel_id", "hotel_name",
					"room_type_id", "room_type_name",
					"room_count", "price_per_night", "remark", "status",
				},
				Required:     []string{"hotel_id", "room_type_id", "room_count"},
				Instructions: "提取预订信息。status 限定 confirmed/cancelled/completed。",
			},
		},
	}
}

func (s *AIFormAssistService) Config() AIFormAssistConfig {
	return s.cfg
}

func (s *AIFormAssistService) Parse(req FormAssistParseRequest) (*FormAssistParseResponse, error) {
	spec, ok := s.specs[req.FormType]
	if !ok {
		return nil, fmt.Errorf("unsupported form_type: %s", req.FormType)
	}
	text := strings.TrimSpace(req.Text)
	if text == "" {
		return nil, errors.New("text is required")
	}

	// 1. 优先走模型解析
	values, warnings := s.parseWithModel(req, spec)

	// 2. 模型缺失时用启发式补全关键字段
	heuristicFill(req, values)

	// 3. 规范化 + 候选映射 + 白名单过滤
	normalized, normWarnings := normalizeValues(req, spec, values)
	warnings = append(warnings, normWarnings...)

	missing := missingRequired(spec.Required, normalized)
	confidence := calcConfidence(spec.Required, spec.AllowedFields, normalized)

	return &FormAssistParseResponse{
		Values:        normalized,
		MissingFields: missing,
		Confidence:    confidence,
		Warnings:      dedupStrings(warnings),
	}, nil
}

func (s *AIFormAssistService) parseWithModel(req FormAssistParseRequest, spec formSpec) (map[string]interface{}, []string) {
	if s.client == nil {
		return map[string]interface{}{}, []string{"AI client not configured"}
	}

	systemPrompt := buildSystemPrompt(req.FormType, spec)
	userPrompt := buildUserPrompt(req)

	raw, err := s.client.ExtractJSON(context.Background(), systemPrompt, userPrompt)
	if err != nil {
		return map[string]interface{}{}, []string{fmt.Sprintf("AI parse fallback: %v", err)}
	}

	jsonText := extractJSONObject(raw)
	if jsonText == "" {
		return map[string]interface{}{}, []string{"AI response is not valid JSON object"}
	}

	var parsed map[string]interface{}
	if err := json.Unmarshal([]byte(jsonText), &parsed); err != nil {
		return map[string]interface{}{}, []string{fmt.Sprintf("AI JSON unmarshal fallback: %v", err)}
	}

	return parsed, nil
}

func buildSystemPrompt(formType string, spec formSpec) string {
	allowed := strings.Join(spec.AllowedFields, ",")
	required := strings.Join(spec.Required, ",")
	return strings.Join([]string{
		"你是表单结构化提取助手。",
		"必须仅输出一个 JSON 对象，不要 Markdown、不要解释。",
		"不要输出未在白名单中的字段。",
		fmt.Sprintf("form_type=%s", formType),
		fmt.Sprintf("allowed_fields=%s", allowed),
		fmt.Sprintf("required_fields=%s", required),
		spec.Instructions,
	}, "\n")
}

func buildUserPrompt(req FormAssistParseRequest) string {
	ctxBytes, _ := json.Marshal(req.Context)
	return fmt.Sprintf("用户输入:\n%s\n\n上下文(JSON):\n%s", req.Text, string(ctxBytes))
}

func normalizeValues(req FormAssistParseRequest, spec formSpec, raw map[string]interface{}) (map[string]interface{}, []string) {
	allowedSet := make(map[string]struct{}, len(spec.AllowedFields))
	for _, f := range spec.AllowedFields {
		allowedSet[f] = struct{}{}
	}

	result := make(map[string]interface{})
	warnings := make([]string, 0)

	for key, value := range raw {
		if _, ok := allowedSet[key]; !ok {
			continue
		}

		switch key {
		case "people_count", "route_id", "coordinator_id":
			if iv, ok := toInt(value); ok {
				result[key] = iv
			}
		case "hotel_id", "room_type_id", "room_count", "price_per_night":
			if iv, ok := toInt(value); ok {
				result[key] = iv
			}
		case "month", "price", "base_price", "capacity":
			if iv, ok := toInt(value); ok {
				result[key] = iv
			}
		case "start_date":
			if sv, ok := toString(value); ok {
				if date, ok := normalizeDate(sv); ok {
					result[key] = date
				}
			}
		case "hotels":
			if arr, ok := value.([]interface{}); ok && len(arr) > 0 {
				result[key] = arr
			}
		case "waypoints":
			if wps, ok := toWaypoints(value); ok && len(wps) > 0 {
				result[key] = wps
			}
		case "status":
			if sv, ok := toString(value); ok {
				ns := normalizeStatus(req.FormType, sv)
				if ns != "" {
					result[key] = ns
				}
			}
		default:
			if sv, ok := toString(value); ok {
				if sv != "" {
					result[key] = sv
				}
			}
		}
	}

	// 名称映射到 ID
	if _, ok := result["route_id"]; !ok {
		if name, ok := result["route_name"].(string); ok && name != "" {
			if id, ok := mapOptionNameToID(req.Context.Options["routes"], name); ok {
				result["route_id"] = id
			} else {
				warnings = append(warnings, "无法从 route_name 匹配 route_id")
			}
		}
	}
	if _, ok := result["coordinator_id"]; !ok {
		if name, ok := result["coordinator_name"].(string); ok && name != "" {
			if id, ok := mapOptionNameToID(req.Context.Options["coordinators"], name); ok {
				result["coordinator_id"] = id
			} else {
				warnings = append(warnings, "无法从 coordinator_name 匹配 coordinator_id")
			}
		}
	}
	if _, ok := result["hotel_id"]; !ok {
		if name, ok := result["hotel_name"].(string); ok && name != "" {
			if id, ok := mapOptionNameToID(req.Context.Options["hotels"], name); ok {
				result["hotel_id"] = id
			} else {
				warnings = append(warnings, "无法从 hotel_name 匹配 hotel_id")
			}
		}
	}
	if _, ok := result["room_type_id"]; !ok {
		if name, ok := result["room_type_name"].(string); ok && name != "" {
			if id, ok := mapOptionNameToID(req.Context.Options["room_types"], name); ok {
				result["room_type_id"] = id
			} else {
				warnings = append(warnings, "无法从 room_type_name 匹配 room_type_id")
			}
		}
	}

	delete(result, "route_name")
	delete(result, "coordinator_name")
	delete(result, "hotel_name")
	delete(result, "room_type_name")

	return result, warnings
}

func heuristicFill(req FormAssistParseRequest, values map[string]interface{}) {
	text := req.Text

	if _, ok := values["start_date"]; !ok {
		if date, ok := normalizeDate(text); ok {
			values["start_date"] = date
		}
	}
	if _, ok := values["driver_phone"]; !ok {
		if phone, ok := firstCNPhone(text); ok {
			values["driver_phone"] = phone
		}
	}
	if _, ok := values["contact_phone"]; !ok {
		if phone, ok := firstCNPhone(text); ok {
			values["contact_phone"] = phone
		}
	}
}

func missingRequired(required []string, values map[string]interface{}) []string {
	missing := make([]string, 0)
	for _, f := range required {
		v, ok := values[f]
		if !ok {
			missing = append(missing, f)
			continue
		}
		switch tv := v.(type) {
		case string:
			if strings.TrimSpace(tv) == "" {
				missing = append(missing, f)
			}
		case int:
			if tv == 0 {
				missing = append(missing, f)
			}
		}
	}
	return missing
}

func calcConfidence(required []string, allowed []string, values map[string]interface{}) float64 {
	if len(required) == 0 {
		return 0.5
	}
	filledRequired := 0
	for _, f := range required {
		if _, ok := values[f]; ok {
			filledRequired++
		}
	}
	requiredScore := float64(filledRequired) / float64(len(required))
	coverageScore := float64(len(values)) / float64(maxInt(len(allowed), 1))
	c := 0.75*requiredScore + 0.25*coverageScore
	if c > 1 {
		return 1
	}
	if c < 0 {
		return 0
	}
	return c
}

type openAICompatClient struct {
	httpClient *http.Client
	baseURL    string
	apiKey     string
	model      string
}

func (c *openAICompatClient) ExtractJSON(ctx context.Context, systemPrompt, userPrompt string) (string, error) {
	if strings.TrimSpace(c.apiKey) == "" {
		return "", errors.New("AI API key is empty")
	}
	if c.httpClient == nil {
		c.httpClient = &http.Client{Timeout: 25 * time.Second}
	}
	endpoint := c.baseURL + "/chat/completions"

	type msg struct {
		Role    string `json:"role"`
		Content string `json:"content"`
	}
	payload := map[string]interface{}{
		"model": c.model,
		"messages": []msg{
			{Role: "system", Content: systemPrompt},
			{Role: "user", Content: userPrompt},
		},
		"temperature":     0.1,
		"response_format": map[string]string{"type": "json_object"},
	}
	body, _ := json.Marshal(payload)

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	httpReq.Header.Set("Authorization", "Bearer "+c.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("AI request failed: %s", strings.TrimSpace(string(respBytes)))
	}

	var completion struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(respBytes, &completion); err != nil {
		return "", err
	}
	if len(completion.Choices) == 0 {
		return "", errors.New("empty AI choices")
	}
	return completion.Choices[0].Message.Content, nil
}

func extractJSONObject(text string) string {
	trimmed := strings.TrimSpace(text)
	if strings.HasPrefix(trimmed, "```") {
		trimmed = strings.TrimPrefix(trimmed, "```json")
		trimmed = strings.TrimPrefix(trimmed, "```")
		trimmed = strings.TrimSuffix(trimmed, "```")
		trimmed = strings.TrimSpace(trimmed)
	}
	if strings.HasPrefix(trimmed, "{") && strings.HasSuffix(trimmed, "}") {
		return trimmed
	}
	start := strings.Index(trimmed, "{")
	end := strings.LastIndex(trimmed, "}")
	if start >= 0 && end > start {
		return strings.TrimSpace(trimmed[start : end+1])
	}
	return ""
}

func normalizeDate(input string) (string, bool) {
	s := strings.TrimSpace(input)
	if s == "" {
		return "", false
	}

	layoutCandidates := []string{"2006-01-02", "2006/01/02", "2006.01.02"}
	for _, layout := range layoutCandidates {
		if t, err := time.Parse(layout, s); err == nil {
			return t.Format("2006-01-02"), true
		}
	}

	re := regexp.MustCompile(`(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})`)
	if m := re.FindStringSubmatch(s); len(m) == 4 {
		y, _ := strconv.Atoi(m[1])
		mon, _ := strconv.Atoi(m[2])
		d, _ := strconv.Atoi(m[3])
		if validDate(y, mon, d) {
			return fmt.Sprintf("%04d-%02d-%02d", y, mon, d), true
		}
	}

	reMD := regexp.MustCompile(`(\d{1,2})月(\d{1,2})`) // 默认当前年
	if m := reMD.FindStringSubmatch(s); len(m) == 3 {
		now := time.Now()
		mon, _ := strconv.Atoi(m[1])
		d, _ := strconv.Atoi(m[2])
		if validDate(now.Year(), mon, d) {
			return fmt.Sprintf("%04d-%02d-%02d", now.Year(), mon, d), true
		}
	}

	return "", false
}

func normalizeStatus(formType, status string) string {
	s := strings.ToLower(strings.TrimSpace(status))
	s = strings.ReplaceAll(s, " ", "")
	if formType == "route_upsert" || formType == "coordinator_upsert" {
		switch s {
		case "active", "启用", "正常", "在职":
			return "active"
		case "inactive", "停用", "禁用", "离职":
			return "inactive"
		default:
			return ""
		}
	}
	if formType == "tour_group_create" {
		switch s {
		case "planned", "计划中":
			return "planned"
		case "confirmed", "已确认":
			return "confirmed"
		case "ongoing", "进行中", "开始":
			return "ongoing"
		case "completed", "已完成", "完成":
			return "completed"
		case "cancelled", "已取消", "取消":
			return "cancelled"
		default:
			return ""
		}
	}
	if formType == "tour_group_update" {
		switch s {
		case "planned", "计划中":
			return "planned"
		case "confirmed", "已确认":
			return "confirmed"
		case "ongoing", "进行中", "开始":
			return "ongoing"
		case "completed", "已完成", "完成":
			return "completed"
		case "cancelled", "已取消", "取消":
			return "cancelled"
		default:
			return ""
		}
	}
	if formType == "room_booking_upsert" {
		switch s {
		case "confirmed", "已确认", "确认":
			return "confirmed"
		case "cancelled", "已取消", "取消":
			return "cancelled"
		case "completed", "已完成", "完成":
			return "completed"
		default:
			return ""
		}
	}
	return s
}

func mapOptionNameToID(options []FormAssistOption, input string) (int, bool) {
	query := strings.TrimSpace(strings.ToLower(input))
	if query == "" {
		return 0, false
	}
	for _, opt := range options {
		name := strings.ToLower(strings.TrimSpace(opt.Name))
		if name == query {
			return opt.ID, true
		}
	}
	for _, opt := range options {
		name := strings.ToLower(strings.TrimSpace(opt.Name))
		if strings.Contains(name, query) || strings.Contains(query, name) {
			return opt.ID, true
		}
	}
	return 0, false
}

func firstCNPhone(text string) (string, bool) {
	re := regexp.MustCompile(`1\d{10}`)
	if s := re.FindString(text); s != "" {
		return s, true
	}
	return "", false
}

func toInt(v interface{}) (int, bool) {
	switch tv := v.(type) {
	case float64:
		return int(tv), true
	case float32:
		return int(tv), true
	case int:
		return tv, true
	case int32:
		return int(tv), true
	case int64:
		return int(tv), true
	case string:
		s := strings.TrimSpace(tv)
		if s == "" {
			return 0, false
		}
		re := regexp.MustCompile(`\d+`)
		num := re.FindString(s)
		if num == "" {
			return 0, false
		}
		i, err := strconv.Atoi(num)
		if err != nil {
			return 0, false
		}
		return i, true
	default:
		return 0, false
	}
}

func toString(v interface{}) (string, bool) {
	switch tv := v.(type) {
	case string:
		return strings.TrimSpace(tv), true
	case json.Number:
		return tv.String(), true
	case float64, float32, int, int32, int64:
		return fmt.Sprintf("%v", tv), true
	default:
		return "", false
	}
}

func getenvFirst(keys ...string) string {
	for _, key := range keys {
		if v := strings.TrimSpace(os.Getenv(key)); v != "" {
			return v
		}
	}
	return ""
}

func dedupStrings(list []string) []string {
	if len(list) == 0 {
		return []string{}
	}
	seen := map[string]struct{}{}
	res := make([]string, 0, len(list))
	for _, item := range list {
		item = strings.TrimSpace(item)
		if item == "" {
			continue
		}
		if _, ok := seen[item]; ok {
			continue
		}
		seen[item] = struct{}{}
		res = append(res, item)
	}
	sort.Strings(res)
	return res
}

func validDate(year, month, day int) bool {
	if year < 1970 || month < 1 || month > 12 || day < 1 || day > 31 {
		return false
	}
	t := time.Date(year, time.Month(month), day, 0, 0, 0, 0, time.UTC)
	return t.Year() == year && int(t.Month()) == month && t.Day() == day
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func toWaypoints(v interface{}) ([]map[string]interface{}, bool) {
	arr, ok := v.([]interface{})
	if !ok {
		return nil, false
	}
	res := make([]map[string]interface{}, 0, len(arr))
	for i, item := range arr {
		obj, ok := item.(map[string]interface{})
		if !ok {
			continue
		}
		city, _ := toString(obj["city"])
		dayNum, dayOK := toInt(obj["day_num"])
		nights, nightOK := toInt(obj["nights"])
		if strings.TrimSpace(city) == "" || !dayOK || !nightOK {
			continue
		}
		sortOrder, sortOK := toInt(obj["sort_order"])
		if !sortOK {
			sortOrder = i
		}
		res = append(res, map[string]interface{}{
			"city":       city,
			"day_num":    dayNum,
			"nights":     nights,
			"sort_order": sortOrder,
		})
	}
	return res, len(res) > 0
}
