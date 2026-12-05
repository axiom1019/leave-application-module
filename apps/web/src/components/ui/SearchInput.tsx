/*
 * A search box for filtering lists (people, applications), full width as in the GAS app. It only
 * reports what was typed; the page decides what to filter.
 */
interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function SearchInput({ value, onChange, placeholder = 'Search' }: SearchInputProps) {
  return (
    <label className="block w-full">
      <span className="sr-only">{placeholder}</span>
      <input
        type="search"
        className="input"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
