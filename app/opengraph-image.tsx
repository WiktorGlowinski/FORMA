import { ImageResponse } from "next/og";

export const alt = "FORMA — prowadź formę składu. Zostaw każdemu jego własną skalę.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          color: "#f7f6eb",
          backgroundColor: "#174c35",
          fontFamily: "Arial",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 30,
            display: "flex",
            border: "2px solid rgba(247, 246, 235, 0.28)",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: "50%",
              borderLeft: "2px solid rgba(247, 246, 235, 0.28)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 180,
              height: 180,
              border: "2px solid rgba(247, 246, 235, 0.28)",
              borderRadius: "50%",
              transform: "translate(-50%, -50%)",
            }}
          />
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            background:
              "linear-gradient(90deg, rgba(15, 42, 31, 0.42) 0%, rgba(15, 42, 31, 0.08) 50%, rgba(15, 42, 31, 0.42) 100%)",
          }}
        />
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            padding: "76px 88px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 68,
                height: 48,
                border: "3px solid #f7f6eb",
              }}
            >
              <div
                style={{
                  width: 22,
                  height: 22,
                  border: "2px solid #f7f6eb",
                  borderRadius: "50%",
                }}
              />
            </div>
            <span style={{ fontSize: 44, fontWeight: 700, letterSpacing: 4 }}>
              FORMA
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div
              style={{
                display: "flex",
                color: "#d8f09b",
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: 4,
              }}
            >
              OCENA ZAWODNIKÓW PO TRENINGU
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontSize: 56,
                fontWeight: 700,
                lineHeight: 1.08,
              }}
            >
              <span>Prowadź formę składu.</span>
              <span>Zostaw każdemu jego własną skalę.</span>
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
