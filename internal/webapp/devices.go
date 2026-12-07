package webapp

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"

	"remna-control-bot/internal/remnactl"
)

// ownSubscription is the :id of one of the caller's live subscriptions. The
// panel serves devices of any item, so ownership is checked here.
func ownSubscription(c *fiber.Ctx) (int, bool) {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return 0, false
	}
	cu := c.Locals("customer").(*remnactl.Customer)
	return id, slices.ContainsFunc(cu.Subscriptions, func(s remnactl.Subscription) bool {
		return s.ID == id && (s.RwUser == nil || !s.RwUser.Deleted)
	})
}

func (s *server) listDevices(c *fiber.Ctx) error {
	id, ok := ownSubscription(c)
	if !ok {
		return fail(c, fiber.StatusNotFound, "not_found")
	}
	devices, err := s.API.ListDevices(c.UserContext(), "subscription", id)
	if err != nil {
		return s.devicesFail(c, err)
	}
	if devices == nil {
		devices = []remnactl.Device{}
	}
	return c.JSON(devices)
}

func (s *server) deleteDevice(c *fiber.Ctx) error {
	id, ok := ownSubscription(c)
	if !ok {
		return fail(c, fiber.StatusNotFound, "not_found")
	}
	var in struct {
		HWID string `json:"hwid"`
	}
	if err := c.BodyParser(&in); err != nil || strings.TrimSpace(in.HWID) == "" {
		return fail(c, fiber.StatusBadRequest, "bad_request")
	}
	if err := s.API.DeleteDevice(c.UserContext(), "subscription", id, in.HWID); err != nil {
		return s.devicesFail(c, err)
	}
	return c.SendStatus(fiber.StatusNoContent)
}

// devicesFail tells a panel that can't serve devices (an older one, or a
// token without the scope) from one that is failing.
func (s *server) devicesFail(c *fiber.Ctx, err error) error {
	s.Log.Warn("webapp devices", "err", err)
	var ae *remnactl.APIError
	if errors.As(err, &ae) && (ae.Status == http.StatusForbidden || ae.Status == http.StatusNotFound) {
		return fail(c, fiber.StatusConflict, "devices_unavailable")
	}
	return fail(c, fiber.StatusServiceUnavailable, "unavailable")
}
