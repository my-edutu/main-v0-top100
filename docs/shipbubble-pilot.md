# Shipbubble Nigeria doorstep pilot

This is an opt-in fallback carrier layer for Nigerian home delivery. It is
disabled unless `SHIPBUBBLE_ENABLED=true` and all required server-side origin
and parcel settings are present. GIG/manual delivery remains the responsibility
of the award routes that select the adapter.

The adapter was checked against Shipbubble's official documentation on
2026-12-02:

- [Authentication](https://docs.shipbubble.com/get-started/authentication)
- [Address validation](https://docs.shipbubble.com/api-reference/addresses/validate-address-global)
- [Request shipping rates](https://docs.shipbubble.com/api-reference/rates/request-shipping-rates)
- [Create shipment](https://docs.shipbubble.com/api-reference/shipments/create-shipment)
- [Get shipments / tracking](https://docs.shipbubble.com/api-reference/tracking/get-shipments)
- [Package categories](https://docs.shipbubble.com/api-reference/package-categories)
- [Package dimensions](https://docs.shipbubble.com/api-reference/package-dimensions)

All endpoints are relative to `https://api.shipbubble.com/v1` and use
`Authorization: Bearer <API key>`. Sandbox keys begin with `sb_sandbox`; live
keys begin with `sb_prod`. Keep the key in the server environment only.

## Configuration gate

Copy the Shipbubble block in `.env.example` into the active Dokploy server
environment, but keep the feature disabled while configuring it. The adapter
fails closed unless all of these are real values:

- `SHIPBUBBLE_API_KEY` and `SHIPBUBBLE_ENABLED=true`.
- `SHIPBUBBLE_ORIGIN_NAME`, `SHIPBUBBLE_ORIGIN_EMAIL`,
  `SHIPBUBBLE_ORIGIN_PHONE`, `SHIPBUBBLE_ORIGIN_ADDRESS`, and
  `SHIPBUBBLE_ORIGIN_COUNTRY=Nigeria`.
- `SHIPBUBBLE_PACKAGE_CATEGORY_ID`, `SHIPBUBBLE_PACKAGE_NAME`,
  `SHIPBUBBLE_PACKAGE_DESCRIPTION`, `SHIPBUBBLE_PACKAGE_UNIT_WEIGHT_KG`,
  `SHIPBUBBLE_PACKAGE_UNIT_AMOUNT_NAIRA`, `SHIPBUBBLE_PACKAGE_QUANTITY`, and
  all three packed dimensions.

Do not use a sample address, a guessed parcel size/weight, or a made-up
category. The package category id must come from Shipbubble's categories API.
The dimensions are centimetres and the item weight is kilograms. The amount is
the real per-item declared value in naira; it is not the delivery fee.

`SHIPBUBBLE_ORIGIN_ADDRESS_CODE` is optional. If it is blank, the adapter
validates the configured origin once and caches the returned code. If it is
set, it must have been returned by address validation for the exact origin
fields still in the environment. Rotating the origin requires clearing or
updating the code.

`SHIPBUBBLE_PILOT_LOCATIONS_JSON` is required for an enabled pilot. Set a
non-empty JSON array of approved city/state names such as
`["Lagos","Abuja"]`. The adapter normalizes case, punctuation, and the
`FCT`/`Abuja` alias, then requires an exact match against the submitted city or
state; it does not use substring or street-address matches. A missing,
malformed, or mixed-type allow-list disables quoting rather than silently
widening it.

## Quote and payment contract

`shipbubbleCourier.quote()` performs the following server-side sequence:

1. Confirm the destination is Nigerian and inside the required exact-match
   pilot allow-list.
2. Validate the real origin (or use its explicitly prevalidated address code)
   and validate the recipient via `POST /shipping/address/validate`.
3. Request rates via `POST /shipping/fetch_rates` using the provider's exact
   `reciever_address_code` spelling, the real package data, and
   `service_type: "pickup"`. Dropoff rates are discarded because this pilot is
   doorstep-only. Offers identified as GIG Logistics by courier name or service
   code are also discarded; Shipbubble must remain a fallback, not a duplicate
   GIG offer.
4. Return the provider `request_token` and every usable pickup service in
   `services`. Prices use `rate_card_amount` in NGN (falling back to the
   provider's `total` only when the rate-card field is absent), converted to
   integer kobo without exchange-rate guessing.

The route that owns checkout must persist the selected service from the quote
on the server, before payment completes. Persist the complete
`ShipbubbleSelection` object, including:

```json
{
  "provider": "shipbubble",
  "requestToken": "<provider token>",
  "courierId": "<provider courier id>",
  "serviceCode": "<provider service code>",
  "serviceType": "pickup",
  "shippingKobo": 123456,
  "currency": "NGN"
}
```

After payment, booking must use that exact saved object. Do not request fresh
rates, revalidate into a new destination, or replace the courier because a
different service is cheaper later. Shipbubble says a rate request token
expires after seven days, so stale paid orders need an explicit operations
decision rather than a silent re-quote.

## Booking and tracking safety

`shipbubbleCourier.book({ orderId, selection })` sends only the documented
`request_token`, `service_code`, and `courier_id` to
`POST /shipping/labels`. It always uses zero retries. A timeout or a 2xx body
without `order_id` may mean that Shipbubble created a real label; inspect the
Shipbubble dashboard before any manual recovery and never let a worker retry
the POST automatically.

The create response supplies a Shipbubble `order_id` and `tracking_url`; a
courier `tracking_code` may be absent until the label is processed. The adapter
returns that code as `waybill` when creation supplies it, otherwise the stable
provider `order_id`, and retains the optional code separately. Shipbubble does
not document a direct `GET /shipping/labels/:order_id` lookup, so tracking walks
the documented paginated `GET /shipping/labels?Page=n&PerPage=100` list until it
finds either identifier or reaches `pagination.next = null`. It maps only
documented statuses: `pending`/`confirmed` to `dispatched`,
`picked_up`/`in_transit` to `in_transit`, and `completed` to `delivered`;
`cancelled` and unknown values remain `unknown`.

The API wallet is charged when a label is created. Keep the Shipbubble wallet
funded and use sandbox keys for the first smoke test. This pilot implementation
does not send real bookings or contacts from development tests.

## Sandbox checklist

1. Create/enable Shipbubble API access and use an `sb_sandbox` key.
2. Confirm the account's country of origin is Nigeria and fund the sandbox
   wallet as required by Shipbubble.
3. Validate the actual Top100 pickup address and record its returned
   `address_code` only if choosing to set `SHIPBUBBLE_ORIGIN_ADDRESS_CODE`.
4. Obtain a real package category id and measure the packed award. Set every
   package field; do not use the example values from the provider docs.
5. Keep `SHIPBUBBLE_ENABLED=false` while running unit tests and route tests.
6. Run `npm test -- --run tests/courier/shipbubble.test.ts`, then run one
   controlled server-side quote for an approved pilot destination. Check that
   the displayed NGN rate is the `rate_card_amount` returned by Shipbubble.
7. Verify the checkout record contains the complete selection/token before
   enabling payment. Do not book during a quote smoke test.
8. Enable the pilot in Dokploy only after the owner has confirmed the origin,
   parcel measurements, wallet, and rollback path. Do not use Vercel or the
   retired hosted Supabase project for production configuration.


## Osun field pilot

Use the same dispatch origin and packed award for Osogbo, Ile-Ife, Iwo and one
smaller community agreed with a recipient. Check the GIG and Shipbubble prices
for each doorstep, and record centre collection separately. Before any paid
booking, confirm the address, phone, total and service with the recipient.

For each consignment record the town, order reference, requested mode, carrier,
quoted total, promised pickup window, actual pickup, delivery or collection,
and final cost. Record a failed attempt and its reason even when a later
courier succeeds. Compare completed deliveries on routes that GIG could not
serve, missed pickups, time to receipt and the difference between quoted and
final cost. Extend the pilot allow-list as those results justify it.
