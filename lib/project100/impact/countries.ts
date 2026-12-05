import { getCountries } from "libphonenumber-js/min";
const names = new Intl.DisplayNames(["en"], { type: "region" });
const overrides: Record<string, string> = {
  CD: "Democratic Republic of the Congo",
  CG: "Republic of the Congo",
  CI: "Côte d'Ivoire",
  GM: "Gambia",
  TR: "Turkey",
};
const french = new Intl.DisplayNames(["fr"], { type: "region" });
const options = getCountries().map(code => ({
  value: overrides[code] ?? names.of(code) ?? code,
  fr: french.of(code) ?? code,
}));
export const RESIDENCE_COUNTRIES = options.map(item => item.value).sort((a, b) => a.localeCompare(b));
export const RESIDENCE_OPTIONS = {
  en: RESIDENCE_COUNTRIES.map(value => ({ value, label: value })),
  fr: options.map(({ value, fr }) => ({ value, label: fr })).sort((a, b) => a.label.localeCompare(b.label, "fr")),
};
