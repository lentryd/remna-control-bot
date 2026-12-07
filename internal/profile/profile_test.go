package profile

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"

	"remna-control-bot/internal/billing"
	"remna-control-bot/internal/config"
	"remna-control-bot/internal/remnactl"
)

func ptr[T any](v T) *T { return &v }

func TestBuildResetFields(t *testing.T) {
	reset := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	c := &remnactl.Customer{ID: 1, Subscriptions: []remnactl.Subscription{{
		ID: 1, RwUser: &remnactl.RwUser{NextTrafficResetAt: &reset, TrafficLimitStrategy: "MONTH"},
		Addons: []remnactl.Addon{{ID: 3, TariffID: ptr(7), RwUser: &remnactl.RwUser{NextTrafficResetAt: &reset, TrafficLimitStrategy: "NO_RESET"}}},
	}}}
	s := Build(c, "", config.PayMixed).Subscriptions[0]
	if s.ResetAt == nil || !s.ResetAt.Equal(reset) || s.ResetStrategy != "MONTH" {
		t.Fatalf("subscription reset: %+v", s)
	}
	a := s.Addons[0]
	if a.ResetAt == nil || !a.ResetAt.Equal(reset) || a.ResetStrategy != "NO_RESET" || a.TariffID == nil || *a.TariffID != 7 {
		t.Fatalf("addon: %+v", a)
	}
}

func TestBuild(t *testing.T) {
	d1 := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	c := &remnactl.Customer{
		ID: 1, Name: "Ann", Notes: "SECRET-NOTE", Contact: "SECRET-CONTACT", Balance: 10,
		Subscriptions: []remnactl.Subscription{
			{ID: 1, Title: "Main", TariffID: ptr(4), TariffName: "Std", RwUser: &remnactl.RwUser{SubscriptionURL: "https://s/a", Status: "ACTIVE"},
				Addons: []remnactl.Addon{{ID: 3, AddonName: "YouTube", RwUser: &remnactl.RwUser{Status: "ACTIVE"}}}},
			{ID: 2, Title: "Gone", RwUser: &remnactl.RwUser{Deleted: true}},
		},
		Ledger:    []remnactl.LedgerEntry{{Type: "payment", Amount: 100, Date: d1, Note: "SECRET-LEDGER"}, {Type: "charge", Amount: -50, Date: d1.AddDate(0, 1, 0)}},
		Referrals: []remnactl.Referee{{ID: 7, Name: "Bob", TotalPaid: 300}, {ID: 8, Name: "Eve", Archived: true}},
		Accruals: []remnactl.Accrual{
			{ReferrerID: 1, RefereeID: 7, Amount: 30}, {ReferrerID: 1, RefereeID: 7, Amount: 15},
			{ReferrerID: 1, RefereeID: 8, Amount: 50}, {ReferrerID: 99, RefereeID: 1, Amount: 1000},
		},
	}
	p := Build(c, "https://t.me/bot?start=ref_x", config.PayMixed)

	if len(p.Subscriptions) != 1 || p.Subscriptions[0].URL != "https://s/a" || len(p.Subscriptions[0].Addons) != 1 {
		t.Fatalf("subscriptions: %+v", p.Subscriptions)
	}
	if got := p.Subscriptions[0].TariffID; got == nil || *got != 4 {
		t.Fatalf("tariff id: %v", got)
	}
	if !strings.Contains(string(mustJSON(t, p.Subscriptions[0])), `"tariff_id":4`) {
		t.Fatal("tariff_id not in JSON")
	}
	if p.Ledger[0].Amount != -50 { // newest first
		t.Fatalf("ledger order: %+v", p.Ledger)
	}
	if p.ReferralsEarned != 95 || p.Referrals[0].Name != "Eve" || p.Referrals[0].Earned != 50 || p.Referrals[1].Earned != 45 || p.Referrals[0].Active {
		t.Fatalf("referrals: %+v earned=%v", p.Referrals, p.ReferralsEarned)
	}
	raw, _ := json.Marshal(p)
	// invitees: only what they brought, not how much they pay or have paid
	for _, secret := range []string{"SECRET-NOTE", "SECRET-CONTACT", "SECRET-LEDGER", "referral_percent", "total_paid", "\"monthly\":0,\"total"} {
		if strings.Contains(string(raw), secret) {
			t.Errorf("profile JSON leaks %q", secret)
		}
	}
}

func TestTariffs(t *testing.T) {
	got := Tariffs([]remnactl.Tariff{
		{ID: 1, Kind: "addon", Name: "A", Active: true, MonthlyPrice: 1},
		{ID: 2, Kind: "base", Name: "B", Active: true, MonthlyPrice: 1, SortOrder: 2},
		{ID: 3, Kind: "base", Name: "C", Active: false, MonthlyPrice: 1},
		{ID: 4, Kind: "base", Name: "D", Active: true, MonthlyPrice: 1, SortOrder: 1},
	})
	ids := []int{}
	for _, t := range got {
		ids = append(ids, t.ID)
	}
	if len(ids) != 3 || ids[0] != 4 || ids[1] != 2 || ids[2] != 1 {
		t.Fatalf("order = %v", ids)
	}
}

func TestExpiry(t *testing.T) {
	now := time.Date(2026, 1, 10, 0, 0, 0, 0, time.UTC)
	cases := []struct {
		exp       *time.Time
		unlimited bool
		want      State
	}{
		{nil, false, StateNone},
		{ptr(now.Add(-time.Hour)), false, StateExpired},
		{ptr(now.Add(48 * time.Hour)), false, StateSoon},
		{ptr(now.Add(100 * time.Hour)), false, StateActive},
		{ptr(now.Add(-time.Hour)), true, StateActive},
	}
	for i, c := range cases {
		if got := Expiry(c.exp, c.unlimited, now); got != c.want {
			t.Errorf("case %d: %v want %v", i, got, c.want)
		}
	}
}

func TestSubscriptionsByUrgency(t *testing.T) {
	now := time.Now()
	sub := func(id int, exp *time.Time, unlimited bool) remnactl.Subscription {
		return remnactl.Subscription{ID: id, RwUser: &remnactl.RwUser{ExpireAt: exp, Unlimited: unlimited}}
	}
	c := &remnactl.Customer{Subscriptions: []remnactl.Subscription{
		sub(1, nil, true),                         // unlimited — last
		sub(2, ptr(now.AddDate(0, 1, 0)), false),  // a month
		sub(3, ptr(now.Add(48*time.Hour)), false), // 2 days
		sub(4, ptr(now.AddDate(0, 0, -5)), false), // expired 5 days ago — first
		{ID: 5}, // not provisioned yet — before unlimited
		sub(6, ptr(now.AddDate(0, 0, -1)), false), // expired yesterday
	}}
	var got []int
	for _, s := range Build(c, "", config.PayMixed).Subscriptions {
		got = append(got, s.ID)
	}
	want := []int{4, 6, 3, 2, 5, 1}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Fatalf("order = %v, want %v", got, want)
	}
}

func TestTariffsHideFree(t *testing.T) {
	got := Tariffs([]remnactl.Tariff{
		{ID: 1, Kind: "base", Name: "Base", Active: true, MonthlyPrice: 100},
		{ID: 2, Kind: "base", Name: "VIP", Active: true, MonthlyPrice: 0},
		{ID: 3, Kind: "addon", Name: "Included", Active: true, MonthlyPrice: 0},
	})
	if len(got) != 1 || got[0].ID != 1 {
		t.Fatalf("got %+v", got)
	}
}

func TestTariffsIncludes(t *testing.T) {
	got := Tariffs([]remnactl.Tariff{
		{ID: 1, Kind: "base", Name: "Base", Active: true, MonthlyPrice: 100, IncludedAddonTariffIDs: []int{3, 99, 4}},
		{ID: 3, Kind: "addon", Name: "Gaming", AddonName: "lte", Active: true, TrafficLimitBytes: 1 << 30},
		{ID: 4, Kind: "addon", Name: "Streaming", Active: false, MonthlyPrice: 0},
	})
	if len(got) != 1 {
		t.Fatalf("free add-ons must stay hidden: %+v", got)
	}
	if want := "[{Gaming 1073741824} {Streaming 0}]"; fmt.Sprint(got[0].Includes) != want {
		t.Fatalf("includes = %v, want %s", got[0].Includes, want)
	}
	if raw, _ := json.Marshal(got[0]); !strings.Contains(string(raw), `"includes":[{"name":"Gaming","traffic_limit_bytes":1073741824},`) {
		t.Fatalf("json = %s", raw)
	}
}

func TestRenewalUsesPayMode(t *testing.T) {
	c := &remnactl.Customer{BalanceOwn: 100, BalanceReferral: 250, Subscriptions: []remnactl.Subscription{{
		ID: 1, Price: 200, RwUser: &remnactl.RwUser{},
		Addons: []remnactl.Addon{{Price: 100}, {Price: 0, Included: true}},
	}}}
	mixed := Build(c, "", config.PayMixed).Subscriptions[0].Renewal
	if mixed != (billing.Payment{Price: 300, FromReferral: 250, FromOwn: 50}) {
		t.Fatalf("mixed: %+v", mixed)
	}
	full := Build(c, "", config.PayReferralFull).Subscriptions[0].Renewal
	if full != (billing.Payment{Price: 300, FromOwn: 100, ToPay: 200}) {
		t.Fatalf("referral_full: %+v", full)
	}
}

func mustJSON(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestPrimaryID(t *testing.T) {
	now := time.Date(2026, 12, 7, 12, 0, 0, 0, time.UTC)
	sub := func(id int, status string, days int) Subscription {
		return Subscription{ID: id, Status: status, ExpireAt: ptr(now.AddDate(0, 0, days))}
	}
	forever := Subscription{ID: 9, Status: "ACTIVE", Unlimited: true, ExpireAt: ptr(now.AddDate(70, 0, 0))}
	cases := []struct {
		name string
		subs []Subscription
		want int
	}{
		{"none", nil, 0},
		{"the one ending soonest", []Subscription{sub(1, "ACTIVE", 30), sub(2, "ACTIVE", 5)}, 2},
		{"active beats expired", []Subscription{sub(1, "EXPIRED", -1), sub(2, "ACTIVE", 30)}, 2},
		{"dated beats unlimited", []Subscription{forever, sub(1, "ACTIVE", 30)}, 1},
		{"unlimited beats expired", []Subscription{sub(1, "EXPIRED", -1), forever}, 9},
		{"used up traffic still counts", []Subscription{sub(1, "ACTIVE", 10), sub(2, "LIMITED", 3)}, 2},
		{"not provisioned beats past date", []Subscription{sub(1, "ACTIVE", -1), {ID: 2, Status: "PENDING"}}, 2},
		{"otherwise the latest date", []Subscription{sub(1, "EXPIRED", -90), sub(2, "EXPIRED", -1), sub(3, "DISABLED", 30)}, 3},
		{"no date goes last", []Subscription{{ID: 1, Status: "DISABLED"}, sub(2, "EXPIRED", -90)}, 2},
	}
	for _, c := range cases {
		if got := primaryID(c.subs, now); got != c.want {
			t.Errorf("%s: got %d, want %d", c.name, got, c.want)
		}
	}
}

func TestBuildPrimaryKeepsOrder(t *testing.T) {
	soon, later := time.Now().AddDate(0, 0, 3), time.Now().AddDate(0, 1, 0)
	expired := time.Now().AddDate(0, 0, -3)
	c := &remnactl.Customer{ID: 1, Subscriptions: []remnactl.Subscription{
		{ID: 1, RwUser: &remnactl.RwUser{Status: "ACTIVE", ExpireAt: &later}},
		{ID: 2, RwUser: &remnactl.RwUser{Status: "EXPIRED", ExpireAt: &expired}},
		{ID: 3, RwUser: &remnactl.RwUser{Status: "ACTIVE", ExpireAt: &soon}},
	}}
	p := Build(c, "", config.PayMixed)
	if p.PrimaryID != 3 {
		t.Fatalf("primary: %d", p.PrimaryID)
	}
	if ids := fmt.Sprint(p.Subscriptions[0].ID, p.Subscriptions[1].ID, p.Subscriptions[2].ID); ids != "2 3 1" {
		t.Fatalf("order changed: %s", ids)
	}
}

func TestBuildReferralPercent(t *testing.T) {
	pct := 15.0
	if got := Build(&remnactl.Customer{ID: 1, ReferralPercent: &pct}, "", config.PayMixed).ReferralPercent; got == nil || *got != 15 {
		t.Fatalf("own percent: %v", got)
	}
	if got := Build(&remnactl.Customer{ID: 1}, "", config.PayMixed).ReferralPercent; got != nil {
		t.Fatalf("no own percent must stay unknown: %v", *got)
	}
}
