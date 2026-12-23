const site = "https://dungeonspace.pages.dev";
const redirect = site + "/access";
const allowed = (c) =>
  (c.uri_allow_list || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
export const ready = (c) =>
  c.disable_signup === false &&
  c.external_email_enabled === true &&
  c.mailer_autoconfirm === true &&
  c.site_url === site &&
  allowed(c).includes(redirect);
