import { expect, test } from "vitest";
import { ready } from "../../scripts/beta-settings.mjs";

test("la registrazione con password richiede la configurazione di prova", () => {
  const site = "https://dungeonspace.pages.dev";
  const config = {
    site_url: site,
    uri_allow_list: "https://preview.dungeonspace.pages.dev/access, " + site + "/access",
    disable_signup: false,
    external_email_enabled: true,
    mailer_autoconfirm: true,
  };
  expect(ready(config)).toBe(true);
  for (const key of Object.keys(config))
    expect(ready({ ...config, [key]: undefined })).toBe(false);
  expect(ready({ ...config, disable_signup: true })).toBe(false);
  expect(ready({ ...config, uri_allow_list: site + "/access-extra" })).toBe(false);
});
