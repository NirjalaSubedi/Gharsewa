import { useState, type FormEvent } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';

export default function NavigationBar() {
  const [selectedLocation, setSelectedLocation] = useState(
    () => localStorage.getItem('gharsewaLocation') ?? ''
  );
  const [locationDraft, setLocationDraft] = useState(selectedLocation);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const {
    city: detectedCity,
    loading: locationLoading,
    error: detectedLocationError
  } = useCurrentLocation();

  function handleLocationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const location = locationDraft.trim();
    if (!location) {
      setLocationError('Enter a city or municipality.');
      return;
    }

    try {
      localStorage.setItem('gharsewaLocation', location);
      setSelectedLocation(location);
      setLocationOpen(false);
      setLocationError('');
    } catch {
      setLocationError('Unable to save your location in this browser.');
    }
  }

  function renderLocationSelector() {
    const inputId = 'service-location';

    return (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            setLocationDraft(selectedLocation || detectedCity || '');
            setLocationError('');
            setLocationOpen(!locationOpen);
          }}
          aria-expanded={locationOpen}
          aria-controls={`${inputId}-form`}
          title={detectedLocationError || undefined}
          className="flex max-w-56 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-[#2148b5] hover:text-[#2148b5]"
        >
          <MapPin size={18} aria-hidden="true" className="shrink-0" />
          {locationLoading && (
            <Loader2 size={14} aria-hidden="true" className="shrink-0 animate-spin" />
          )}
          <span className="truncate" aria-live="polite">
            {selectedLocation ||
              detectedCity ||
              (locationLoading ? 'Detecting location...' : detectedLocationError ? 'Location unavailable' : 'Set location')}
          </span>
        </button>
        {locationOpen && (
          <form
            id={`${inputId}-form`}
            onSubmit={handleLocationSubmit}
            className="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-xl"
          >
            <label htmlFor={inputId} className="mb-1 block font-semibold text-slate-800">
              Service location
            </label>
            <input
              id={inputId}
              type="text"
              required
              value={locationDraft}
              onChange={(event) => setLocationDraft(event.target.value)}
              placeholder="City or municipality"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-[#2148b5] focus:ring-2 focus:ring-blue-100"
            />
            {(locationError || detectedLocationError) && (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {locationError || detectedLocationError}
              </p>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocationOpen(false)}
                className="rounded-lg px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#2148b5] px-3 py-2 font-semibold text-white hover:bg-blue-800"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-[#f4f8fc]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3 lg:px-6">
        <a href="/" className="flex shrink-0 items-center gap-2" aria-label="GharSewa home">
          <img
            src="/assets/gharsewalogo.png"
            alt=""
            className="h-11 w-11 rounded-lg object-contain"
          />
          <span className="leading-tight">
            <span className="block text-lg font-bold tracking-tight text-slate-900">GharSewa</span>
            <span className="block text-[9px] font-semibold tracking-[0.18em] text-blue-600">
              GHAR KO SEVA
            </span>
          </span>
        </a>
        {renderLocationSelector()}
      </div>
    </header>
  );
}
