import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  async rewrites() {
    const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
    return [
      { source: "/auth/google/:path*", destination: `${api}/auth/google/:path*` },
      { source: "/api/me/aceptaciones-politica", destination: `${api}/me/aceptaciones-politica` },
      { source: "/api/auth/me", destination: `${api}/auth/me` },
      { source: "/api/auth/logout", destination: `${api}/auth/logout` },
      { source: "/api/catalog/:path*", destination: `${api}/catalog/:path*` },
      { source: "/api/laboratories/:path*", destination: `${api}/laboratories/:path*` },
      { source: "/api/me/reservations", destination: `${api}/me/reservations` },
      { source: "/api/me/follow-up", destination: `${api}/me/follow-up` },
      { source: "/api/me/waitlist-entries", destination: `${api}/me/waitlist-entries` },
      { source: "/api/me/group-reservations", destination: `${api}/me/group-reservations` },
      { source: "/api/me/notifications", destination: `${api}/me/notifications` },
      { source: "/api/me/notifications/:notificationId", destination: `${api}/me/notifications/:notificationId` },
      { source: "/api/me/review-laboratories", destination: `${api}/me/review-laboratories` },
    ];
  },
};

export default config;
