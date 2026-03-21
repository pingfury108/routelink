package repository

import (
	"database/sql/driver"
	"fmt"
	"time"
)

// Date 日期类型（只存储 YYYY-MM-DD，截断时间部分）
type Date struct {
	time.Time
}

// UnmarshalJSON 解析 JSON 字符串（支持 "2026-03-19" 格式）
func (d *Date) UnmarshalJSON(data []byte) error {
	str := string(data)
	if str == "null" {
		d.Time = time.Time{}
		return nil
	}
	// 去掉引号
	if len(str) >= 2 && str[0] == '"' && str[len(str)-1] == '"' {
		str = str[1 : len(str)-1]
	}
	parsed, err := time.Parse("2006-01-02", str)
	if err != nil {
		return err
	}
	d.Time = parsed
	return nil
}

// MarshalJSON 序列化为 JSON 字符串（YYYY-MM-DD）
func (d Date) MarshalJSON() ([]byte, error) {
	if d.IsZero() {
		return []byte("null"), nil
	}
	return []byte(`"` + d.Format("2006-01-02") + `"`), nil
}

// Value 实现 driver.Valuer 接口（存入数据库）
func (d Date) Value() (driver.Value, error) {
	if d.IsZero() {
		return nil, nil
	}
	// 只存储日期部分
	return d.Format("2006-01-02"), nil
}

// Scan 实现 sql.Scanner 接口（从数据库读取）
func (d *Date) Scan(value interface{}) error {
	if value == nil {
		d.Time = time.Time{}
		return nil
	}
	switch v := value.(type) {
	case time.Time:
		// 截断为日期部分
		d.Time = time.Date(v.Year(), v.Month(), v.Day(), 0, 0, 0, 0, time.UTC)
	case string:
		// 尝试解析日期部分（截断时间）
		if len(v) >= 10 {
			v = v[:10] // 取 "2006-01-02" 部分
		}
		parsed, err := time.Parse("2006-01-02", v)
		if err != nil {
			return err
		}
		d.Time = parsed
	case []byte:
		return d.Scan(string(v))
	default:
		return fmt.Errorf("cannot scan type %T into Date", value)
	}
	return nil
}
