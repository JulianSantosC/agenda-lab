import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  async rewrites() {
    const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
    return [
      { source: "/api/catalog/:path*", destination: `${api}/catalog/:path*` },
      { source: "/api/laboratories/:path*", destination: `${api}/laboratories/:path*` },
      { source: "/api/me/reservations", destination: `${api}/me/reservations` },
    ];
  },
};

export default config;
