import { useEffect, useState } from 'react';
import { placeSearchEnabled, searchPlaces, type PlaceSuggestion } from '../lib/places';

/**
 * Chooses the suburbs a provider serves, anywhere in Australia. Matching compares suburb names with Provider.serviceSuburbs, so only the
 * name is stored. Where address search is not configured, a typed name can still be added.
 */
export default function ServiceAreaPicker({ selected, onChange, onPickState }: {
  selected: string[];
  onChange: (next: string[]) => void;
  /** The state of a picked suburb, used only to place the provider on the map. */
  onPickState?: (suburb: string, state: string) => void;
}) {
  const [text, setText] = useState('');
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const q = text.trim();
    setSearched(false);
    if (!placeSearchEnabled || q.length < 2) { setResults([]); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(q, controller.signal).then((items) => {
        if (controller.signal.aborted) return;
        setResults(items.filter((s) => !/^\d+$/.test(s.suburb)));
        setSearched(true);
      });
    }, 220);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [text]);

  const has = (name: string) => selected.some((s) => s.toLowerCase() === name.toLowerCase());

  function add(name: string, state?: string) {
    const clean = name.trim().slice(0, 60);
    if (!clean) return;
    if (!has(clean)) onChange([...selected, clean]);
    if (state) onPickState?.(clean, state);
    setText('');
    setResults([]);
  }

  return (
    <div className="sap">
      {selected.length > 0 && (
        <ul className="ob-chip-group sap-selected" aria-label="Chosen suburbs">
          {selected.map((s) => (
            <li key={s}>
              <button type="button" className="ob-chip ob-chip-selected" onClick={() => onChange(selected.filter((x) => x !== s))} aria-label={`Remove ${s}`}>
                {s} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="ob-suburb-search"
        className="ob-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (results[0]) add(results[0].suburb, results[0].state);
          else if (!placeSearchEnabled) add(text);
        }}
        placeholder={placeSearchEnabled ? 'Search a suburb or postcode, anywhere in Australia' : 'Type a suburb and press Enter'}
        autoComplete="off"
      />
      {results.length > 0 && (
        <ul className="sap-results" aria-label="Matching suburbs">
          {results.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => add(s.suburb, s.state)} disabled={has(s.suburb)}>
                <span>{s.suburb}{s.postcode ? ` (${s.postcode})` : ''}</span>
                <span className="sap-state">{has(s.suburb) ? 'Added' : s.state}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {searched && results.length === 0 && <p className="ob-field-helper">No matching suburb found. Check the spelling, or try a postcode.</p>}
    </div>
  );
}
