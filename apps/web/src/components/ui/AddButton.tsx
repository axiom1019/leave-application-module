/*
 * A round "+" button with a tooltip, for "Add employee", "Add holiday" and so on. The tooltip text
 * is also the button's accessible name, so screen readers say what it adds.
 */
import { Plus } from 'lucide-react';

interface AddButtonProps {
  /** What the button adds, e.g. "Add holiday". Shown as the tooltip. */
  label: string;
  onClick: () => void;
}

export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Plus size={20} aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full right-0 z-10 mt-2 whitespace-nowrap rounded bg-ink px-2 py-1 text-xs text-white opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}
