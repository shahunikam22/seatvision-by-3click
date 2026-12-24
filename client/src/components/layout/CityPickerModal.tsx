import { MapPin, Search, X } from "lucide-react";
import { useState } from "react";
import { POPULAR_CITIES, useCity } from "../../context/CityContext";

export function CityPickerModal() {
  const { selectedCity, setSelectedCity, pickerOpen, closePicker } = useCity();
  const [filter, setFilter] = useState("");

  if (!pickerOpen) return null;

  const list = POPULAR_CITIES.filter((c) => c.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="sv-modal-backdrop" role="dialog" aria-modal="true" aria-label="Select your city">
      <div className="sv-modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>Pick Your City</h2>
          <button type="button" className="sv-icon-btn" aria-label="Close city picker" onClick={closePicker}>
            <X size={18} />
          </button>
        </div>

        <div className="sv-search-box" style={{ marginTop: "0.9rem" }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search for your city (e.g. Pune, Mumbai, Bengaluru)..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            autoFocus
          />
        </div>

        <div className="sv-city-grid">
          <button
            type="button"
            className={`sv-city-tile${selectedCity === "" ? " active" : ""}`}
            onClick={() => setSelectedCity("")}
          >
            <MapPin size={18} />
            <span>All Cities</span>
          </button>
          {list.map((city) => (
            <button
              key={city}
              type="button"
              className={`sv-city-tile${selectedCity === city ? " active" : ""}`}
              onClick={() => setSelectedCity(city)}
            >
              <MapPin size={18} />
              <span>{city}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
