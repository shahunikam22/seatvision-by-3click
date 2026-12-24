import { useEffect, useState } from "react";
import { apiRequest } from "../../api/client";

export interface FoodItem {
  id: number;
  name: string;
  description: string;
  category: string;
  pricePaise: number;
  isVeg: boolean;
}

interface FoodPickerProps {
  theatreId: number;
  quantities: Record<number, number>;
  onChangeQuantity: (foodItemId: number, qty: number) => void;
  onItemsLoaded?: (items: FoodItem[]) => void;
}

export function FoodPicker({
  theatreId,
  quantities,
  onChangeQuantity,
  onItemsLoaded,
}: FoodPickerProps) {
  const [items, setItems] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ items: FoodItem[] }>(`/theatres/${theatreId}/food`)
      .then((d) => {
        setItems(d.items);
        onItemsLoaded?.(d.items);
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theatreId]);

  if (loading) {
    return <p style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>Loading snacks menu...</p>;
  }
  if (items.length === 0) {
    return <p style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>No pre-order snacks listed for this theatre.</p>;
  }

  return (
    <div style={{ display: "grid", gap: "0.6rem" }}>
      {items.map((item) => {
        const qty = quantities[item.id] ?? 0;
        return (
          <div key={item.id} className="sv-rec-item" style={{ marginTop: 0 }}>
            <div>
              <strong style={{ fontSize: "0.9rem" }}>
                {item.isVeg ? "● " : "▲ "}
                {item.name}
              </strong>
              <div style={{ fontSize: "0.78rem", color: "var(--sv-text-muted)" }}>
                ₹{Math.round(item.pricePaise / 100)} · {item.category}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <button
                type="button"
                className="sv-btn sv-btn-ghost"
                style={{ padding: "0.2rem 0.55rem" }}
                aria-label={`Remove one ${item.name}`}
                onClick={() => onChangeQuantity(item.id, Math.max(0, qty - 1))}
              >
                −
              </button>
              <span style={{ minWidth: "20px", textAlign: "center" }}>{qty}</span>
              <button
                type="button"
                className="sv-btn sv-btn-ghost"
                style={{ padding: "0.2rem 0.55rem" }}
                aria-label={`Add one ${item.name}`}
                onClick={() => onChangeQuantity(item.id, Math.min(10, qty + 1))}
              >
                +
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
