/**
 * Rich original procedurally generated SVG cinema poster for SeatVision by 3click.
 * Styled like a commercial theatrical one-sheet — zero copyrighted posters or logos.
 */
interface OriginalPosterProps {
  title: string;
  language: string;
  genre: string;
  certification: string;
  accentColor?: string;
  ratingAvg?: number;
  ratingVotes?: number;
  formats?: string[];
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function OriginalPoster({
  title,
  language,
  genre,
  certification,
  accentColor = "#e0231c",
  ratingAvg,
  ratingVotes,
  formats,
}: OriginalPosterProps) {
  const seed = hashSeed(`${title}-${genre}-${language}`);
  const cx = 65 + (seed % 170);
  const cy = 95 + ((seed >> 4) % 120);
  const r1 = 56 + (seed % 46);
  const r2 = 108 + ((seed >> 3) % 48);
  const angle = (seed % 360) - 180;
  const gradId = `sv-pg-${seed}`;
  const glowId = `sv-glow-${seed}`;

  const words = title.split(" ");
  const line1 = words.length > 2 ? words.slice(0, 2).join(" ") : title;
  const line2 = words.length > 2 ? words.slice(2).join(" ") : "";

  return (
    <svg
      className="sv-poster"
      viewBox="0 0 300 430"
      role="img"
      aria-label={`${title} original poster artwork`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1b1b24" />
          <stop offset="52%" stopColor="#09090d" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0.52" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.65" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="300" height="430" fill={`url(#${gradId})`} />
      <circle cx={cx} cy={cy} r={r2 + 25} fill={`url(#${glowId})`} />

      {/* Atmospheric layered geometry */}
      <circle cx={cx} cy={cy} r={r2} fill="none" stroke="#dfe7e0" strokeOpacity="0.11" strokeWidth="1" />
      <circle cx={cx} cy={cy} r={r1 + 22} fill="none" stroke={accentColor} strokeOpacity="0.4" strokeWidth="1.4" />
      <circle cx={cx} cy={cy} r={r1} fill={accentColor} fillOpacity="0.22" />
      <g transform={`rotate(${angle} 150 185)`} opacity="0.14">
        <line x1="-20" y1="120" x2="320" y2="120" stroke="#dfe7e0" strokeWidth="1" />
        <line x1="-20" y1="150" x2="320" y2="150" stroke="#dfe7e0" strokeWidth="1" />
        <line x1="-20" y1="180" x2="320" y2="180" stroke="#dfe7e0" strokeWidth="1" />
        <line x1="-20" y1="210" x2="320" y2="210" stroke="#dfe7e0" strokeWidth="1" />
        <rect x="75" y="135" width="150" height="2" fill={accentColor} />
      </g>

      {/* Top metadata bar */}
      <text x="18" y="30" fill="#dfe7e0" fillOpacity="0.72" fontSize="9.5" letterSpacing="2.2" fontFamily="Onest, sans-serif">
        SEATVISION · 3CLICK
      </text>
      <rect x="246" y="16" width="36" height="19" rx="4" fill="#080808" fillOpacity="0.65" stroke="#dfe7e0" strokeOpacity="0.45" />
      <text x="264" y="29" textAnchor="middle" fill="#dfe7e0" fontSize="9.5" fontWeight="500" fontFamily="Onest, sans-serif">
        {certification}
      </text>

      {formats && formats.length > 0 && (
        <g>
          <rect x="18" y="42" width={Math.min(180, formats.slice(0, 2).join(" · ").length * 7 + 16)} height="18" rx="9" fill="#080808" fillOpacity="0.58" />
          <text x="26" y="54.5" fill="#dfe7e0" fontSize="9" letterSpacing="1" fontFamily="Onest, sans-serif">
            {formats.slice(0, 2).join(" · ").replaceAll("_", " ")}
          </text>
        </g>
      )}

      {/* Lower theatrical title card */}
      <rect x="0" y="274" width="300" height="156" fill="#060608" fillOpacity="0.78" />
      <line x1="18" y1="286" x2="66" y2="286" stroke={accentColor} strokeWidth="2.5" />

      <text x="18" y="320" fill="#f3f6f4" fontSize="24" fontWeight="500" fontFamily="Onest, sans-serif">
        {line1}
      </text>
      {line2 && (
        <text x="18" y="346" fill="#f3f6f4" fontSize="22" fontWeight="400" fontFamily="Onest, sans-serif">
          {line2}
        </text>
      )}

      <text x="18" y={line2 ? "372" : "352"} fill="#dfe7e0" fillOpacity="0.72" fontSize="11.5" fontFamily="Onest, sans-serif">
        {genre} · {language}
      </text>

      {/* BookMyShow-style bottom rating bar */}
      <rect x="0" y="394" width="300" height="36" fill="#0c0c11" />
      <line x1="0" y1="394" x2="300" y2="394" stroke="#dfe7e0" strokeOpacity="0.1" />
      <text x="18" y="416.5" fill={accentColor} fontSize="12.5" fontWeight="500" fontFamily="Onest, sans-serif">
        ★ {(ratingAvg ?? 8.5).toFixed(1)}/10
      </text>
      <text x="90" y="416" fill="#dfe7e0" fillOpacity="0.58" fontSize="10.5" fontFamily="Onest, sans-serif">
        {ratingVotes ? `${(ratingVotes / 1000).toFixed(1)}K Votes` : "Audience Pick"}
      </text>
      <text x="282" y="416" textAnchor="end" fill="#dfe7e0" fillOpacity="0.82" fontSize="10" letterSpacing="1" fontFamily="Onest, sans-serif">
        BOOK →
      </text>
    </svg>
  );
}
