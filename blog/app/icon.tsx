import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#ffffff",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <path
            d="M12.5 9.5C8.4 12 6 16 6 20.2c0 5 3.1 8.3 7.2 8.3 4 0 6.9-3.1 6.9-7.1 0-3.4-2.2-5.9-5.4-6.7.6-2.2 2-4.2 4.2-5.7l-2.1-3.1c-1.6.8-3.1 2-4.3 3.6Zm18 0c-4.1 2.5-6.5 6.5-6.5 10.7 0 5 3.1 8.3 7.2 8.3 4 0 6.9-3.1 6.9-7.1 0-3.4-2.2-5.9-5.4-6.7.6-2.2 2-4.2 4.2-5.7l-2.1-3.1c-1.6.8-3.1 2-4.3 3.6Z"
            fill="#111111"
          />
        </svg>
      </div>
    ),
    size,
  );
}
