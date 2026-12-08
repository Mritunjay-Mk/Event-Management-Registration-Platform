import { useState } from "react";
import { HexColorPicker } from "react-colorful";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface LazyColorPickerProps {
  id: string;
  label: string;
  value: string;
  swatches: string[];
  onChange: (hex: string) => void;
}

export default function LazyColorPicker({
  id,
  label,
  value,
  swatches,
  onChange,
}: LazyColorPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="h-9 w-9 shrink-0 rounded-md border shadow-sm"
          style={{ backgroundColor: value }}
          aria-label={`Toggle ${label} picker`}
        />
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#4f46e5"
          className="font-mono text-xs"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {swatches.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            className={`h-5 w-5 rounded border transition-transform ${
              value.toLowerCase() === hex.toLowerCase()
                ? "scale-110 ring-2 ring-primary ring-offset-1"
                : ""
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`Select color ${hex}`}
          />
        ))}
      </div>

      {open && (
        <div className="rounded-lg border bg-white p-3 shadow-md">
          <HexColorPicker color={value} onChange={onChange} />
        </div>
      )}
    </div>
  );
}
