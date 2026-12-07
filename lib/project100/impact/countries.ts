import { getCountries } from "libphonenumber-js/min";
import { AFRICAN_APPLICANT_COUNTRIES } from "@/lib/dashboard/top100-moment-countries";

// Complete the historical applicant list with the remaining UN African Group members.
export const IMPACT_COUNTRIES = [
  ...AFRICAN_APPLICANT_COUNTRIES.filter(country => country !== "Nigeria"),
  "Cabo Verde", "Djibouti", "Equatorial Guinea", "Eritrea", "Guinea-Bissau",
  "Mauritius", "São Tomé and Príncipe", "Seychelles",
].sort((a, b) => a.localeCompare(b));

const names = new Intl.DisplayNames(["en"], { type: "region" });
const overrides: Record<string, string> = {
  CD: "Democratic Republic of the Congo",
  CG: "Republic of the Congo",
  CI: "Côte d'Ivoire",
  GM: "Gambia",
  TR: "Turkey",
};
const french = new Intl.DisplayNames(["fr"], { type: "region" });
// Include ISO 3166-1 locations that have no entry in the phone-number dataset.
const residenceCodes = new Set([...getCountries(), "AQ", "BV", "TF", "HM", "PN", "GS", "UM"]);
const options = [...residenceCodes].map(code => ({
  value: overrides[code] ?? names.of(code) ?? code,
  fr: french.of(code) ?? code,
}));
export const RESIDENCE_COUNTRIES = options.map(item => item.value).sort((a, b) => a.localeCompare(b));
export const RESIDENCE_OPTIONS = {
  en: RESIDENCE_COUNTRIES.map(value => ({ value, label: value })),
  fr: options.map(({ value, fr }) => ({ value, label: fr })).sort((a, b) => a.label.localeCompare(b.label, "fr")),
};
