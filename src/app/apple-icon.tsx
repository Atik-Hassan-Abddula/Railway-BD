import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #0C1F45 0%, #07122A 100%)",
          borderRadius: "40px",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 18,
            left: 40,
            width: 100,
            height: 50,
            borderRadius: 999,
            background: "rgba(56,189,248,0.18)",
          }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            marginTop: -6,
          }}
        >
          <div
            style={{
              width: 78,
              height: 30,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              background: "linear-gradient(180deg, #4F8BFF 0%, #1E40AF 100%)",
              marginBottom: -2,
            }}
          />
          <div
            style={{
              width: 96,
              height: 92,
              borderRadius: 22,
              background: "linear-gradient(180deg, #5CCBFF 0%, #2563EB 100%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "flex-start",
              paddingTop: 12,
              border: "2px solid rgba(186,230,253,0.35)",
            }}
          >
            <div
              style={{
                width: 62,
                height: 30,
                borderRadius: 8,
                background: "#E6F8FF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
              }}
            >
              <div style={{ width: 2, height: 24, background: "#93C5FD" }} />
            </div>
            <div
              style={{
                marginTop: 12,
                width: 46,
                height: 12,
                borderRadius: 8,
                background: "rgba(11,31,69,0.28)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-around",
                padding: "0 8px",
              }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 999, background: "#DBF6FF" }} />
              <div style={{ width: 10, height: 10, borderRadius: 999, background: "#DBF6FF" }} />
            </div>
            <div
              style={{
                marginTop: 10,
                width: 44,
                height: 8,
                borderRadius: 6,
                background: "#67E8F9",
              }}
            />
          </div>
          <div
            style={{
              marginTop: 8,
              width: 74,
              height: 4,
              borderRadius: 4,
              background: "rgba(103,232,249,0.85)",
            }}
          />
          <div
            style={{
              marginTop: 4,
              width: 92,
              height: 4,
              borderRadius: 4,
              background: "rgba(96,165,250,0.75)",
            }}
          />
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
