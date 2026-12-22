function subscribeUrl(value: unknown, allowMailto = false): string {
  if (typeof value !== "string" || /[\s\\\x00-\x1f]/.test(value)) return "";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    if (/^https?:\/\//i.test(value) && url.hostname) return url.href;
    if (allowMailto && url.protocol === "mailto:" && url.pathname) return url.href;
  } catch {
    // Invalid links are omitted without affecting the rest of the configuration.
  }
  return "";
}

function readSubscribeLinks(value: unknown, allowMailto = false) {
  if (!Array.isArray(value)) return [];
  const links = [];
  for (const item of value) {
    if (!item || typeof item.label !== "string" || !item.label.trim()) continue;
    const url = subscribeUrl(item.url, allowMailto);
    if (!url) continue;
    links.push({
      id: typeof item.id === "string" ? item.id : "",
      label: item.label.trim(),
      url,
      icon: ["podcast", "headphones", "music", "video"].includes(item.icon) ? String(item.icon) : "podcast",
      rel: item.rel === "me" ? "me" : undefined,
    });
  }
  return links;
}

function readSubscribeData() {
  const json = document.getElementById("cast-vue-subscribe-data")?.textContent;
  if (!json) return null;
  try {
    const data = JSON.parse(json);
    const feedPageUrl = subscribeUrl(data?.feedPageUrl);
    if (!feedPageUrl) return null;
    return {
      feedPageUrl,
      isPodcast: data.isPodcast === true,
      podcastRssUrl: subscribeUrl(data.podcastRssUrl),
      blogRssUrl: subscribeUrl(data.blogRssUrl),
      coverUrl: data.isPodcast === true ? subscribeUrl(data.coverUrl) : "",
      platformLinks: readSubscribeLinks(data.platformLinks),
      followLinks: readSubscribeLinks(data.followLinks, true),
    };
  } catch {
    return null;
  }
}

function readRouterBase(value: string): string {
  if (!/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return value;
  const url = new URL(value, window.location.origin);
  return url.origin === window.location.origin && url.protocol === window.location.protocol ? url.pathname : "/";
}

function readConfiguration() {
  const {
    blogUrl = "/",
    csrfToken = "",
    blogId = null,
    paginationPageSize = "5",
    apiLimitMax = "",
    wagtailApiPagesUrl = "/",
    apiFacetCountsUrl = "/",
    postCommentUrl = "/",
    vueRouteName = "PostList",
    postSlug = "",
    pageType = "",
    apiThemeListUrl = "/",
    apiThemeUpdateUrl = "/",
    apiPodlovePlayerConfigUrl= "/",
    styleguideUrl = "",
    dateRangeEnabled,
  } = document.getElementById("vue-configuration")?.dataset ?? {};

  let parsedBlogId = null;

  if (blogId) {
    parsedBlogId = parseInt(blogId);
    if (isNaN(parsedBlogId)) {
      throw new Error(`Invalid blogId: ${blogId}`);
    }
  } else {
      throw new Error("Missing blogId");
  }

  const blogDetailUrl = new URL(`${wagtailApiPagesUrl}${parsedBlogId}/`);
  blogDetailUrl.searchParams.set("type", "cast.Blog");

  const postListUrl = new URL(wagtailApiPagesUrl);
  postListUrl.searchParams.set("child_of", parsedBlogId.toString());

  const parsedPaginationPageSize = parseInt(paginationPageSize);

  if (isNaN(parsedPaginationPageSize)) {
      throw new Error(`Invalid paginationPageSize: ${paginationPageSize}`);
  }

  const parsedApiFacetCountsUrl = new URL(apiFacetCountsUrl);
  const parsedPostCommentUrl = new URL(postCommentUrl);
  const routerBase = readRouterBase(pageType === "styleguide" && styleguideUrl ? styleguideUrl : blogUrl);
  const styleguideDataElement = document.getElementById("cast-vue-styleguide-data");
  let styleguideData = null;
  if (styleguideDataElement?.textContent) {
    styleguideData = JSON.parse(styleguideDataElement.textContent);
  }

  return {
    blogUrl,
    csrfToken,
    blogId: parsedBlogId,
    paginationPageSize: parsedPaginationPageSize,
    // The most posts the API returns at once; null without a cap.
    apiLimitMax: parseInt(apiLimitMax) || null,
    wagtailApiPagesUrl,
    apiFacetCountsUrl: parsedApiFacetCountsUrl,
    postCommentUrl: parsedPostCommentUrl,
    apiPodlovePlayerConfigUrl: new URL(apiPodlovePlayerConfigUrl),
    apiThemeListUrl: new URL(apiThemeListUrl),
    apiThemeUpdateUrl: new URL(apiThemeUpdateUrl),
    blogDetailUrl,
    postListUrl,
    vueRouteName,
    postSlug,
    pageType,
    routerBase,
    styleguideUrl,
    styleguideData,
    subscribe: readSubscribeData(),
    dateRangeEnabled: dateRangeEnabled === "true",
  };
}

// A page without blog data (for example the theme's error pages) has no
// configuration: the app is not started there and `config` must not be used.
let configuration: ReturnType<typeof readConfiguration> | null = null;
export let configError: unknown = null;
try {
  configuration = readConfiguration();
} catch (cause) {
  configError = cause;
}

export default configuration as ReturnType<typeof readConfiguration>;
