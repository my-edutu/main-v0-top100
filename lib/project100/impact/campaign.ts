// The campaign runs through 31 January in Lagos.
export const project100CampaignClose = Date.parse("2027-02-01T00:00:00+01:00");

export function isProject100CampaignClosed(now = Date.now()) {
  return now >= project100CampaignClose;
}
