import { useEffect, useRef, useState } from 'react';
import Combobox from './ui/Combobox';
import { formatPlace, searchPlaces, type PlaceSuggestion } from '../lib/places';

/** Suburb box with suggestions. `value` is the place being searched ("Parramatta, NSW 2150"); onChange runs when one is chosen, entered or cleared. */
export default function SuburbSearch({ value, onChange }: { value: string; onChange: (place: string) => void }) {
  const [text, setText] = useState(value);
  // Combobox can call onClose from an earlier render, so what is typed now is read from here.
  const typed = useRef(text);
  typed.current = text;
  const [items, setItems] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => { setText(value); }, [value]);

  useEffect(() => {
    if (text.trim().length < 2 || text === value) { setItems([]); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      searchPlaces(text, controller.signal).then((found) => {
        if (controller.signal.aborted) return;
        setItems(found);
        setLoading(false);
      });
    }, 220);
    return () => { controller.abort(); clearTimeout(t); };
  }, [text, value]);

  return (
    <Combobox
      label="Suburb or postcode"
      value={text}
      placeholder="e.g. Parramatta"
      loading={loading}
      items={items.map((p) => ({ key: p.id, label: [p.suburb, p.postcode].filter(Boolean).join(' '), hint: p.state }))}
      onInputChange={(t) => { setText(t); if (!t && value) onChange(''); }}
      onSelect={(item) => {
        const p = items.find((i) => i.id === item.key);
        if (p) { setText(formatPlace(p)); onChange(formatPlace(p)); }
      }}
      onEnterText={(t) => onChange(t.trim())}
      // Clicking Search (or away) without picking a suggestion searches what was typed, rather than ignoring it.
      onClose={() => { const t = typed.current.trim(); if (t && t !== value) onChange(t); }}
      onClear={() => { setText(''); onChange(''); }}
    />
  );
}
