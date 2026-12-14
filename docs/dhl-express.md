# DHL Express international award delivery

## Open the business account

1. Use the Nigerian [DHL Express business-account page](https://mydhl.express.dhl/ng/en/ship/open-account.html). If the direct application is unavailable, select **Go to Contact Form**. It asks for the company name, address and postcode, plus the contact person's name, work email and phone number. An authorised Top100 representative completes the application and accepts the DHL terms. Choose the payment arrangement that DHL will enable for account billing through MyDHL API. [DHL Nigeria account guide](https://www.dhl.com/discover/en-ng/ship-with-dhl/start-shipping/how-to-ship-with-mydhl--from-nigeria)
2. After DHL issues the shipping account number, request **MyDHL API (DHL Express)** access for the company's own system. Ask for test credentials first. Confirm DHL will quote Nigerian exports in NGN and allow account-billed waybill creation and drop-off. For account help, DHL Nigeria lists **0700 225 5345**. [MyDHL API access](https://developer.dhl.com/api-reference/mydhl-api-dhl-express?lang=ja&language_content_entity=en) · [DHL Nigeria support](https://www.dhl.com/ng-en/home/express/help-and-support/contact-dhl-express.html)
3. Put approved credentials in the Top100 application's server environment in Dokploy. Save the API username and password issued by DHL. The MyDHL+ login belongs to the account holder.

Suggested text for the sales form

> Top100 Africa Future Leaders ships award plaques from Lagos to recipients overseas. We would like a Nigerian DHL Express business account with account billing and MyDHL API access for our own award platform. Please send the account options, export rates by destination, test-access process, and requirements for shipping non-document award plaques with a commercial invoice.

## Dokploy configuration

| Setting | Value |
| --- | --- |
| `DHL_API_USERNAME`, `DHL_API_PASSWORD` | Test or live credentials issued for MyDHL API. |
| `DHL_ACCOUNT_NUMBER` | The nine-digit DHL Express shipping and billing account number. |
| `DHL_AWARD_ORIGIN_JSON` | `postalAddress` with `countryCode` (`NG`), `postalCode`, `cityName`, `addressLine1` and optional `provinceCode`, `addressLine2`, `addressLine3`. Include `contactInformation` with `fullName`, `companyName`, E.164 `phone`, and optional `email`. |
| `DHL_AWARD_PARCEL_JSON` | Actual packed `weight` in kg and `dimensions` with `length`, `width`, `height` in cm. |
| `DHL_AWARD_CUSTOMS_JSON` | An accurate `description`, `hsCode`, `manufacturerCountry` (two letters), unpacked `netWeight` in kg, `valueNaira` and `exportReasonType` as confirmed for the item by Top100 and DHL. The award fee and freight quote are separate from the plaque’s customs value. |
| `DHL_AWARD_LIVE_ENABLED` | Keep at `false` until test and activation are complete. |

The feature also requires the existing production Bachs checkout, organisation ID and signed award webhook configuration. Members see the NGN delivery price with the existing Top100 delivery fee. Bachs may offer a different payment currency based on the account's enabled payment methods. The app verifies payment against the original order-specific NGN quote and keeps the charge currency and amount in its payment evidence.

## Nigerian doorstep rates

Enable `DHL_DOMESTIC_LIVE_ENABLED=true` after DHL approves domestic account billing and the packed weight and dimensions are measured. The domestic option uses the same MyDHL credentials, account, Lagos origin and parcel settings as export shipping. A domestic shipment needs no export declaration. Checkout requests the account’s NGN billing price for the recipient’s street address, then checks the price again when the member chooses it. The domestic and international switches operate independently.

## Test and activate

1. Use the [MyDHL API test environment](https://express.api.dhl.com/mydhlapi/test) through the DHL developer portal or a private API client. With synthetic recipient details, verify a `POST /rates` NGN billing rate, a test `POST /shipments` DAP shipment with the label and invoice, and `GET /shipments/{waybill}/tracking`. In DHL's shipment request, `pickup.isRequested` is false for drop-off. Confirm actual export paperwork for the plaque materials and destinations before launch.
2. Verify a Bachs hosted checkout with a non-NGN charge and the original NGN amount. Apply the DHL settlement migration on the active self-hosted Supabase before enabling the feature in Dokploy. Include any outstanding migrations the release depends on.
3. Use the live credentials and set `DHL_AWARD_LIVE_ENABLED=true` when ready to offer member quotes. Keep the existing delivery checkout enabled. Use the carrier's test credentials and test endpoint for practice shipments.

## Dispatch an award

Members open **Shipping outside Nigeria?** in the award dashboard, enter or reuse their address, review the DHL rate, then pay the exact quoted fee through their hosted checkout.

Once the parcel is packed and the payment is verified, staff use **Admin → Award deliveries → Create DHL waybill**. Top100 checks the account rate again before creating the shipment. Download the label and commercial invoice from **Delivery history** and drop off the parcel at DHL. Members can refresh tracking or open DHL’s tracking page from **Arrange delivery**. Under DAP, the recipient pays applicable import duties and taxes.

If the rate changed, review the paid delivery before proceeding. If the booking response is uncertain, look for the shipment in MyDHL+ with the delivery ID in uppercase without hyphens before creating another waybill. If a PDF is unavailable in Top100, retrieve it in MyDHL+ using the waybill.
