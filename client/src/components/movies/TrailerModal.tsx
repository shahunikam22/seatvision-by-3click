import { Play, X } from "lucide-react";

interface TrailerModalProps {
  open: boolean;
  title: string;
  tagline: string;
  accentColor: string;
  language: string;
  genre: string;
  onClose: () => void;
}

/**
 * Original animated theatrical teaser modal for SeatVision by 3click.
 * Uses pure CSS/SVG motion — zero copyrighted video clips or audio.
 */
export function TrailerModal({
  open,
  title,
  tagline,
  accentColor,
  language,
  genre,
  onClose,
}: TrailerModalProps) {
  if (!open) return null;

  return (
    <div className="sv-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${title} teaser preview`}>
      <div className="sv-trailer-modal">
        <div className="sv-trailer-head">
          <div>
            <span className="sv-badge sv-badge-accent">Original Teaser Preview</span>
            <h2 style={{ margin: "0.35rem 0 0", fontSize: "1.25rem" }}>{title}</h2>
          </div>
          <button type="button" className="sv-icon-btn" aria-label="Close trailer preview" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div
          className="sv-trailer-stage"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${accentColor}55, #09090d 72%)`,
          }}
        >
          <div className="sv-trailer-pulse" style={{ borderColor: accentColor }} aria-hidden="true" />
          <div className="sv-trailer-badge">
            <Play size={22} fill="currentColor" />
            <span>SEATVISION · 3CLICK ORIGINAL PREVIEW</span>
          </div>
          <h3 className="sv-trailer-title">{title}</h3>
          <p className="sv-trailer-tagline">{tagline || `Experience ${title} in interactive 3D sightline preview.`}</p>
          <div style={{ display: "flex", gap: "0.45rem", justifyContent: "center", flexWrap: "wrap" }}>
            <span className="sv-badge">{language}</span>
            <span className="sv-badge">{genre}</span>
            <span className="sv-badge">No copyrighted video/audio</span>
          </div>
        </div>
      </div>
    </div>
  );
}
