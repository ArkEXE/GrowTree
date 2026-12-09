const basePath = (process.env.GROWTREE_BASE_PATH ?? '').replace(/\/+$/, '');
if (basePath && !/^\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/.test(basePath)) {
  throw new Error('GROWTREE_BASE_PATH must be an absolute site path, such as /GrowTree.');
}

/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  basePath,
  trailingSlash: true,
  env: { NEXT_PUBLIC_GROWTREE_BASE_PATH: basePath },
};

export default config;
