export const siteConfig = {
  brand: "PM Finance",
  description: "A fictional US-style financial services simulation for a student project.",
  LIVE_MODE: false,
  countryCode: "US",
  countryName: "United States",
  locale: "en-US",
  currency: "USD",
  supportedCurrencies: ["USD"],
  contact: {
    email: null,
    phone: null,
    address: null,
    staffed: false,
  },
  statusBanner:
    "Pre-launch: not yet licensed, no deposits held · Student project simulation; no real financial services",
  verifiedAuthorization: null,
} as const;
