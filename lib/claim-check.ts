// Whether the person asking to look after a mandir's page wrote from an
// email address on the mandir's own website address: "sec@jalaram.org"
// asking for a mandir whose website is jalaram.org (or www.jalaram.org,
// or events.jalaram.org). Then they very likely speak for the mandir, and
// Toran's admin can approve with a glance; otherwise the admin checks with
// the mandir first, as before. Nothing is sent to anyone. Pure, so it's
// tested on its own.

// Addresses anyone can have, and website builders whose address many
// mandirs share: an email there says nothing about who runs the mandir.
const SHARED = [
  "gmail.com",
  "googlemail.com",
  "google.com",
  "outlook.com",
  "hotmail.com",
  "hotmail.co.uk",
  "live.com",
  "live.co.uk",
  "yahoo.com",
  "yahoo.co.uk",
  "icloud.com",
  "me.com",
  "aol.com",
  "btinternet.com",
  "sky.com",
  "virginmedia.com",
  "wixsite.com",
  "wix.com",
  "squarespace.com",
  "wordpress.com",
  "weebly.com",
  "blogspot.com",
  "facebook.com",
  "github.io",
];

const shared = (domain: string) =>
  SHARED.some((s) => domain === s || domain.endsWith(`.${s}`));

function websiteHost(website: string): string | null {
  try {
    const url = new URL(
      /^https?:\/\//i.test(website) ? website : `https://${website}`,
    );
    return url.hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

// The mandir's web address the email is on ("jalaram.org"), or null.
export function emailOnWebsite(
  email: string | null | undefined,
  website: string | null | undefined,
): string | null {
  const domain = email?.trim().toLowerCase().split("@")[1];
  const host = website ? websiteHost(website.trim()) : null;
  if (!domain || !host || !domain.includes(".") || !host.includes(".")) {
    return null;
  }
  if (shared(domain) || shared(host)) return null;
  // The same address, or one inside the other (mail.jalaram.org and
  // jalaram.org; londonmandir.baps.org and baps.org).
  return domain === host ||
    domain.endsWith(`.${host}`) ||
    host.endsWith(`.${domain}`)
    ? host
    : null;
}
