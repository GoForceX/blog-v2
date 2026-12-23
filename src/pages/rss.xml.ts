import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getSortedPosts } from "@/utils/getSortedPosts";
import { getPostUrl } from "@/utils/getPostPaths";
import config from "@/config";

function toAbsoluteHtmlUrls(html: string, siteUrl: string): string {
  const origin = siteUrl.replace(/\/+$/, "");
  return html.replace(
    /\b(src|href)=("|\')\/(?!\/)/g,
    (_match, attr, quote) => `${attr}=${quote}${origin}/`
  );
}

export async function GET() {
  const posts = await getCollection("posts");
  const sortedPosts = getSortedPosts(posts);

  return rss({
    title: config.site.title,
    description: config.site.description,
    site: config.site.url,
    customData: `<language>${config.site.lang.toLowerCase()}</language>`,
    items: sortedPosts.map(({ data, id, filePath, rendered }) => ({
      link: getPostUrl(id, filePath, config.site.lang),
      title: data.title,
      description: data.description,
      content: rendered?.html
        ? toAbsoluteHtmlUrls(rendered.html, config.site.url)
        : undefined,
      pubDate: new Date(data.modDatetime ?? data.pubDatetime),
    })),
  });
}
