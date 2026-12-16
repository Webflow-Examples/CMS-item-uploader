// Allowlist sanitizer for the Rich Text body. The browser's HTML is never trusted.
import { FilterXSS } from 'xss';

const ALLOWED: Record<string, string[]> = {
  h2: [], h3: [], h4: [],
  p: [], br: [],
  ul: [], ol: [], li: [],
  blockquote: [],
  a: ['href', 'title'],
  strong: [], em: [],
  figure: [], figcaption: [],
  img: ['src', 'alt'],
};

export function isWebflowAssetUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' &&
      (u.hostname.endsWith('.website-files.com') || u.hostname === 'uploads-ssl.webflow.com');
  } catch {
    return false;
  }
}

function safeHref(url: string): boolean {
  try {
    const u = new URL(url);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol);
  } catch {
    return false;
  }
}

const filter = new FilterXSS({
  whiteList: ALLOWED,
  stripIgnoreTag: true,                           // drop disallowed tags, keep their text
  stripIgnoreTagBody: ['script', 'style', 'iframe', 'object', 'embed', 'table', 'svg', 'math', 'template'],
  allowCommentTag: false,
  css: false,                                     // no inline styles
  onTagAttr(tag, name, value) {
    if (tag === 'a' && name === 'href') return safeHref(value) ? `href="${escapeAttr(value)}"` : '';
    if (tag === 'img' && name === 'src') return isWebflowAssetUrl(value) ? `src="${escapeAttr(value)}"` : '';
    return undefined; // default handling (escaping) for other allowed attrs
  },
});

function escapeAttr(v: string): string {
  return v.replace(/&(?!amp;|lt;|gt;|quot;|#)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface SanitizeResult {
  html: string;
  imageAssetIds: string[];
  problems: string[];
}

export function sanitizeRichText(input: string): SanitizeResult {
  const problems: string[] = [];
  let html = filter.process(input);

  // Images: must have a Webflow-hosted src and alt text. Wrap each in <figure>.
  html = html.replace(/(<figure>\s*)?(<img\b[^>]*>)/g, (_m, fig, img: string) => {
    if (!/\ssrc="/.test(img)) { problems.push('An image does not use a Webflow-hosted URL. Remove it and insert it again.'); return ''; }
    const alt = /\salt="([^"]*)"/.exec(img)?.[1]?.trim();
    if (!alt) problems.push('Every image in the body needs alt text.');
    return fig ? fig + img : `<figure>${img}</figure>`;
  });
  // Images cannot sit inside paragraphs once wrapped in figures.
  html = html.replace(/<p>\s*(<figure>[\s\S]*?<\/figure>)\s*<\/p>/g, '$1');
  html = html.replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/g, '');
  // Tiptap wraps list item and quote text in <p>. Webflow Rich Text expects the text directly.
  html = html.replace(/<(li|blockquote)>\s*<p>([\s\S]*?)<\/p>\s*<\/\1>/g, (m, tag, inner) =>
    /<p>/.test(inner) ? m : `<${tag}>${inner}</${tag}>`);
  html = html.trim();

  // Asset IDs from Webflow hosted URLs: .../{siteId}/{assetId}_{filename}
  const imageAssetIds = [...html.matchAll(/src="[^"]*\/([0-9a-f]{24})_[^"]*"/g)].map((m) => m[1]);
  return { html, imageAssetIds: [...new Set(imageAssetIds)], problems: [...new Set(problems)] };
}
