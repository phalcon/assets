/**
 * The `<head>` elements that the kit adds to every page (the nimbus `head`).
 */

/**
 * The elements of a Google Analytics 4 property, or none for an empty id.
 *
 * @param {string} id - A GA4 measurement id such as `G-XXXXXXXXXX`.
 */
export function googleAnalytics(id) {
  if (!id) return [];
  return [
    {
      tag: "script",
      attrs: { async: "true", src: `https://www.googletagmanager.com/gtag/js?id=${id}` },
    },
    {
      tag: "script",
      content:
        "window.dataLayer = window.dataLayer || [];" +
        "function gtag(){dataLayer.push(arguments);}" +
        "gtag('js', new Date());" +
        `gtag('config', '${id}');`,
    },
  ];
}

/**
 * The elements of the icons of phalcon/assets (copies in public/ of the
 * site): the ICO, the apple-touch icon, the web app manifest and the browser
 * bar color. nimbus writes the SVG icon itself, from public/favicon.svg,
 * before these. The ICO has sizes="32x32", so that Chrome takes the SVG when
 * it can.
 *
 * @param {string | null} themeColor - The value of --ph-dark-bg in the tokens.
 */
export function iconHead(themeColor) {
  if (!themeColor) {
    throw new Error("the tokens have no value for --ph-dark-bg");
  }

  return [
    { tag: "link", attrs: { rel: "icon", href: "/favicon.ico", sizes: "32x32" } },
    { tag: "link", attrs: { rel: "apple-touch-icon", href: "/apple-touch-icon.png" } },
    { tag: "link", attrs: { rel: "manifest", href: "/site.webmanifest" } },
    { tag: "meta", attrs: { name: "theme-color", content: themeColor } },
  ];
}
