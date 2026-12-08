import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_VN_PREVIEW_HOSTS: process.env.VERCEL_ENV === "preview"
      ? [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).join(",")
      : "",
  },
  turbopack: {},
};

export default nextConfig;
