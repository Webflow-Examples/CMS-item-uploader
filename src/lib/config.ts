import { env } from 'cloudflare:workers';

type Vars = {
  WEBFLOW_API_TOKEN?: string;
  WEBFLOW_SITE_ID?: string;
  WEBFLOW_BLOGS_COLLECTION_ID?: string;
  WEBFLOW_PEOPLE_COLLECTION_ID?: string;
  CMS_ITEM_URL_TEMPLATE?: string;
  ALLOWED_EMAIL_DOMAIN?: string;
  DB: D1Database;
};

const e = env as unknown as Vars;

export function config() {
  return {
    token: e.WEBFLOW_API_TOKEN ?? '',
    siteId: e.WEBFLOW_SITE_ID ?? '',
    blogsCollectionId: e.WEBFLOW_BLOGS_COLLECTION_ID ?? '',
    peopleCollectionId: e.WEBFLOW_PEOPLE_COLLECTION_ID ?? '',
    cmsItemUrlTemplate: e.CMS_ITEM_URL_TEMPLATE ?? '',
    allowedEmailDomain: (e.ALLOWED_EMAIL_DOMAIN ?? '').trim(),
    db: e.DB,
  };
}

/** Values safe to render into the page. */
export function publicConfig() {
  const c = config();
  return { allowedEmailDomain: c.allowedEmailDomain };
}

export function missingConfig(): string[] {
  const c = config();
  const missing: string[] = [];
  if (!c.token) missing.push('WEBFLOW_API_TOKEN');
  if (!c.siteId) missing.push('WEBFLOW_SITE_ID');
  if (!c.blogsCollectionId) missing.push('WEBFLOW_BLOGS_COLLECTION_ID');
  if (!c.peopleCollectionId) missing.push('WEBFLOW_PEOPLE_COLLECTION_ID');
  if (!c.db) missing.push('DB (D1 binding)');
  return missing;
}

export function cmsItemUrl(itemId: string | null): string | null {
  const c = config();
  if (!itemId || !c.cmsItemUrlTemplate) return null;
  return c.cmsItemUrlTemplate
    .replaceAll('{collectionId}', c.blogsCollectionId)
    .replaceAll('{siteId}', c.siteId)
    .replaceAll('{itemId}', itemId);
}
