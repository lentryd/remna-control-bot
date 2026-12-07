package remnactl

import (
	"context"
	"net/http"
	"strconv"
	"time"
)

// Device is one HWID device of a subscription or add-on.
type Device struct {
	HWID        string    `json:"hwid"`
	Platform    string    `json:"platform"`
	OSVersion   string    `json:"os_version"`
	DeviceModel string    `json:"device_model"`
	UserAgent   string    `json:"user_agent"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func devicesPath(kind string, id int) string {
	return "/items/" + kind + "/" + strconv.Itoa(id) + "/devices"
}

func (c *HTTPClient) ListDevices(ctx context.Context, kind string, id int) ([]Device, error) {
	var out []Device
	return out, c.do(ctx, http.MethodGet, devicesPath(kind, id), nil, &out)
}

func (c *HTTPClient) DeleteDevice(ctx context.Context, kind string, id int, hwid string) error {
	body := map[string]string{"hwid": hwid}
	return c.do(ctx, http.MethodPost, devicesPath(kind, id)+"/delete", body, nil)
}
