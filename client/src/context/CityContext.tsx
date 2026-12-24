import { createContext, useContext, useState, type ReactNode } from "react";

export const POPULAR_CITIES = [
  "Pune",
  "Mumbai",
  "Bengaluru",
  "Delhi-NCR",
  "Hyderabad",
  "Chennai",
  "Nagpur",
  "Kolkata",
];

interface CityContextValue {
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
}

const CityContext = createContext<CityContextValue | null>(null);
const STORAGE_KEY = "sv_selected_city";

export function CityProvider({ children }: { children: ReactNode }) {
  const [selectedCity, setSelectedCityState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  function setSelectedCity(city: string) {
    setSelectedCityState(city);
    try {
      window.localStorage.setItem(STORAGE_KEY, city);
    } catch {
      // ignore storage errors
    }
    setPickerOpen(false);
  }

  return (
    <CityContext.Provider
      value={{
        selectedCity,
        setSelectedCity,
        pickerOpen,
        openPicker: () => setPickerOpen(true),
        closePicker: () => setPickerOpen(false),
      }}
    >
      {children}
    </CityContext.Provider>
  );
}

export function useCity(): CityContextValue {
  const ctx = useContext(CityContext);
  if (!ctx) throw new Error("useCity must be used inside CityProvider");
  return ctx;
}
