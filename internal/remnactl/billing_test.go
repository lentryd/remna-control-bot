package remnactl

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestPay(t *testing.T) {
	c := server(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" || r.URL.Path != "/api/v1/customers/5/payments" {
			t.Errorf("unexpected %s %s", r.Method, r.URL)
		}
		var in PaymentInput
		_ = json.NewDecoder(r.Body).Decode(&in)
		if in.Amount != 700 || in.Method != "manual" || len(in.Allocations) != 1 || in.Allocations[0].Amount != 900 {
			t.Errorf("body %+v", in)
		}
		_, _ = w.Write([]byte(`{"payment_id":42,"balance":0,"extensions":[{"kind":"subscription","id":3,"ok":true,"to":"2027-01-12T00:00:00Z"}]}`))
	})
	res, err := c.Pay(context.Background(), 5, PaymentInput{Amount: 700, Method: "manual", Note: "bot order #1",
		Allocations: []Allocation{{Kind: "subscription", ID: 3, Months: 3, Amount: 900}}})
	if err != nil || res.PaymentID != 42 || !res.Extensions[0].OK || res.Extensions[0].To.Year() != 2027 {
		t.Fatalf("%+v %v", res, err)
	}
}

func TestQuoteExtendAndProvision(t *testing.T) {
	c := server(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v1/items/addon/8/quote":
			if r.URL.Query().Get("months") != "3" || r.URL.Query().Get("days") != "0" {
				t.Errorf("query %s", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"customer_id":5,"amount":450.5,"from":"2026-10-07T00:00:00Z","to":"2027-01-07T00:00:00Z","monthly":150,"periods":[],"balance":10}`))
		case "/api/v1/subscriptions/provision":
			w.WriteHeader(201)
			_, _ = w.Write([]byte(`{"id":77}`))
		case "/api/v1/subscriptions/3/addons":
			w.WriteHeader(201)
			_, _ = w.Write([]byte(`{"id":78}`))
		case "/api/v1/items/subscription/3/tariff-quote":
			_, _ = w.Write([]byte(`{"old_monthly":100,"new_monthly":200,"surcharge":66.67}`))
		case "/api/v1/items/subscription/3/tariff":
			w.WriteHeader(204)
		case "/api/v1/items/subscription/3/extend":
			_, _ = w.Write([]byte(`{"kind":"subscription","id":3,"ok":true}`))
		default:
			t.Errorf("unexpected %s", r.URL)
		}
	})
	ctx := context.Background()
	q, err := c.QuoteExtend(ctx, "addon", 8, 0, 3, 0)
	if err != nil || q.Amount != 450.5 || q.CustomerID != 5 {
		t.Fatalf("quote %+v %v", q, err)
	}
	if id, err := c.Provision(ctx, ProvisionInput{CustomerID: 5, TariffID: 2, Username: "bot_c5_o1", Months: 1, Amount: 100}); err != nil || id != 77 {
		t.Fatalf("provision %d %v", id, err)
	}
	if id, err := c.ConnectAddon(ctx, 3, ConnectAddonInput{TariffID: 9, Months: 1, Amount: 50}); err != nil || id != 78 {
		t.Fatalf("addon %d %v", id, err)
	}
	if tq, err := c.QuoteTariff(ctx, "subscription", 3, 9); err != nil || tq.Surcharge != 66.67 {
		t.Fatalf("tariff quote %+v %v", tq, err)
	}
	if err := c.ChangeTariff(ctx, "subscription", 3, ChangeTariffInput{TariffID: 9, Surcharge: 66.67}); err != nil {
		t.Fatal(err)
	}
	if e, err := c.Extend(ctx, "subscription", 3, ExtendInput{Months: 1, Amount: 100}); err != nil || !e.OK {
		t.Fatalf("extend %+v %v", e, err)
	}
}

func TestBaseCurrency(t *testing.T) {
	var hits int
	c := server(t, func(w http.ResponseWriter, r *http.Request) {
		hits++
		if r.Method != "GET" || r.URL.Path != "/api/v1/settings" {
			t.Errorf("unexpected %s %s", r.Method, r.URL)
		}
		_, _ = w.Write([]byte(`{"base_currency":"usd","_base_locked":"true"}`))
	})
	got, err := c.BaseCurrency(context.Background())
	if err != nil || got != "USD" || hits != 1 {
		t.Fatalf("got %q, %v, hits %d", got, err, hits)
	}
}

func TestBaseCurrencyMissingOrBad(t *testing.T) {
	for name, body := range map[string]string{
		"missing":    `{"_base_locked":"true"}`,
		"short":      `{"base_currency":"RU"}`,
		"spaced":     `{"base_currency":"R U B"}`,
		"empty":      `{"base_currency":""}`,
		"long":       `{"base_currency":"USDT"}`,
		"digits":     `{"base_currency":"R2B"}`,
		"blank only": `{"base_currency":"  "}`,
	} {
		t.Run(name, func(t *testing.T) {
			c := server(t, func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte(body)) })
			if got, err := c.BaseCurrency(context.Background()); err == nil {
				t.Errorf("want error, got %q", got)
			}
		})
	}
}

func TestBaseCurrencyTrimsAndForbidden(t *testing.T) {
	c := server(t, func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte(`{"base_currency":" eur "}`)) })
	if got, err := c.BaseCurrency(context.Background()); err != nil || got != "EUR" {
		t.Fatalf("got %q, %v", got, err)
	}
	c = server(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(403)
		_, _ = w.Write([]byte(`{"message":"scope","code":"forbidden"}`))
	})
	_, err := c.BaseCurrency(context.Background())
	var ae *APIError
	if !errors.As(err, &ae) || ae.Status != 403 {
		t.Fatalf("want 403 APIError, got %v", err)
	}
}

func TestFakeBaseCurrency(t *testing.T) {
	f := NewFake()
	if got, err := f.BaseCurrency(context.Background()); err != nil || got != "RUB" {
		t.Fatalf("default: %q %v", got, err)
	}
	f.Currency = "USD"
	if got, err := f.BaseCurrency(context.Background()); err != nil || got != "USD" {
		t.Fatalf("custom: %q %v", got, err)
	}
	f.Err = errors.New("boom")
	if _, err := f.BaseCurrency(context.Background()); err != f.Err {
		t.Fatalf("err: %v", err)
	}
}

func TestRenewOnTariffWire(t *testing.T) {
	c := server(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v1/items/subscription/3/quote":
			if r.URL.Query().Get("tariff_id") != "2" {
				t.Errorf("quote query %q", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"amount":500,"tariff_id":2}`))
		case "/api/v1/items/subscription/3/extend":
			body, _ := io.ReadAll(r.Body)
			if !strings.Contains(string(body), `"tariff_id":2`) {
				t.Errorf("extend body %s", body)
			}
			_, _ = w.Write([]byte(`{"ok":true}`))
		default:
			t.Errorf("unexpected %s", r.URL)
		}
	})
	ctx := context.Background()
	if q, err := c.QuoteExtend(ctx, "subscription", 3, 2, 1, 0); err != nil || q.TariffID != 2 {
		t.Fatalf("quote %+v %v", q, err)
	}
	if _, err := c.Extend(ctx, "subscription", 3, ExtendInput{TariffID: 2, Months: 1, Amount: 500}); err != nil {
		t.Fatal(err)
	}
}
