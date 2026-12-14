# NIPOST merchant shipping

## Create the Top100 merchant account

1. Open the [NIPOST signup page](https://ecommerce.nipost.gov.ng/signup), choose **Business**, and register with the Top100 operations email and the authorised account holder's details.
2. Sign in and generate an API key in **Settings**. Ask NIPOST for the merchant API base URL, test access, Nigerian doorstep rates, and the wallet funding instructions for this account. [NIPOST API documentation](https://api-docs.ecommerce.nipost.gov.ng/)
3. Keep the key in the server-side environment for the Top100 app in Dokploy. Use the account's test key during verification. NIPOST lists `gm.el@nipost.gov.ng` for E-Commerce and Logistics. [NIPOST management directory](https://nipost.gov.ng/list-of-management-staff/)

## Configure Dokploy

| Variable | Value |
| --- | --- |
| `NIPOST_API_BASE_URL` | HTTPS API base confirmed by NIPOST, without the `/shipments` suffix |
| `NIPOST_API_KEY` | Merchant API key |
| `NIPOST_ORIGIN_JSON` | JSON object for the dispatch address, with `first_name`, `last_name`, `street`, `street_line_2`, `city`, `state`, `country` (`NG`), `post_code` (six digits), `phone` (international format), and `email` |
| `NIPOST_PARCEL_WEIGHT_KG` | Actual packed weight per plaque |
| `NIPOST_LIVE_ENABLED` | `false` until merchant verification passes and Top100 approves rollout |

Use the official base URL for the merchant account. The documentation site publishes the paths but does not expose the successful response schemas. The current parser uses a strict Sendbox-style contract inferred from the merchant portal's linked provider. Treat it as a test hypothesis and adjust it to the account's actual responses before enabling customer checkout.

## Verify with the merchant test account

Use NIPOST's `live_mode=false` query parameter and test contact details. Capture redacted JSON for the following endpoints and confirm the fields with NIPOST if the contract differs.

| Request | Check |
| --- | --- |
| `POST /shipments/quote` | Verify the nested address fields, `drop_off` handoff, NGN and the total payable carrier fee in naira. Match the service code to the rate returned. |
| `POST /shipments/create` | Verify the accepted shipment status, merchant code, waybill generation and wallet charge fields under the test account. Confirm the amount matches the selected service. |
| `POST /shipments/track` | Pass `shipment_codes`. Confirm the matching shipment code, status and timestamp fields. |

Top100 uses the existing Bachs delivery checkout for the customer payment. The member sees the existing platform delivery markup. Staff create the shipment from **Admin → Award deliveries** after payment verification and when the parcel is ready for drop-off. This step charges the NIPOST merchant wallet. If the booking goes to review, look up the outcome in the merchant portal before making another shipment. The member can refresh the carrier status in **Arrange delivery** after booking.

Collection and international routes use the staff-confirmed postage workflow. The API rollout starts with Nigerian doorstep shipments.
