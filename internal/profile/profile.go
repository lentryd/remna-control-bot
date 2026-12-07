// Package profile is the customer's own view of their data: what the bot
// screens and the WebApp show. Admin-only fields never get here.
package profile

import (
	"sort"
	"time"

	"remna-control-bot/internal/billing"
	"remna-control-bot/internal/config"
	"remna-control-bot/internal/remnactl"
)

type Profile struct {
	ID              int            `json:"id"`
	Name            string         `json:"name"`
	Balance         float64        `json:"balance"`
	BalanceOwn      float64        `json:"balance_own"`
	BalanceReferral float64        `json:"balance_referral"`
	Monthly         float64        `json:"monthly"`
	NearestExpireAt *time.Time     `json:"nearest_expire_at"`
	Subscriptions   []Subscription `json:"subscriptions"`
	Ledger          []LedgerEntry  `json:"ledger"`
	Referrals       []Referral     `json:"referrals"`
	ReferralsEarned float64        `json:"referrals_earned"`
	// ReferralPercent is the customer's own share of a friend's payment; nil
	// when the panel's default applies (the bot does not know it).
	ReferralPercent *float64 `json:"ref_percent"`
	RefLink         string   `json:"ref_link"`
	// Currency is the base currency every amount is in (the WebApp formats with it).
	Currency string `json:"currency"`
	IsAdmin  bool   `json:"is_admin"`
	// PrimaryID is the subscription the app is built around; 0 without any.
	PrimaryID int `json:"primary_id"`
	// SupportURL is where the customer asks for help; "" when none is set.
	SupportURL string `json:"support_url"`
}

type Subscription struct {
	ID          int        `json:"id"`
	Title       string     `json:"title"`
	TariffID    *int       `json:"tariff_id"`
	Tariff      string     `json:"tariff"`
	Price       float64    `json:"price"`
	Status      string     `json:"status"`
	ExpireAt    *time.Time `json:"expire_at"`
	Unlimited   bool       `json:"unlimited"`
	UsedBytes   int64      `json:"used_bytes"`
	LimitBytes  int64      `json:"limit_bytes"`
	DeviceLimit *int       `json:"device_limit"`
	URL         string     `json:"url"`
	Addons      []Addon    `json:"addons"`
	// ResetAt is the next traffic reset; ResetStrategy is NO_RESET, DAY, WEEK,
	// MONTH or MONTH_ROLLING.
	ResetAt       *time.Time `json:"reset_at"`
	ResetStrategy string     `json:"reset_strategy"`
	// Renewal is a month of the subscription with its paid add-ons, split
	// between the balance and what is left to pay (BALANCE_PAY_MODE).
	Renewal billing.Payment `json:"renewal"`
}

type Addon struct {
	ID            int        `json:"id"`
	Name          string     `json:"name"`
	Tariff        string     `json:"tariff"`
	Price         float64    `json:"price"`
	Included      bool       `json:"included"`
	Status        string     `json:"status"`
	ExpireAt      *time.Time `json:"expire_at"`
	Unlimited     bool       `json:"unlimited"`
	UsedBytes     int64      `json:"used_bytes"`
	LimitBytes    int64      `json:"limit_bytes"`
	TariffID      *int       `json:"tariff_id"`
	ResetAt       *time.Time `json:"reset_at"`
	ResetStrategy string     `json:"reset_strategy"`
}

type LedgerEntry struct {
	Type   string    `json:"type"`
	Amount float64   `json:"amount"`
	Date   time.Time `json:"date"`
}

// Referral is an invitee as their referrer sees them: what they brought.
type Referral struct {
	Name   string  `json:"name"`
	Active bool    `json:"active"`
	Earned float64 `json:"earned"`
}

func Build(c *remnactl.Customer, refLink string, mode config.PayMode) Profile {
	p := Profile{
		ID: c.ID, Name: c.Name, Balance: c.Balance, BalanceOwn: c.BalanceOwn, BalanceReferral: c.BalanceReferral,
		Monthly: c.Monthly, NearestExpireAt: c.NearestExpireAt, RefLink: refLink, ReferralPercent: c.ReferralPercent,
		Subscriptions: []Subscription{}, Ledger: []LedgerEntry{}, Referrals: []Referral{},
	}
	for _, s := range c.Subscriptions {
		if s.RwUser != nil && s.RwUser.Deleted {
			continue
		}
		v := Subscription{ID: s.ID, Title: s.Title, TariffID: s.TariffID, Tariff: s.TariffName, Price: s.Price, Status: "PENDING", Addons: []Addon{}}
		if u := s.RwUser; u != nil {
			v.Status, v.ExpireAt, v.Unlimited = u.Status, u.ExpireAt, u.Unlimited
			v.UsedBytes, v.LimitBytes, v.DeviceLimit, v.URL = u.UsedTrafficBytes, u.TrafficLimitBytes, u.HwidDeviceLimit, u.SubscriptionURL
			v.ResetAt, v.ResetStrategy = u.NextTrafficResetAt, u.TrafficLimitStrategy
		}
		for _, a := range s.Addons {
			if a.RwUser != nil && a.RwUser.Deleted {
				continue
			}
			av := Addon{ID: a.ID, Name: a.AddonName, Tariff: a.TariffName, TariffID: a.TariffID, Price: a.Price, Included: a.Included, Status: "PENDING"}
			if u := a.RwUser; u != nil {
				av.Status, av.ExpireAt, av.Unlimited = u.Status, u.ExpireAt, u.Unlimited
				av.UsedBytes, av.LimitBytes = u.UsedTrafficBytes, u.TrafficLimitBytes
				av.ResetAt, av.ResetStrategy = u.NextTrafficResetAt, u.TrafficLimitStrategy
			}
			v.Addons = append(v.Addons, av)
		}
		price := v.Price
		for _, a := range v.Addons {
			if !a.Included {
				price += a.Price
			}
		}
		v.Renewal = billing.Split(price, c.BalanceOwn, c.BalanceReferral, mode)
		p.Subscriptions = append(p.Subscriptions, v)
	}
	// Most urgent first: expired, then ending soonest; not yet provisioned
	// and unlimited ones last.
	sort.SliceStable(p.Subscriptions, func(i, j int) bool {
		a, b := p.Subscriptions[i], p.Subscriptions[j]
		if ra, rb := urgency(a), urgency(b); ra != rb {
			return ra < rb
		}
		return a.ExpireAt != nil && b.ExpireAt != nil && a.ExpireAt.Before(*b.ExpireAt)
	})
	p.PrimaryID = primaryID(p.Subscriptions, time.Now())
	for _, l := range c.Ledger {
		p.Ledger = append(p.Ledger, LedgerEntry{Type: l.Type, Amount: l.Amount, Date: l.Date})
	}
	sort.SliceStable(p.Ledger, func(i, j int) bool { return p.Ledger[i].Date.After(p.Ledger[j].Date) })

	earned := map[int]float64{}
	for _, a := range c.Accruals {
		if a.ReferrerID == c.ID {
			earned[a.RefereeID] += a.Amount
			p.ReferralsEarned += a.Amount
		}
	}
	for _, r := range c.Referrals {
		p.Referrals = append(p.Referrals, Referral{Name: r.Name, Active: !r.Archived, Earned: earned[r.ID]})
	}
	sort.SliceStable(p.Referrals, func(i, j int) bool { return p.Referrals[i].Earned > p.Referrals[j].Earned })
	return p
}

// primaryID picks the subscription a customer most likely means: a working
// one that ends soonest, else one that never ends, else one still being set
// up, else whichever lapsed last.
func primaryID(subs []Subscription, now time.Time) int {
	rank := func(s Subscription) int {
		usable := (s.Status == "ACTIVE" || s.Status == "LIMITED") && (s.ExpireAt == nil || s.ExpireAt.After(now))
		switch {
		case usable && !s.Unlimited && s.ExpireAt != nil:
			return 0
		case usable:
			return 1
		case s.Status == "PENDING":
			return 2
		}
		return 3
	}
	better := func(a, b Subscription) bool {
		ra, rb := rank(a), rank(b)
		switch {
		case ra != rb:
			return ra < rb
		case a.ExpireAt == nil:
			return false
		case b.ExpireAt == nil:
			return true
		case ra == 3:
			return a.ExpireAt.After(*b.ExpireAt)
		}
		return a.ExpireAt.Before(*b.ExpireAt)
	}
	if len(subs) == 0 {
		return 0
	}
	best := subs[0]
	for _, s := range subs[1:] {
		if better(s, best) {
			best = s
		}
	}
	return best.ID
}

// urgency ranks a subscription for ordering: 0 has an end date, 1 has none
// yet, 2 never ends.
func urgency(s Subscription) int {
	switch {
	case s.Unlimited:
		return 2
	case s.ExpireAt == nil:
		return 1
	}
	return 0
}

type Tariff struct {
	ID                int               `json:"id"`
	Kind              string            `json:"kind"`
	Name              string            `json:"name"`
	Description       string            `json:"description"`
	AddonName         string            `json:"addon_name"`
	MonthlyPrice      float64           `json:"monthly_price"`
	TrafficLimitBytes int64             `json:"traffic_limit_bytes"`
	HwidLimit         *int              `json:"hwid_limit"`
	Periods           []remnactl.Period `json:"periods"`
	// Includes are the add-ons this tariff gives for free.
	Includes []Included `json:"includes"`

	order int
}

// Included is a free add-on of a tariff, as the storefront shows it.
type Included struct {
	Name              string `json:"name"`
	TrafficLimitBytes int64  `json:"traffic_limit_bytes"`
}

func Tariffs(in []remnactl.Tariff) []Tariff {
	// included add-ons are free, so they are looked up here, before the filter
	byID := make(map[int]Included, len(in))
	for _, t := range in {
		byID[t.ID] = Included{Name: t.Name, TrafficLimitBytes: t.TrafficLimitBytes}
	}
	out := []Tariff{}
	for _, t := range in {
		// free tariffs (VIP, add-ons included in a tariff) are internal, not offered
		if !t.Active || t.MonthlyPrice <= 0 {
			continue
		}
		includes := []Included{}
		for _, id := range t.IncludedAddonTariffIDs {
			if inc, ok := byID[id]; ok && inc.Name != "" {
				includes = append(includes, inc)
			}
		}
		out = append(out, Tariff{
			ID: t.ID, Kind: t.Kind, Name: t.Name, Description: t.Description, AddonName: t.AddonName,
			MonthlyPrice: t.MonthlyPrice, TrafficLimitBytes: t.TrafficLimitBytes, HwidLimit: t.HwidLimit, Periods: t.Periods,
			Includes: includes, order: t.SortOrder,
		})
	}
	sort.SliceStable(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if (a.Kind == "base") != (b.Kind == "base") {
			return a.Kind == "base"
		}
		if a.order != b.order {
			return a.order < b.order
		}
		return a.Name < b.Name
	})
	return out
}

// RenewalWindow is how early the bot and the WebApp start offering to renew.
const RenewalWindow = 7 * 24 * time.Hour

// NeedsRenewal: an expiring subscription within the window, or already expired.
func NeedsRenewal(s Subscription, now time.Time) bool {
	return !s.Unlimited && s.ExpireAt != nil && s.ExpireAt.Sub(now) < RenewalWindow
}

type State int

const (
	StateNone State = iota
	StateActive
	StateSoon
	StateExpired
)

func Expiry(exp *time.Time, unlimited bool, now time.Time) State {
	switch {
	case unlimited:
		return StateActive
	case exp == nil:
		return StateNone
	case !exp.After(now):
		return StateExpired
	case exp.Sub(now) < 72*time.Hour:
		return StateSoon
	}
	return StateActive
}
