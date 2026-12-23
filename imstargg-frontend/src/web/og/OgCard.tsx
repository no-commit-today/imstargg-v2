export interface OgCardStat {
  label: string;
  value: string;
}

export interface OgCardProps {
  /** 워드마크 그림(data URI). */
  logo: string;
  eyebrow: string;
  name: string;
  tag?: string;
  stats: OgCardStat[];
}

export function OgCard({ logo, eyebrow, name, tag, stats }: OgCardProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#14161B",
        padding: "64px 80px",
        position: "relative",
        fontFamily: "KoBrawl Gothic",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontFamily: "Lilita One",
          fontSize: 32,
          color: "rgba(255,255,255,0.5)",
          letterSpacing: "0.08em",
        }}
      >
        {/* 그림 왼쪽의 빈 자리(폭의 4.3%)만큼 당겨 이름의 시작선에 맞춘다. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- satori 는 next/image 를 그리지 못한다 */}
        <img src={logo} alt="" width={375} height={88} style={{ marginLeft: -16 }} />
        <span>{eyebrow}</span>
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 96,
            color: "#FFFFFF",
            lineHeight: 1.1,
          }}
        >
          {name}
        </div>
        {tag && (
          <div
            style={{
              display: "flex",
              marginTop: 12,
              fontFamily: "monospace",
              fontSize: 32,
              color: "#FFC60A",
            }}
          >
            {tag}
          </div>
        )}
        {stats.length > 0 && (
          <div
            style={{
              marginTop: 36,
              display: "flex",
              gap: 32,
              fontSize: 36,
              color: "rgba(255,255,255,0.85)",
            }}
          >
            {stats.map((s, i) => (
              <div key={i} style={{ display: "flex", gap: 12 }}>
                <span style={{ color: "rgba(255,255,255,0.5)" }}>{s.label}</span>
                <span>{s.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 8,
          background: "#FFC60A",
        }}
      />
    </div>
  );
}
