package webapp

import (
	"io"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"remna-control-bot/internal/remnactl"
)

func devicesFake() *remnactl.Fake {
	f := remnactl.NewFake()
	f.Add(remnactl.Customer{ID: 1, Name: "Ann", TelegramID: ptr(int64(42)), Subscriptions: []remnactl.Subscription{
		{ID: 10, RwUser: &remnactl.RwUser{Status: "ACTIVE"}},
		{ID: 11, RwUser: &remnactl.RwUser{Deleted: true}},
	}})
	f.Add(remnactl.Customer{ID: 2, Name: "Bob", TelegramID: ptr(int64(7)), Subscriptions: []remnactl.Subscription{{ID: 20}}})
	f.Devices = map[int][]remnactl.Device{10: {{HWID: "abc", DeviceModel: "iPhone"}}, 20: {{HWID: "bob"}}}
	return f
}

func post(t *testing.T, d *Deps, path, auth, body string) (int, string) {
	t.Helper()
	req := httptest.NewRequest("POST", path, strings.NewReader(body))
	req.Header.Set("Authorization", auth)
	req.Header.Set("Content-Type", "application/json")
	resp, err := New(*d).Test(req, -1)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(b)
}

const devices = "/bot/api/subscriptions/10/devices"

func TestDevicesList(t *testing.T) {
	f := devicesFake()
	d := app(f)
	if code, body := get(t, d, devices, tma(42)); code != 200 || !strings.Contains(body, `"hwid":"abc"`) {
		t.Fatalf("own: %d %s", code, body)
	}
	if code, _ := get(t, d, devices, ""); code != 401 {
		t.Fatalf("no auth: %d", code)
	}
	f.Devices = nil
	if code, body := get(t, d, devices, tma(42)); code != 200 || body != "[]" {
		t.Fatalf("empty: %d %s", code, body)
	}
}

func TestDevicesOwnership(t *testing.T) {
	f := devicesFake()
	d := app(f)
	// another customer's, a deleted one, one that doesn't exist, not a number
	for _, id := range []string{"20", "11", "999", "x"} {
		path := "/bot/api/subscriptions/" + id + "/devices"
		if code, body := get(t, d, path, tma(42)); code != 404 || strings.Contains(body, "bob") {
			t.Fatalf("list %s: %d %s", id, code, body)
		}
		if code, _ := post(t, d, path+"/delete", tma(42), `{"hwid":"bob"}`); code != 404 {
			t.Fatalf("delete %s: %d", id, code)
		}
	}
	if f.DeviceCalls != 0 {
		t.Fatalf("panel was called %d times", f.DeviceCalls)
	}
}

func TestDevicesUnavailable(t *testing.T) {
	for status, want := range map[int]int{403: 409, 404: 409, 401: 503, 500: 503} {
		f := devicesFake()
		f.DevicesErr = &remnactl.APIError{Status: status}
		d := app(f)
		code, body := get(t, d, devices, tma(42))
		if code != want || (want == 409) != strings.Contains(body, "devices_unavailable") {
			t.Fatalf("panel %d: %d %s", status, code, body)
		}
		if code, _ := get(t, d, "/bot/api/me", tma(42)); code != 200 {
			t.Fatalf("me must keep working: %d", code)
		}
	}
}

func TestDeviceDelete(t *testing.T) {
	f := devicesFake()
	d := app(f)
	for _, body := range []string{`{"hwid":" "}`, `{}`, `nonsense`} {
		if code, _ := post(t, d, devices+"/delete", tma(42), body); code != 400 {
			t.Fatalf("%s: %d", body, code)
		}
	}
	if len(f.DeletedDevices) != 0 {
		t.Fatalf("deleted: %v", f.DeletedDevices)
	}
	if code, body := post(t, d, devices+"/delete", tma(42), `{"hwid":"abc"}`); code != 204 {
		t.Fatalf("delete: %d %s", code, body)
	}
	if !slices.Equal(f.DeletedDevices, []string{"abc"}) {
		t.Fatalf("deleted: %v", f.DeletedDevices)
	}
}
