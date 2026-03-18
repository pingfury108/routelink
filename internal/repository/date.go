package repository

import (
	"database/sql/driver"
	"fmt"
	"time"
)

// Date 日期类型（支持 YYYY-MM-DD 格式）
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

// MarshalJSON 序列化为 JSON 字符串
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
	return d.Time, nil
}

// Scan 实现 sql.Scanner 接口（从数据库读取）
func (d *Date) Scan(value interface{}) error {
	if value == nil {
		d.Time = time.Time{}
		return nil
	}
	switch v := value.(type) {
	case time.Time:
		d.Time = v
	case string:
		parsed, err := time.Parse("2006-01-02", v)
		if err != nil {
			return err
		}
		d.Time = parsed
	case []byte:
		parsed, err := time.Parse("2006-01-02", string(v))
		if err != nil {
			return err
		}
		d.Time = parsed
	default:
		return fmt.Errorf("cannot scan type %T into Date", value)
	}
	return nil
}
