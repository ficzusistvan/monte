import { ImageResponse } from "next/og";

export const runtime = "edge";

export const alt = "Horizon — Monte Carlo savings lab";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 64,
          background: "linear-gradient(145deg, #0f172a 0%, #1e293b 45%, #0c4a6e 100%)",
        }}
      >
        <div
          style={{
            fontSize: 56,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: "#f8fafc",
            lineHeight: 1.1,
          }}
        >
          Horizon
        </div>
        <div
          style={{
            marginTop: 16,
            fontSize: 28,
            fontWeight: 500,
            color: "#94a3b8",
            maxWidth: 900,
            lineHeight: 1.35,
          }}
        >
          Monte Carlo savings lab — explore percentile outcomes, not a single guess.
        </div>
      </div>
    ),
    { ...size },
  );
}
