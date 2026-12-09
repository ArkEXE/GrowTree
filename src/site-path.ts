export const siteBasePath = process.env.NEXT_PUBLIC_GROWTREE_BASE_PATH ?? '';

export function siteAsset(path: string) {
  return siteBasePath + path;
}
